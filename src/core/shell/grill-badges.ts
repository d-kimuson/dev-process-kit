/**
 * A badge is a child of its mark's own positioned parent, so it stays on the
 * mark through a scroll, a pan, a zoom or a maximized panel instead of being
 * measured against the viewport.
 */
import type { ReactiveControllerHost } from 'lit';

import { GRILL_QUESTIONS_ATTRIBUTE, isAnswered, type Grill, type GrillAnswers, type GrillQuestion } from '../grill';
import { BadgePortalController, type PortalBadgeBinding } from './badge-portal';

export type BadgeBinding = PortalBadgeBinding & {
  readonly target: Element;
  readonly questionId: string;
  readonly ref: string;
  /**
   * The token as the mark writes it: inside a page, a mark's `Q1` names that
   * page's `Q1@<page>`, and the short form is what the reader sees in its text.
   */
  readonly label: string;
  readonly title: string;
  readonly answered: boolean;
  readonly open: boolean;
};

/**
 * A diagram component renders its nodes itself, so its marks are one shadow
 * boundary down.
 */
const scopesOf = (host: HTMLElement): readonly ParentNode[] => {
  const roots: ParentNode[] = [host];
  if (host.shadowRoot) roots.push(host.shadowRoot);
  for (const element of host.querySelectorAll('*')) {
    if (element.shadowRoot) roots.push(element.shadowRoot);
  }
  return roots;
};

export const collectBadges = (
  host: HTMLElement,
  grill: Grill,
  answers: GrillAnswers,
  openId: string | null,
  refsOf: (mark: Element, token: string) => readonly string[] = (_mark, token) => [token],
): readonly BadgeBinding[] => {
  if (grill.questions.length === 0) return [];
  const byRef = new Map<string, GrillQuestion>(grill.questions.map((question) => [question.ref, question]));
  const bindings: BadgeBinding[] = [];
  for (const root of scopesOf(host)) {
    for (const target of root.querySelectorAll(`[${GRILL_QUESTIONS_ATTRIBUTE}]`)) {
      const value = target.getAttribute(GRILL_QUESTIONS_ATTRIBUTE) ?? '';
      for (const token of value.split(/\s+/)) {
        const question = refsOf(target, token)
          .map((ref) => byRef.get(ref))
          .find((entry) => entry !== undefined);
        if (!question) continue;
        bindings.push({
          index: bindings.length,
          target,
          questionId: question.id,
          ref: question.ref,
          label: token,
          title: question.title,
          answered: isAnswered(question, answers[question.id]),
          open: question.id === openId,
        });
      }
    }
  }
  return bindings;
};

/**
 * `--dpk-zoom-inverse` counter-scales a badge on a zoomed-out canvas so it stays
 * legible, anchored at the corner it points at its mark with.
 */
const BADGE_CSS = `
  .dpk-grill-badge {
    position: absolute;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 30px;
    height: 22px;
    padding: 0 7px;
    border: 2px solid var(--dpk-paper-raised);
    border-radius: 999px;
    background: linear-gradient(180deg, var(--dpk-accent-bright), var(--dpk-accent));
    color: var(--dpk-accent-ink);
    font-family: var(--dpk-mono);
    font-size: 10px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.28),
      0 2px 6px -2px color-mix(in srgb, var(--dpk-accent) 55%, transparent);
    cursor: pointer;
    pointer-events: auto;
    transform: scale(var(--dpk-zoom-inverse, 1));
    transform-origin: 100% 0;
    transition:
      transform 160ms var(--dpk-ease-spring),
      box-shadow 160ms var(--dpk-ease),
      background 160ms var(--dpk-ease);
  }

  .dpk-grill-badge:hover {
    transform: scale(calc(var(--dpk-zoom-inverse, 1) * 1.06));
    box-shadow:
      inset 0 1px 0 rgba(255, 255, 255, 0.3),
      0 4px 10px -2px color-mix(in srgb, var(--dpk-accent) 60%, transparent);
  }

  .dpk-grill-badge[data-answered='true'] {
    background: linear-gradient(180deg, color-mix(in srgb, var(--dpk-green) 85%, white), var(--dpk-green));
  }

  .dpk-grill-badge[aria-pressed='true'] {
    box-shadow:
      0 0 0 2px color-mix(in srgb, var(--dpk-accent) 45%, transparent),
      var(--dpk-shadow-sm);
  }

  .dpk-grill-badge:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }

  @media (prefers-reduced-motion: reduce) {
    .dpk-grill-badge {
      transition: none;
    }
  }
`;

