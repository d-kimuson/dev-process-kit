import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import type { PanelMessages } from './messages';
import type { PanelIntent } from './model';
import type { PanelItem, PanelViewModel } from './present';

import { iconClose, iconComment, iconLink, iconMove, iconPencil, iconPlus, iconTrash } from '../../core/icons';
import { handleTextSubmitKey } from '../../core/text-submit-controller';

export type PanelSend = (intent: PanelIntent) => void;

/** A small colored glyph so a draft action's kind reads at a glance, before its title. */
const iconForTone = (tone: PanelItem['tone']): TemplateResult => {
  switch (tone) {
    case 'comment':
      return iconComment();
    case 'create':
      return iconPlus();
    case 'update':
      return iconPencil();
    case 'delete':
      return iconTrash();
    case 'move':
      return iconMove();
    default:
      return iconLink();
  }
};

/** Renders plain view data and translates DOM events into typed intents. */
export const renderPanel = (
  m: PanelMessages,
  vm: PanelViewModel,
  send: PanelSend,
  { embedded = false, headless = false }: { readonly embedded?: boolean; readonly headless?: boolean } = {},
): TemplateResult => html`
  ${embedded || headless ? nothing : html`<header><h2>${headingOf(m, vm.section)}</h2></header>`}
  ${
    vm.issues.length > 0
      ? html`<div class="issues" role="alert">
          <strong>${m.rejected}</strong>
          <ul>
            ${vm.issues.map((issue) => html`<li>${issue}</li>`)}
          </ul>
        </div>`
      : nothing
  }
  ${vm.composer ? renderComposer(m, vm, send) : nothing} ${renderGroups(m, vm, send)}
  <footer>
    ${
      embedded || vm.send === 'hidden'
        ? nothing
        : html`<button
            class="dpk-btn dpk-btn--accent"
            type="button"
            ?disabled=${vm.send === 'disabled'}
            @click=${() => send({ kind: 'send' })}
          >
            ${m.sendToClaude}
          </button>`
    }
    <div class="footer-actions">
      ${
        embedded
          ? nothing
          : html`<button
              class=${vm.send === 'hidden' ? 'dpk-btn dpk-btn--accent' : 'dpk-btn'}
              type="button"
              title=${m.copyTitle}
              ?disabled=${!vm.hasDraft}
              @click=${() => send({ kind: 'copy' })}
            >
              ${m.copy}
            </button>`
      }
      <button
        class="dpk-btn dpk-btn--ghost"
        type="button"
        ?disabled=${!vm.hasDraft}
        @click=${() => send({ kind: 'clear' })}
      >
        ${m.clear}
      </button>
    </div>
    ${vm.flash ? html`<span class="flash" role="status">${vm.flash}</span>` : nothing}
  </footer>
`;

const headingOf = (m: PanelMessages, section: PanelViewModel['section']): string =>
  section === 'changes' ? m.changesHeading : section === 'comments' ? m.commentsHeading : m.heading;

const renderComposer = (m: PanelMessages, vm: PanelViewModel, send: PanelSend): TemplateResult => html`
  <div class="composer">
    ${vm.quote === null ? nothing : html`<blockquote class="composer-quote">${vm.quote}</blockquote>`}
    <textarea
      class="dpk-textarea"
      aria-label=${m.commentLabel}
      placeholder=${m.commentPlaceholder}
      .value=${vm.body}
      @input=${(event: Event) => {
        if (event.currentTarget instanceof HTMLTextAreaElement)
          send({ kind: 'input', body: event.currentTarget.value });
      }}
      @keydown=${(event: KeyboardEvent) => {
        if (handleTextSubmitKey(event) === 'submit') send({ kind: 'submit' });
      }}
    ></textarea>
    ${
      vm.attachment.kind === 'explicit'
        ? html`<div class="row">
            <button class="chip" type="button" aria-label=${m.detach} @click=${() => send({ kind: 'clear-target' })}>
              ${vm.target.label} ${iconClose()}
            </button>
          </div>`
        : vm.attachment.kind === 'checkbox'
          ? html`<div class="row">
              <label class="attach">
                <input
                  type="checkbox"
                  .checked=${vm.attachment.checked}
                  @change=${(event: Event) => {
                    if (event.currentTarget instanceof HTMLInputElement)
                      send({ kind: 'attach', current: event.currentTarget.checked });
                  }}
                />
                <span>${m.attachTo(vm.attachment.group)}</span>
              </label>
            </div>`
          : nothing
    }
    <div class="row">
      <span class="target-line">→ ${vm.target.label}</span>
      <button
        class="dpk-btn dpk-btn--accent"
        type="button"
        ?disabled=${!vm.canSubmit}
        @click=${() => send({ kind: 'submit' })}
      >
        ${m.addNote}
      </button>
    </div>
  </div>
`;

const renderEmpty = (text: string, hint: string): TemplateResult => html`<div class="empty">
  <div class="empty-box">
    ${iconComment()}
    <p>${text}</p>
    <p class="empty-hint">${hint}</p>
  </div>
</div>`;

const renderList = (m: PanelMessages, items: readonly PanelItem[], send: PanelSend): TemplateResult => html`<ul
  class="list"
>
  ${repeat(
    items,
    (item) => item.id,
    (item) => renderItem(m, item, send),
  )}
</ul>`;

/**
 * One section shows its own list (or why it is empty). Both together are
 * headed apart, review comments first: they are what the reader wrote to the agent.
 */
