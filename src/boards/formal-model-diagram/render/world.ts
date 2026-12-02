import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { FormalModelMessages } from '../messages';

import {
  accessLabel,
  type CardView,
  type CrossView,
  type FieldView,
  type FormalModelTarget,
  type InvariantView,
  type SumView,
  type TypeView,
  type WorldView,
} from '../present';
import { invIcon, modelIcon } from './icons';

export type CommentRef = (kind: FormalModelTarget['kind'], ...segments: readonly string[]) => string;

export type WorldHandlers = {
  readonly ref: CommentRef;
  readonly over: (event: Event) => void;
  readonly leave: () => void;
  readonly click: (event: Event) => void;
  readonly keydown: (event: KeyboardEvent) => void;
};

/** The Model pane's canvas content: the BC frames, the model cards and the cross-model band. */
export const renderWorld = (
  view: WorldView,
  props: { readonly hidden: boolean; readonly frames: boolean },
  m: FormalModelMessages,
  handlers: WorldHandlers,
): TemplateResult => html`<div
  class="qc-world"
  id="fm-pane-model"
  role="tabpanel"
  aria-labelledby="fm-tab-model"
  ?hidden=${props.hidden}
  @mouseover=${handlers.over}
  @mouseleave=${handlers.leave}
  @click=${handlers.click}
  @keydown=${handlers.keydown}
>
  <div class="qc-bc-layer" ?hidden=${!props.frames}>
    ${view.frames.map(
      (frame) => html`<div class="qc-bc" data-bc=${frame.id} style=${frame.style}>
        <span class="qc-bc-label" data-dpk-target=${handlers.ref('bc', frame.id)}
          ><b>BC:${frame.id}</b><span>${frame.label}</span></span
        >
      </div>`,
    )}
  </div>
  <div class="qc-cards">
    ${repeat(
      view.cards,
      (card) => card.id,
      (card) => renderCard(card, m, handlers.ref),
    )}
  </div>
  <div class="qc-cross-band" style=${view.bandStyle}>
    <span class="qc-cross-label">${m.crossInvariants(view.cross.length)}</span>
    <div class="qc-cross-grid">${view.cross.map((invariant) => renderCross(invariant, handlers.ref))}</div>
  </div>
</div>`;

const renderCard = (card: CardView, m: FormalModelMessages, ref: CommentRef): TemplateResult => html`<article
  class=${card.className}
  role="button"
  tabindex="0"
  data-erd="model:${card.id}"
  data-model=${card.id}
  data-bc=${card.bc}
  data-dpk-target=${ref('model', card.id)}
  aria-pressed=${card.pressed ? 'true' : nothing}
  style=${card.style}
>
  <header class="qc-card-head">
    <div class="qc-head-top">
      ${modelIcon}
      <span class="qc-model-name" title=${card.id}>${card.name}</span>
      <span class="qc-model-jp">${card.label}</span>
      <span class=${`qc-gw qc-head-gw${card.head ? ` is-${card.head}` : ''}`} data-gw=${card.id} aria-hidden="true"
        >${card.head ? accessLabel(card.head) : ''}</span
      >
    </div>
    <div class="qc-head-sub">
      <span class="qc-sig" title=${card.signature}>${card.signature}</span>
      ${
        card.variants === null
          ? nothing
          : html`<span class="qc-model-sumsig"
              >=
              ${card.variants.map(
                (name, index) =>
                  html`${index > 0 ? html`<span class="qc-sum-bar">|</span>` : nothing}<span class="qc-variant-tag"
                      >${name}</span
                    >`,
              )}</span
            >`
      }
      <span class=${`qc-unchanged${card.unchanged ? ' is-on' : ''}`} data-unchanged=${card.id}>${m.unchanged}</span>
    </div>
  </header>
  <ul class="qc-fields">
    ${card.fields.map((field) => renderField(field, m, ref))}
    ${
      card.variants === null
        ? nothing
        : html`<li class="qc-variants">
            ${card.variantFields.map(
              (variant) => html`<div class="qc-variant">
                <div class="qc-variant-head">
                  <span class="qc-sum-bar">|</span><span class="qc-variant-tag">${variant.name}</span>
                </div>
                ${
                  variant.fields.length === 0
                    ? nothing
                    : html`<ul class="qc-fields qc-variant-fields">
                        ${variant.fields.map((field) => renderField(field, m, ref))}
                      </ul>`
                }
              </div>`,
            )}
          </li>`
    }
  </ul>
  ${card.sum === null ? nothing : html`<div class="qc-model-sum">${renderSum(card.sum)}</div>`}
  <div class="qc-invs">
    <div class="qc-invs-label">${invIcon}<span>${m.localInvariants(card.invariants.length)}</span></div>
    ${card.invariants.map((invariant) => renderInvariant(invariant, ref))}
  </div>
</article>`;