export type GrillBadgeOptions = {
  readonly active: () => boolean;
  readonly bindings: () => readonly BadgeBinding[];
  readonly open: (questionId: string) => void;
  readonly labelOf: (binding: BadgeBinding) => string;
  /** The author's own markup takes the gutter, where a corner badge would cover its words. */
  readonly gutterOf: (target: Element) => boolean;
};

const OBSERVED: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: [GRILL_QUESTIONS_ATTRIBUTE],
};

const PORTAL_CLASS = 'dpk-grill-portal';

/**
 * A badge brought up to date writes its own label and attributes; read as a new
 * mark, every update would schedule the next one.
 */
const inPortal = (node: Node | null): boolean => {
  const element = node instanceof Element ? node : (node?.parentElement ?? null);
  return (element?.closest(`.${PORTAL_CLASS}`) ?? null) !== null;
};

export class GrillBadgeController extends BadgePortalController<BadgeBinding> {
  readonly #host: ReactiveControllerHost & HTMLElement;
  readonly #options: GrillBadgeOptions;
  #observer: MutationObserver | null = null;
  #ownMarks = '';

  constructor(host: ReactiveControllerHost & HTMLElement, options: GrillBadgeOptions) {
    super(host, {
      active: options.active,
      bindings: options.bindings,
      spec: {
        portalClass: PORTAL_CLASS,
        styles: BADGE_CSS,
        keyOf: (binding) => `${binding.index}:${binding.ref}`,
        create: (binding) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'dpk-grill-badge';
          button.dataset['badge'] = String(binding.index);
          // Read at press time: a reused badge may have been updated since.
          button.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            options.open(button.dataset['question'] ?? '');
          });
          return button;
        },
        update: (button, binding) => {
          const label = options.labelOf(binding);
          button.dataset['badge'] = String(binding.index);
          button.dataset['question'] = binding.questionId;
          button.dataset['answered'] = String(binding.answered);
          button.setAttribute('aria-pressed', String(binding.open));
          button.setAttribute('aria-label', label);
          button.title = `${binding.label} · ${binding.title}`;
          // Replacing the text node every render would be a DOM change of its own on
          // a badge that already says the right thing.
          if (button.textContent !== binding.label) button.textContent = binding.label;
        },
        gutterOf: (binding) => options.gutterOf(binding.target),
      },
    });
    this.#host = host;
    this.#options = options;
  }

  override hostDisconnected(): void {
    super.hostDisconnected();
    this.#observer?.disconnect();
    this.#observer = null;
  }

  override hostUpdated(): void {
    this.#observer?.disconnect();
    if (!this.#options.active()) {
      super.hostUpdated();
      return;
    }
    // Cards a template renders from its data appear in its own shadow root only
    // after the render that collected the bindings, so their marks take one more.
    const ownMarks = this.#ownMarksOf();
    if (ownMarks !== this.#ownMarks) {
      this.#ownMarks = ownMarks;
      this.#host.requestUpdate();
    }
    this.#observer ??= new MutationObserver((records) => {
      if (records.every((record) => inPortal(record.target))) return;
      this.#host.requestUpdate();
      this.refresh();
    });
    this.#observer.observe(this.#host, OBSERVED);
    for (const element of this.#host.querySelectorAll('*')) {
      if (element.shadowRoot) this.#observer.observe(element.shadowRoot, OBSERVED);
    }
    super.hostUpdated();
  }

  #ownMarksOf(): string {
    const marks = this.#host.shadowRoot?.querySelectorAll(`[${GRILL_QUESTIONS_ATTRIBUTE}]`) ?? [];
    return Array.from(marks, (mark) => mark.getAttribute(GRILL_QUESTIONS_ATTRIBUTE) ?? '').join('|');
  }
}
