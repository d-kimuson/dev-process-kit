import { nothing } from 'lit';

import type { Locale } from '../../core/i18n';
import type { ShellRegions, ViewRenderContext } from '../../core/shell/contracts';
import type { Slide, SlidesState } from './model';

import { atomStyles } from '../../components/atoms/styles';
import { ViewElement } from '../../core/element';
import { inSidePanel } from '../../core/layouts/panel/index';
import { slidesDefinitionFor } from './definition';
import { slidesIntents, type SlidesIntents } from './intents';
import { slideKeyStep } from './interactions';
import { slidesMessages } from './messages';
import { presentSlidesPage, slidesPresenting, type SlidesPageView } from './present';
import { renderOutline } from './render/outline';
import { renderPresentation } from './render/presenter';
import { renderStage } from './render/stage';
import { slidesStyles } from './styles';

export type SlidesSurface = {
  readonly vm: SlidesPageView;
  readonly intents: SlidesIntents;
};

const TYPING_TARGET = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

const isTypingTarget = (node: EventTarget): boolean =>
  node instanceof HTMLElement && (node.isContentEditable || node.matches(TYPING_TARGET));

/**
 * Whether the element is on screen: read from `hidden` attributes, since a non-browser DOM has no layout.
 */
const isShowing = (element: Element): boolean => {
  for (let node: Element | null = element; node !== null;) {
    if (node.hasAttribute('hidden')) return false;
    const root = node.getRootNode();
    node = node.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return true;
};

/**
 * `<dpk-view-slides>` — the slide on screen is navigation (`#slide=<id>`), never a draft action, and
 * the speaker notes are a patch listed with the changes.
 */
export class DpkViewSlides extends ViewElement<SlidesState, SlidesSurface> {
  static override styles = [ViewElement.styles, atomStyles, slidesStyles];

  /** Unsent comments by slide id; replaced, never mutated. */
  #drafts: ReadonlyMap<string, string> = new Map();
  /** Unsent notes by slide id; the reload path is the kit's own unsent-text store. */
  #notes: ReadonlyMap<string, string> = new Map();
  /** Whether the last render was presenting, so the surface takes focus only on the way in. */
  #presenting = false;
  /** The comment list the reader last saw, to scroll only when it grows or changes slide. */
  #shownComments: { readonly slide: string; readonly count: number } = { slide: '', count: 0 };

  protected override definitionFor(locale: Locale) {
    return slidesDefinitionFor(locale);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('keydown', this.#onKeydown);
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('keydown', this.#onKeydown);
  }

  protected override renderSurface(context: ViewRenderContext<SlidesState>): SlidesSurface {
    return {
      vm: presentSlidesPage(context.state, context.navigation, context.comments, context.commentCount, {
        draftComments: this.#drafts,
        draftNotes: this.#notes,
        canFullscreen: document.fullscreenEnabled === true,
        submitKey: this.textSubmitLabel,
      }),
      intents: this.#intents(context),
    };
  }

  protected override renderRegions({ vm, intents }: SlidesSurface): ShellRegions {
    const m = slidesMessages(this.locale);
    return {
      // Presenting is the deck alone: no outline, no bar, no comments around it.
      sidebar: vm.presenting ? nothing : renderOutline(vm, m, intents),
      sidebarHidden: vm.presenting || vm.outline.length === 0,
      main: vm.presenting ? renderPresentation(vm, m, intents) : renderStage(vm, m, intents),
    };
  }

  #intents(context: ViewRenderContext<SlidesState>): SlidesIntents {
    return slidesIntents(context, {
      currentSlide: () => this.navigation['slide'],
      draftComment: (slideId) => this.#drafts.get(slideId) ?? '',
      draftNotes: (slide) => this.#notes.get(slide.id) ?? slide.notes,
      setDraftComment: (slideId, body) => this.#setDraft(slideId, body),
      setDraftNotes: (slide: Slide, text: string) => this.#setNotesDraft(slide, text),
      clearDraftNotes: (slideId) => this.#clearNotesDraft(slideId),
      removeAction: (id) => this.removeAction(id),
      fullscreen: () => this.#fullscreen(),
    });
  }

  protected override updated(): void {
    super.updated();
    this.#focusOnPresent();
    this.#revealNewestComment();
  }

  /**
   * The control the reader clicked is gone, so the surface takes the focus; the deck listens on the document.
   */
  #focusOnPresent(): void {
    const presenting = slidesPresenting(this.navigation);
    if (presenting && !this.#presenting) this.renderRoot.querySelector<HTMLElement>('.presentation')?.focus();
    this.#presenting = presenting;
  }

  /** A list that grew or changed slide shows its end; typing or deleting leaves the reader's scroll. */
  #revealNewestComment(): void {
    const list = this.renderRoot.querySelector('.slide-comment-list');
    const shown = { slide: this.navigation['slide'] ?? '', count: list?.childElementCount ?? 0 };
    const previous = this.#shownComments;
    this.#shownComments = shown;
    if (list === null || (shown.slide === previous.slide && shown.count <= previous.count)) return;
    list.scrollTop = list.scrollHeight;
  }

  #setDraft(slideId: string, body: string): void {
    const drafts = new Map(this.#drafts);
    if (body === '') drafts.delete(slideId);
    else drafts.set(slideId, body);
    this.#drafts = drafts;
    this.requestUpdate();
  }

  #clearNotesDraft(slideId: string): void {
    const notes = new Map(this.#notes);
    notes.delete(slideId);
    this.#notes = notes;
    this.requestUpdate();
  }

  #setNotesDraft(slide: Slide, text: string): void {
    const notes = new Map(this.#notes);
    if (text === slide.notes) notes.delete(slide.id);
    else notes.set(slide.id, text);
    this.#notes = notes;
    this.requestUpdate();
  }

  #fullscreen(): void {
    const surface = this.renderRoot.querySelector('.presentation');
    if (!(surface instanceof HTMLElement) || document.fullscreenElement !== null) return;
    // Refused when the frame is not allowed full screen; the page stays as it is.
    surface.requestFullscreen().catch(() => undefined);
  }

  /** The keys arrive outside a render, so the intents are built here when the reader presses one. */
  #intentsOf(): SlidesIntents {
    return this.#intents(this.context());
  }

  #onKeydown = (event: KeyboardEvent): void => {
    // Listens on `document` so a clicker's PageUp/PageDown reaches it from anywhere, and checks `hidden`
    // so a deck on a page that is not showing does not swallow the keys meant for the deck on screen.
    if (event.defaultPrevented || !isShowing(this)) return;
    if (event.key === 'Escape') {
      // An Escape inside the side panel closes the panel; the next one leaves presentation.
      if (!slidesPresenting(this.navigation) || inSidePanel(event) || event.isComposing) return;
      event.preventDefault();
      this.#intentsOf().exit();
      return;
    }
    const step = slideKeyStep(event);
    if (step === null || event.composedPath().some(isTypingTarget)) return;
    event.preventDefault();
    this.#intentsOf().step(step);
  };
}

export const defineSlidesElement = (): void => {
  if (!customElements.get('dpk-view-slides')) customElements.define('dpk-view-slides', DpkViewSlides);
};
