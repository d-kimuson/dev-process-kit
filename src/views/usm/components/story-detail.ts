/**
 * A story's detail, internal to this view: it carries its own CSS and state because the panel draws it in its own shadow root, and the panel keys it on the story.
 */
import { LitElement, nothing, type CSSResultGroup, type PropertyDeclarations, type TemplateResult } from 'lit';

import type { UsmStoryDetailIntents } from '../intents';
import type { UsmMessages } from '../messages';
import type { UsmDependencyChoiceView, UsmStoryDetailView } from '../present';

import { controlAtom } from '../../../components/atoms/render/controls';
import { linkStyles } from '../../../components/atoms/render/link';
import {
  dependencyPickerStyles,
  type DependencyPicker,
  type DependencySearch,
} from '../../../components/dependencies/render/picker';
import { assigneeFieldStyles } from '../../../components/members/render/field';
import { controls, tokens } from '../../../core/theme-styles';
import { copyText } from '../../../lib/dom/clipboard';
import { renderStoryDetail, storyDetailStyles } from '../render/story-detail';
import { statusStyles } from '../render/tone';

const COPIED_MS = 1500;

export class DpkInternalUsmStoryDetail extends LitElement {
  static override styles: CSSResultGroup = [
    tokens,
    controls,
    controlAtom,
    linkStyles,
    statusStyles,
    dependencyPickerStyles,
    assigneeFieldStyles,
    storyDetailStyles,
  ];

  static override properties: PropertyDeclarations = {
    vm: { attribute: false },
    intents: { attribute: false },
    choices: { attribute: false },
    messages: { attribute: false },
    copied: { state: true },
    search: { state: true },
  };

  declare vm: UsmStoryDetailView | null;
  declare intents: UsmStoryDetailIntents | null;
  /** The stories the picker offers; the host derives them from the map it holds. */
  declare choices: ((side: 'blocker' | 'dependent', query: string) => readonly UsmDependencyChoiceView[]) | null;
  declare messages: UsmMessages | null;
  declare copied: string | null;
  /** What is typed into the dependency picker whose list is open; one is open at most. */
  declare search: DependencySearch | null;
  #copiedTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this.vm = null;
    this.intents = null;
    this.choices = null;
    this.messages = null;
    this.copied = null;
    this.search = null;
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    clearTimeout(this.#copiedTimer);
    this.copied = null;
  }

  async #copy(text: string): Promise<void> {
    if (!(await copyText(text))) return;
    clearTimeout(this.#copiedTimer);
    this.copied = text;
    this.#copiedTimer = setTimeout(() => {
      this.copied = null;
    }, COPIED_MS);
  }

  protected override render(): TemplateResult | typeof nothing {
    const { vm, intents, choices, messages } = this;
    if (vm === null || intents === null || choices === null || messages === null) return nothing;
    const picker: DependencyPicker = {
      search: this.search,
      set: (search) => (this.search = search),
    };
    return renderStoryDetail(
      messages,
      vm,
      picker,
      choices,
      { copied: this.copied, copy: (text) => void this.#copy(text) },
      intents,
    );
  }

  /**
   * The choices show while the field has the focus, and go with it; the arrow keys keep the highlighted one in sight.
   */
  protected override updated(): void {
    if (this.search === null) return;
    const field = this.shadowRoot?.activeElement ?? null;
    if (!field?.matches('.dep-search')) {
      this.search = null;
      return;
    }
    const active = field.getAttribute('aria-activedescendant');
    if (active) this.renderRoot.querySelector(`#${CSS.escape(active)}`)?.scrollIntoView?.({ block: 'nearest' });
  }
}

export const defineInternalUsmStoryDetail = (): void => {
  if (!customElements.get('dpk-internal-usm-story-detail'))
    customElements.define('dpk-internal-usm-story-detail', DpkInternalUsmStoryDetail);
};
