import { LitElement, html, nothing, type CSSResultGroup, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { ContextMenuGroup, ContextMenuRequest } from '../../core/context-menu/types';
import type { CommentTargetOption } from '../../core/types';

import { contextMenuMessages } from '../../core/context-menu/messages';
import { iconChevronRight } from '../../core/icons';
import { LocaleController } from '../../core/locale-controller';
import { PopoverController } from '../../core/popover-controller';
import { observeJsonChild } from '../../lib/dom/base-data';
import { CommentPopoverController, reviewCommentMenuGroup } from '../comment-composer/controller';
import { formalSpecMessages, type FormalSpecMessages } from './messages';
import {
  assuranceCounts,
  claimGroups,
  emptyFormalSpecData,
  parseFormalSpecData,
  type Claim,
  type Clause,
  type ClaimGroup,
  type FormalSpecData,
  type RichText,
  type Term,
} from './model';
import { presentAssurance, specTargets, targetSegments, type SpecTarget } from './present';
import { formalSpecStyles } from './styles';

type Tip = { readonly kind: 'term'; readonly term: string } | { readonly kind: 'assurance'; readonly claim: string };

const claimBodyId = (claim: string): string => `claim-body-${claim}`;

export class DpkFormalSpec extends LitElement {
  static override styles: CSSResultGroup = formalSpecStyles;
  static override properties = {
    data: { attribute: false },
    id: { type: String, reflect: true },
    heading: { type: String },
    subject: { type: String },
  };

  declare data: FormalSpecData | null;
  declare heading: string | null;
  declare subject: string | null;

  #spec: FormalSpecData | null = null;
  #terms: ReadonlyMap<string, Term> = new Map();
  #dataError: string | null = null;
  #stopJsonChild: (() => void) | null = null;
  #targetSignature = '';
  #expanded: ReadonlySet<string> = new Set();
  #tip: { readonly tip: Tip; readonly anchor: HTMLElement } | null = null;
  #previousTipAnchor: HTMLElement | null = null;
  readonly #popovers = new PopoverController(this);
  readonly #commentPopover = new CommentPopoverController(this);
  readonly #i18n = new LocaleController(this, () => {
    this.#targetSignature = '';
  });

  constructor() {
    super();
    this.id = this.getAttribute('id') ?? '';
    this.data = null;
    this.heading = null;
    this.subject = null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#targetSignature = '';
    document.addEventListener('keydown', this.#onKeydown);
    document.addEventListener('pointerdown', this.#onPointerdown);
    this.#stopJsonChild = observeJsonChild(this, parseFormalSpecData, (result) => {
      if (result.ok) this.#apply(result.value);
      else this.#fail(result.error);
    });
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    document.removeEventListener('keydown', this.#onKeydown);
    document.removeEventListener('pointerdown', this.#onPointerdown);
    this.#stopJsonChild?.();
    this.#stopJsonChild = null;
  }

  protected override willUpdate(changed: Map<PropertyKey, unknown>): void {
    if (changed.has('data') && this.data !== null) this.#apply(this.data);
  }

  protected override updated(): void {
    this.#syncTargets();
    this.#commentPopover.sync(this.renderRoot.querySelector<HTMLElement>('.comment-pop'));
    this.#syncTip();
  }

  getContextMenuItems(request: ContextMenuRequest): readonly ContextMenuGroup[] | null {
    const group = reviewCommentMenuGroup(
      request.target,
      this.commentTargets,
      contextMenuMessages(this.#i18n.locale),
      (ref, label, quote) => this.#openCommentPopover(ref, label, quote),
      request.quote ?? null,
    );
    return group === null ? null : [group];
  }

  #openCommentPopover(ref: string, label: string, quote?: string): void {
    const anchor = this.renderRoot.querySelector<Element>(`[data-dpk-target="${CSS.escape(ref)}"]`);
    if (anchor === null) return;
    this.#commentPopover.open(ref, anchor, label, quote === undefined ? {} : { quote });
  }

  /** There is no board here: an enclosing template saves the comment, cancelling the event once it has. */
  #submitComment(target: string, body: string, quote?: string): boolean {
    return !this.dispatchEvent(
      new CustomEvent('dpk-comment-submit', {
        detail: quote === undefined ? { target, body } : { target, body, quote },
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
  }

  get commentTargets(): readonly CommentTargetOption[] {
    if (!this.id || this.#spec === null) return [];
    const group = `${this.subject ?? this.heading ?? this.#m.heading} · ${this.id}`;
    return specTargets(this.#spec).map(({ target, label }) => ({ value: this.#ref(target), label, group }));
  }

  get dataError(): string | null {
    return this.#dataError;
  }

  get #m(): FormalSpecMessages {
    return formalSpecMessages(this.#i18n.locale);
  }

  #current(): FormalSpecData {
    return this.#spec ?? emptyFormalSpecData();
  }

  #apply(spec: FormalSpecData): void {
    this.#spec = spec;
    this.#terms = new Map(spec.terms.map((term) => [term.id, term]));
    this.#dataError = null;
    this.requestUpdate();
  }

  #fail(error: string): void {
    this.#spec = null;
    this.#terms = new Map();
    this.#dataError = error;
    console.error('[dev-process-kit] invalid formal spec data:', error);
    this.requestUpdate();
  }

  #ref(target: SpecTarget): string {
    return `element:${[this.id, ...targetSegments(target)].map((id) => encodeURIComponent(id)).join('/')}`;
  }

  #syncTargets(): void {
    const signature = JSON.stringify(this.commentTargets);
    if (signature === this.#targetSignature) return;
    this.#targetSignature = signature;
    this.dispatchEvent(new CustomEvent('dpk-comment-targets-change', { bubbles: true, composed: true }));
  }

  #toggleClaim(id: string): void {
    const expanded = new Set(this.#expanded);
    if (!expanded.delete(id)) expanded.add(id);
    this.#expanded = expanded;
    if (!expanded.has(id)) {
      const anchor = this.#tip?.anchor;
      if (anchor?.closest('.claim-body')?.id === claimBodyId(id)) this.#hideTip(anchor);
    }
    this.requestUpdate();
  }

  #onHeadClick(event: MouseEvent, id: string): void {
    const origin = event.composedPath()[0];
    if (origin instanceof Element && origin.closest('button, a')) return;
    if ((document.getSelection()?.toString() ?? '') !== '') return;
    this.#toggleClaim(id);
  }

  #syncTip(): void {
    const anchor = this.#tip?.anchor ?? null;
    const opened = this.#previousTipAnchor !== anchor;
    if (opened) {
      this.#previousTipAnchor?.removeAttribute('aria-describedby');
      anchor?.setAttribute('aria-describedby', 'spec-tip');
    }
    this.#previousTipAnchor = anchor;
    const surface = this.renderRoot.querySelector<HTMLElement>('.spec-tip');
    if (!surface || !anchor || !opened) return;
    this.#popovers.open(surface, anchor, { width: 300, height: 240 }, { placement: 'top-start' });
  }

  #showTip(tip: Tip, anchor: HTMLElement): void {
    if (this.#tip?.anchor === anchor) return;
    this.#tip = { tip, anchor };
    this.requestUpdate();
  }

  #hideTip(anchor?: HTMLElement): void {
    if (this.#tip === null || (anchor !== undefined && this.#tip.anchor !== anchor)) return;
    this.#tip = null;
    this.requestUpdate();
  }

  readonly #onKeydown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') this.#hideTip();
  };

  readonly #onPointerdown = (event: PointerEvent): void => {
    if (this.#tip !== null && !event.composedPath().includes(this.#tip.anchor)) this.#hideTip();
  };

  #tipHandlers(tip: Tip) {
    const on = (event: Event, act: (anchor: HTMLElement) => void) => {
      if (event.currentTarget instanceof HTMLElement) act(event.currentTarget);
    };
    const byMouse = (event: PointerEvent) => event.pointerType !== 'touch';
    return {
      enter: (event: PointerEvent) => byMouse(event) && on(event, (anchor) => this.#showTip(tip, anchor)),
      leave: (event: PointerEvent) => byMouse(event) && on(event, (anchor) => this.#hideTip(anchor)),
      show: (event: Event) => on(event, (anchor) => this.#showTip(tip, anchor)),
      hide: (event: Event) => on(event, (anchor) => this.#hideTip(anchor)),
    };
  }

  protected override render(): TemplateResult {
    const m = this.#m;
    const spec = this.#current();
    return html`
      <section class="spec">
        <header class="spec-toolbar">
          <span class="spec-title">${this.heading ?? m.heading}</span>
          ${this.subject ? html`<span class="spec-subject">${this.subject}</span>` : nothing}
          <span class="spec-stats">${this.#renderStats(spec)}</span>
        </header>
        ${
          this.#dataError === null
            ? nothing
            : html`<p class="spec-notice" role="alert">${m.dataError}<br />${this.#dataError}</p>`
        }
        ${this.#dataError === null && spec.claims.length === 0 ? html`<p class="spec-empty">${m.empty}</p>` : nothing}
        <div class="spec-groups">
          ${repeat(
            claimGroups(spec),
            (group) => group.target?.id ?? '',
            (group) => this.#renderGroup(group),
          )}
        </div>
      </section>
      ${this.#renderTip()}
      ${this.#commentPopover.render({
        locale: this.#i18n.locale,
        errorMessage: this.#m.sendFailed,
        submit: (target, body, quote) => this.#submitComment(target, body, quote),
      })}
    `;
  }

  #renderStats(spec: FormalSpecData): TemplateResult {
    const m = this.#m;
    const counts = assuranceCounts(spec);
    const chips = [
      { tone: 'unsound', label: m.incomplete, count: counts.incomplete },
      { tone: 'caveat', label: m.bounded, count: counts.bounded },
      { tone: 'caveat', label: m.conditional, count: counts.conditional },
      { tone: 'planned', label: m.planned, count: counts.planned },
    ].filter((chip) => chip.count > 0);
    return html`${m.claims(spec.claims.length)}
    ${chips.map((chip) => html`<span class="spec-chip" data-tone=${chip.tone}>${chip.label} ${chip.count}</span>`)}`;
  }

  #renderGroup(group: ClaimGroup): TemplateResult {
    const claims = html`<div class="spec-claims">
      ${repeat(
        group.claims,
        (claim) => claim.id,
        (claim) => this.#renderClaim(claim),
      )}
    </div>`;
    const target = group.target;
    if (target === null) return claims;
    return html`<section class="target-group" data-target=${target.id}>
      <header class="target-head" data-dpk-target=${this.#ref({ kind: 'target', target: target.id })}>
        <span class="target-label">${this.#m.target}</span>
        <h3 class="target-name">${target.name}</h3>
        ${target.code === null ? nothing : html`<code class="target-code">${target.code}</code>`}
      </header>
      ${target.summary === null ? nothing : html`<p class="target-summary">${this.#rich(target.summary)}</p>`}
      ${group.claims.length === 0 ? html`<p class="spec-empty">${this.#m.noClaims}</p>` : claims}
    </section>`;
  }

  #renderClaim(claim: Claim): TemplateResult {
    const m = this.#m;
    const assurance = presentAssurance(m, claim.assurance);
    const open = this.#expanded.has(claim.id);
    const tip = this.#tipHandlers({ kind: 'assurance', claim: claim.id });
    const bodyId = claimBodyId(claim.id);
    return html`
      <article class="claim" data-claim=${claim.id} data-tone=${assurance.tone}>
        <div
          class="claim-head"
          data-dpk-target=${this.#ref({ kind: 'claim', claim: claim.id })}
          @click=${(event: MouseEvent) => this.#onHeadClick(event, claim.id)}
        >
          <button
            type="button"
            class="dpk-icon-btn claim-toggle"
            aria-expanded=${open ? 'true' : 'false'}
            aria-controls=${open ? bodyId : nothing}
            aria-label=${open ? m.hideDetails : m.showDetails}
            @click=${() => this.#toggleClaim(claim.id)}
          >
            ${iconChevronRight()}
          </button>
          <h4 class="claim-statement">${this.#rich(claim.statement)}</h4>
          <button
            type="button"
            class="assurance-badge"
            data-tone=${assurance.tone}
            @pointerenter=${tip.enter}
            @pointerleave=${tip.leave}
            @focus=${tip.show}
            @blur=${tip.hide}
            @click=${tip.show}
          >
            ${assurance.label}
          </button>
        </div>
        ${open ? this.#renderClaimBody(claim, bodyId) : nothing}
      </article>
    `;
  }

  #renderClaimBody(claim: Claim, id: string): TemplateResult {
    const m = this.#m;
    const assurance = presentAssurance(m, claim.assurance);
    return html`<div class="claim-body" id=${id}>
      <dl class="claim-parts">
        ${claim.subjects.length === 0 ? nothing : this.#renderPart('subjects', m.subjects, claim, claim.subjects)}
        ${
          claim.premises.length === 0
            ? html`<div class="claim-part" data-part="premises">
                <dt>${m.premises}</dt>
                <dd><p class="claim-none">${m.noPremises}</p></dd>
              </div>`
            : this.#renderPart('premises', m.premises, claim, claim.premises)
        }
        ${this.#renderPart('conclusions', m.conclusions, claim, claim.conclusions)}
      </dl>
      ${
        assurance.itemsLabel === null
          ? nothing
          : html`<div class="assurance" data-tone=${assurance.tone}>
              <p class="assurance-label">${assurance.itemsLabel}</p>
              <ul>
                ${assurance.items.map((item) => html`<li>${this.#rich(item)}</li>`)}
              </ul>
            </div>`
      }
      ${
        claim.examples.length === 0
          ? nothing
          : html`<section class="claim-aside" data-part="examples">
              <h5>${m.examples}</h5>
              ${this.#renderClauses(claim, claim.examples)}
            </section>`
      }
      ${
        claim.notClaimed.length === 0
          ? nothing
          : html`<section class="claim-aside" data-part="not-claimed">
              <h5>${m.notClaimed}</h5>
              ${this.#renderClauses(claim, claim.notClaimed)}
            </section>`
      }
      ${this.#renderFooter(claim)}
    </div>`;
  }

  #renderPart(part: string, label: string, claim: Claim, clauses: readonly Clause[]): TemplateResult {
    return html`<div class="claim-part" data-part=${part}>
      <dt>${label}</dt>
      <dd>${this.#renderClauses(claim, clauses)}</dd>
    </div>`;
  }

  #renderClauses(claim: Claim, clauses: readonly Clause[]): TemplateResult {
    return html`<ul class="clauses">
      ${repeat(
        clauses,
        (clause) => clause.id,
        (clause) =>
          html`<li
            class="clause"
            data-clause=${clause.id}
            data-dpk-target=${this.#ref({ kind: 'clause', claim: claim.id, clause: clause.id })}
          >
            <span class="clause-text">${this.#rich(clause.text)}</span>
          </li>`,
      )}
    </ul>`;
  }

  #renderFooter(claim: Claim): TemplateResult | typeof nothing {
    const m = this.#m;
    const used = claim.terms.flatMap((id) => this.#terms.get(id) ?? []);
    if (used.length === 0 && claim.source === null) return nothing;
    return html`<footer class="claim-foot">
      ${
        used.length === 0
          ? nothing
          : html`<span class="claim-foot-label">${m.usesTerms}</span> ${used.map((term) =>
                this.#renderTermButton('term-chip', term.id, term.name),
              )}`
      }
      ${
        claim.source === null
          ? nothing
          : html`<span class="claim-source"
              >${m.source}: ${claim.source.tool === null ? nothing : html`${claim.source.tool} · `}<code
                >${claim.source.ref}</code
              ></span
            >`
      }
    </footer>`;
  }

  #rich(text: RichText): TemplateResult {
    return html`${text.map((inline) =>
      inline.kind === 'text' ? inline.text : this.#renderTermButton('term', inline.id, inline.label),
    )}`;
  }

  #richStatic(text: RichText): TemplateResult {
    return html`${text.map((inline) =>
      inline.kind === 'text' ? inline.text : html`<span class="term-static">${inline.label}</span>`,
    )}`;
  }

  #renderTermButton(className: string, id: string, label: string): TemplateResult {
    const tip = this.#tipHandlers({ kind: 'term', term: id });
    return html`<button
      type="button"
      class=${className}
      data-term=${id}
      @pointerenter=${tip.enter}
      @pointerleave=${tip.leave}
      @focus=${tip.show}
      @blur=${tip.hide}
      @click=${tip.show}
    >
      ${label}
    </button>`;
  }

  #renderTip(): TemplateResult | typeof nothing {
    const tip = this.#tip?.tip;
    if (tip === undefined) return nothing;
    const content = this.#tipContent(tip);
    if (content === null) return nothing;
    return html`<div
      id="spec-tip"
      class="spec-tip"
      role="tooltip"
      popover="manual"
      data-tone=${content.tone ?? nothing}
    >
      <p class="tip-title">${content.title}</p>
      <p class="tip-body">${content.body}</p>
    </div>`;
  }

  #tipContent(tip: Tip): { title: string; body: TemplateResult | string; tone?: string } | null {
    if (tip.kind === 'term') {
      const term = this.#terms.get(tip.term);
      return term === undefined ? null : { title: term.name, body: this.#richStatic(term.meaning) };
    }
    const claim = this.#spec?.claims.find((candidate) => candidate.id === tip.claim);
    if (claim === undefined) return null;
    const assurance = presentAssurance(this.#m, claim.assurance);
    return { title: assurance.label, body: assurance.detail, tone: assurance.tone };
  }
}