const renderGroups = (m: PanelMessages, vm: PanelViewModel, send: PanelSend): TemplateResult => {
  const [only] = vm.groups;
  if (vm.groups.length === 1 && only) {
    if (only.items.length > 0) return html`<div class="groups">${renderList(m, only.items, send)}</div>`;
    return only.kind === 'changes'
      ? renderEmpty(m.emptyChanges, m.emptyChangesHint)
      : renderEmpty(m.emptyComments, m.emptyCommentsHint);
  }
  if (vm.groups.every((group) => group.items.length === 0)) return renderEmpty(m.empty, m.emptyHint);
  return html`<div class="groups">
    ${vm.groups
      .filter((group) => group.items.length > 0)
      .map(
        (group) => html`<section class="group" data-kind=${group.kind}>
          <h3 class="group-head">
            ${group.kind === 'changes' ? m.changesHeading : m.commentsHeading}
            <span class="group-count">${group.items.length}</span>
          </h3>
          ${renderList(m, group.items, send)}
        </section>`,
      )}
  </div>`;
};

const renderItemActions = (m: PanelMessages, item: PanelItem, send: PanelSend): TemplateResult => html`
  <span class="item-actions">
    ${
      item.edit.kind === 'available'
        ? html`<button
            class="dpk-icon-btn item-edit"
            type="button"
            aria-label=${m.editComment}
            title=${m.editComment}
            @click=${() => send({ kind: 'edit-start', id: item.id, body: item.text.body })}
          >
            ${iconPencil()}
          </button>`
        : nothing
    }
    <button
      class="dpk-icon-btn"
      type="button"
      aria-label=${m.deleteAction}
      @click=${() => send({ kind: 'delete', id: item.id })}
    >
      ${iconClose()}
    </button>
  </span>
`;

/**
 * Where a comment was left. The host that can take the reader there makes it a
 * button — the move a change's “Show” makes — and leaves it a plain label when
 * the target has nowhere to go, like the whole page.
 */
const renderTarget = (item: PanelItem, send: PanelSend): TemplateResult =>
  item.canShow
    ? html`<button
        class="item-target item-target--link"
        type="button"
        title=${item.targetLabel}
        @click=${() => send({ kind: 'show', ref: item.target })}
      >
        <bdi>${item.targetLabel}</bdi>
      </button>`
    : html`<span class="item-target" title=${item.targetLabel}><bdi>${item.targetLabel}</bdi></span>`;

/**
 * What the comment is about, under its target line: the words the reader
 * picked, and, for a comment picked on an element, that element's tag — which
 * is all an image or an icon has to say.
 */
const renderQuote = (item: PanelItem): TemplateResult | typeof nothing => {
  if (item.quote === null && item.elementTag === null) return nothing;
  const kind = item.elementTag === null ? nothing : html`<span class="item-quote-kind">${item.elementTag}</span>`;
  return html`<blockquote class="item-quote">${kind}${item.quote ?? ''}</blockquote>`;
};

/**
 * A comment is read for what it says: its words lead, under one quiet line
 * naming where it was left. A change has no words of the reader's own, so it
 * leads with what changed and shows its target beneath.
 */
const renderItem = (m: PanelMessages, item: PanelItem, send: PanelSend): TemplateResult => {
  const stale = item.stale ? html`<span class="stale-badge">${item.stale}</span>` : nothing;
  const author = item.author === null ? nothing : html`<span class="item-author">${item.author}</span>`;
  const body =
    item.edit.kind === 'editing'
      ? renderEditor(m, item.edit, send)
      : item.text.kind === 'comment'
        ? html`<p class="item-body">${item.text.body}</p>`
        : item.text.body
          ? html`<div class="item-summary">${item.text.body}</div>`
          : nothing;
  const quote = renderQuote(item);
  return html`
    <li class="item" data-tone=${item.tone} data-stale=${String(item.stale !== null)} data-id=${item.id}>
      ${
        item.text.kind === 'comment'
          ? html`<div class="item-head">
              ${renderTarget(item, send)}${author}${stale} ${renderItemActions(m, item, send)}
            </div>`
          : html`<div class="item-head">
                <span class="item-icon">${iconForTone(item.tone)}</span>
                <span class="item-title">${item.title}</span>${stale} ${renderItemActions(m, item, send)}
              </div>
              <div class="item-meta"><span class="item-target">${item.targetLabel}</span>${author}</div>`
      }
      ${quote} ${body} ${item.code === null ? nothing : html`<code class="item-code">${item.code}</code>`}
    </li>
  `;
};

const renderEditor = (
  m: PanelMessages,
  edit: { readonly body: string; readonly canSave: boolean; readonly hint: string },
  send: PanelSend,
): TemplateResult => html`
  <div class="item-editor">
    <textarea
      class="dpk-textarea"
      aria-label=${m.editLabel}
      title=${edit.hint}
      .value=${edit.body}
      @input=${(event: Event) => {
        if (event.currentTarget instanceof HTMLTextAreaElement)
          send({ kind: 'edit-input', body: event.currentTarget.value });
      }}
      @keydown=${(event: KeyboardEvent) => {
        if (handleTextSubmitKey(event) === 'submit') send({ kind: 'edit-save' });
        else if (event.key === 'Escape' && !event.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          send({ kind: 'edit-cancel' });
        }
      }}
    ></textarea>
    <div class="row item-editor-actions">
      <button
        class="dpk-btn dpk-btn--ghost"
        type="button"
        data-dpk-text-discard
        @click=${() => send({ kind: 'edit-cancel' })}
      >
        ${m.cancelEdit}
      </button>
      <button
        class="dpk-btn dpk-btn--accent"
        type="button"
        ?disabled=${!edit.canSave}
        @click=${() => send({ kind: 'edit-save' })}
      >
        ${m.saveEdit}
      </button>
    </div>
  </div>
`;