const renderField = (field: FieldView, m: FormalModelMessages, ref: CommentRef): TemplateResult =>
  html`<li
      class=${field.className}
      role="button"
      tabindex="0"
      data-erd="field:${field.id}"
      data-field-row=${field.id}
      data-dpk-target=${ref('field', field.model, field.name)}
      aria-pressed=${field.pressed ? 'true' : nothing}
      title=${field.title}
    >
      <span class="qc-field-main"
        ><span class="qc-field-name">${field.name}</span
        >${field.key ? html`<span class="qc-tag qc-tag--key">${m.key}</span>` : nothing}${
          field.ref ? html`<span class="qc-tag qc-tag--ref" title="→ ${field.ref}">${m.refTag}</span>` : nothing
        }</span
      >
      <span class="qc-field-type">${field.type}</span>
      <span class=${`qc-gw${field.mark ? ` is-${field.mark}` : ''}`} data-gw=${field.id} aria-hidden="true"
        >${field.mark ? accessLabel(field.mark) : ''}</span
      >
    </li>
    ${field.sum === null ? nothing : html`<li class="qc-field-sum">${renderSum(field.sum)}</li>`}`;

const renderEnum = (tags: readonly string[]): TemplateResult =>
  html`<span class="qc-enum"
    >${tags.map(
      (tag, index) =>
        html`${index > 0 ? html`<span class="qc-sum-bar">|</span>` : nothing}<span class="qc-enum-tag">${tag}</span>`,
    )}</span
  >`;

const renderType = (type: TypeView): TemplateResult =>
  html`${type.text}${type.enumTags === null ? nothing : renderEnum(type.enumTags)}`;

const renderSum = (sum: SumView): TemplateResult =>
  sum.kind === 'enum'
    ? renderEnum(sum.tags)
    : html`<div class="qc-sum">
        ${sum.variants.map(
          (variant) => html`<div class="qc-sum-variant">
            <div class="qc-sum-head">
              <span class="qc-sum-bar">|</span><span class="qc-sum-tag">${variant.tag}</span>${
                variant.payload === null
                  ? nothing
                  : html`<span class="qc-sum-type">${renderType(variant.payload)}</span>`
              }
            </div>
            ${
              variant.fields.length === 0
                ? nothing
                : html`<dl class="qc-sum-fields">
                    ${variant.fields.map(
                      (field) =>
                        html`<dt>${field.name}</dt>
                          <dd>${renderType(field.type)}</dd>`,
                    )}
                  </dl>`
            }
          </div>`,
        )}
      </div>`;

const renderStatus = (invariant: InvariantView): TemplateResult =>
  html`<span class="qc-status qc-status--${invariant.status}" title=${invariant.bound ?? nothing}
    >${invariant.status}</span
  >`;

const renderInvariant = (invariant: InvariantView, ref: CommentRef): TemplateResult => html`<div
  class=${invariant.className}
  role="button"
  tabindex="0"
  data-erd="inv:${invariant.id}"
  data-inv=${invariant.id}
  data-dpk-target=${ref('invariant', invariant.id)}
  aria-pressed=${invariant.pressed ? 'true' : nothing}
>
  <div class="qc-inv-top"><span class="qc-inv-title">${invariant.title}</span>${renderStatus(invariant)}</div>
  <code class="qc-inv-expr qc-expr">${invariant.expr}</code>
</div>`;

const renderCross = (invariant: CrossView, ref: CommentRef): TemplateResult => html`<div
  class=${invariant.className}
  role="button"
  tabindex="0"
  data-erd="inv:${invariant.id}"
  data-inv=${invariant.id}
  data-dpk-target=${ref('invariant', invariant.id)}
  aria-pressed=${invariant.pressed ? 'true' : nothing}
  style=${invariant.style}
>
  <div class="qc-cross-id">${invIcon}<span>${invariant.id}</span>${renderStatus(invariant)}</div>
  <div class="qc-cross-title">${invariant.title}</div>
  <code class="qc-inv-expr qc-expr">${invariant.expr}</code>
  <div class="qc-cross-refs">${invariant.refs.map((name) => html`<span class="qc-cross-ref">${name}</span>`)}</div>
</div>`;
