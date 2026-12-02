import { css, html, nothing, type TemplateResult } from 'lit';
import { FileText, Tag } from 'lucide';

import type { UsmStoryDetailIntents } from '../intents';
import type { UsmMessages } from '../messages';
import type { UserStory } from '../model';
import type { UsmDependencyChoiceView, UsmDependencyRowView, UsmStoryDetailView } from '../present';

import { linkIcon } from '../../../components/atoms/render/link';
import {
  renderDependencyPicker,
  type DependencyChoiceView,
  type DependencyPicker,
} from '../../../components/dependencies/render/picker';
import { renderAssigneeField } from '../../../components/members/render/field';
import { iconCheck, iconClose, iconCopy, iconTrash, lucide } from '../../../core/render/icons';
import { onCommit } from '../../../lib/dom/events';
import { storyIdTitle } from '../story-copy';
import { storyKey } from '../story-key';
import { statusIcon, statusToneStyle } from './tone';

const iconIdTitle = lucide(Tag);
const iconCardInfo = lucide(FileText);

export type StoryCopy = {
  readonly copied: string | null;
  readonly copy: (text: string) => void;
};

export const renderStoryDetail = (
  m: UsmMessages,
  vm: UsmStoryDetailView,
  picker: DependencyPicker,
  choices: (side: 'blocker' | 'dependent', query: string) => readonly UsmDependencyChoiceView[],
  copy: StoryCopy,
  intents: UsmStoryDetailIntents,
): TemplateResult => {
  const story = vm.story;
  return html`<div class="sp-body" data-testid="usm-story-detail" data-story=${story.id}>
    <div class="sp-heading">
      <span class="sp-where">
        ${vm.where === null ? nothing : html`<span>${vm.where.activity}</span><span>${vm.where.step}</span>`}
        <span>${vm.milestoneName}</span>
      </span>
      <div class="sp-copy-row">
        ${renderKeyButton(m, story, copy)}
        ${renderCopyButton(m, copy, {
          role: 'copy-id-title',
          label: m.copyIdTitle,
          text: storyIdTitle(story),
          icon: iconIdTitle,
        })}
        ${renderCopyButton(m, copy, {
          role: 'copy-info',
          label: m.copyStoryInfo,
          text: vm.infoMarkdown,
          icon: iconCardInfo,
        })}
      </div>
      <h3 class="sp-title">
        <dpk-inline-edit
          wrap
          .value=${story.name}
          .label=${m.storyTitleLabel}
          @dpk-commit=${onCommit((name) => intents.rename(name))}
        ></dpk-inline-edit>
      </h3>
    </div>
    ${vm.statuses.length === 0 ? nothing : renderStatusField(m, vm, intents)}
    ${vm.hasEstimates ? renderEstimateField(m, vm, intents) : nothing}
    ${vm.hasAssignees ? renderStoryAssigneeField(m, vm, intents) : nothing} ${renderLabelsField(m, vm, intents)}
    ${renderDependenciesField(m, vm, picker, choices, intents)}
    <section class="sp-field">
      <h3>${m.storyDescriptionLabel}</h3>
      <dpk-inline-edit
        multiline
        markdown
        class="sp-description"
        .value=${story.description ?? ''}
        .label=${m.storyDescriptionLabel}
        @dpk-commit=${onCommit((description) => intents.setDescription(description))}
      ></dpk-inline-edit>
    </section>
    ${renderLinksField(m, vm, intents)} ${renderComments(m, vm, intents)}
    <footer class="sp-foot">
      <button class="dpk-btn dpk-btn--ghost sp-delete" type="button" @click=${intents.removeStory}>
        ${iconTrash()}<span>${m.deleteStoryButton}</span>
      </button>
    </footer>
  </div>`;
};

const renderKeyButton = (m: UsmMessages, story: UserStory, copy: StoryCopy): TemplateResult => {
  const key = storyKey(story);
  const copied = copy.copied === key;
  const label = copied ? m.storyKeyCopied : m.copyStoryKey(key);
  return html`<button
    class="sp-key"
    type="button"
    data-role="copy-key"
    data-copied=${copied ? 'true' : 'false'}
    title=${label}
    aria-label=${label}
    @click=${() => copy.copy(key)}
  >
    <span>${key}</span>${copied ? iconCheck() : iconCopy()}
  </button>`;
};

const renderCopyButton = (
  m: UsmMessages,
  copy: StoryCopy,
  button: { readonly role: string; readonly label: string; readonly text: string; readonly icon: () => TemplateResult },
): TemplateResult => {
  const copied = copy.copied === button.text;
  const label = copied ? m.storyKeyCopied : button.label;
  return html`<button
    class="dpk-icon-btn sp-copy"
    type="button"
    data-role=${button.role}
    data-copied=${copied ? 'true' : 'false'}
    title=${label}
    aria-label=${label}
    @click=${() => copy.copy(button.text)}
  >
    ${copied ? iconCheck() : button.icon()}
  </button>`;
};

const renderStatusField = (m: UsmMessages, vm: UsmStoryDetailView, intents: UsmStoryDetailIntents): TemplateResult => {
  const options = vm.statuses;
  const current = vm.story.statusId;
  return html`<section class="sp-field">
    <h3 id="sp-status-label">${m.storyStatusLabel}</h3>
    <div class="sp-statuses" role="radiogroup" aria-labelledby="sp-status-label">
      ${options.map(
        (option) => html`<button
          class="sp-status"
          type="button"
          role="radio"
          data-status=${option.id}
          aria-checked=${String(option.id === current)}
          style=${statusToneStyle(option.tone)}
          @click=${() => {
            if (option.id === current) return;
            intents.setStatus(option.id);
          }}
        >
          ${statusIcon(option)}<span>${option.name}</span>
        </button>`,
      )}
    </div>
  </section>`;
};

const renderEstimateField = (
  m: UsmMessages,
  vm: UsmStoryDetailView,
  intents: UsmStoryDetailIntents,
): TemplateResult => {
  const current = vm.story.estimateId ?? null;
  const pick = (estimateId: string | null) => (): void => {
    if (estimateId === current) return;
    intents.setEstimate(estimateId);
  };
  const options = vm.estimateOptions;
  return html`<section class="sp-field">
    <h3 id="sp-estimate-label" class="sp-field-head">
      <span>${m.storyEstimateLabel}</span>
      <a class="sp-manage" href=${intents.burndownHref()}>${m.manageEstimates}</a>
    </h3>
    ${
      options.length <= 1
        ? html`<p class="sp-empty">${m.noEstimates}</p>`
        : html`<div class="sp-estimates" role="radiogroup" aria-labelledby="sp-estimate-label">
            ${options.map(
              (option) => html`<button
                class="sp-estimate"
                type="button"
                role="radio"
                data-estimate=${option.id ?? ''}
                title=${option.title}
                aria-checked=${String(option.id === current)}
                @click=${pick(option.id)}
              >
                ${option.name}
              </button>`,
            )}
          </div>`
    }
  </section>`;
};

/** Who the story is assigned to, one member or no one; the members are kept in the settings. */
const renderStoryAssigneeField = (
  m: UsmMessages,
  vm: UsmStoryDetailView,
  intents: UsmStoryDetailIntents,
): TemplateResult => {
  const current = vm.story.assigneeId ?? null;
  return html`<section class="sp-field">
    ${renderAssigneeField({
      messages: {
        label: m.storyAssigneeLabel,
        manage: m.manageMembers,
        none: m.noAssignee,
        empty: m.storyNoMembers,
      },
      members: vm.members,
      selectedId: current,
      pick: (memberId) => {
        if (memberId === current) return;
        intents.setAssignee(memberId);
      },
      manage: () => intents.openSettings('members'),
    })}
  </section>`;
};

const renderLabelsField = (m: UsmMessages, vm: UsmStoryDetailView, intents: UsmStoryDetailIntents): TemplateResult => {
  return html`<section class="sp-field">
    <h3 id="sp-labels-label" class="sp-field-head">
      <span>${m.storyLabelsLabel}</span>
      <button class="sp-manage" type="button" @click=${() => intents.openSettings('labels')}>${m.manageLabels}</button>
    </h3>
    ${
      vm.labels.length === 0
        ? html`<p class="sp-empty">${m.storyNoLabels}</p>`
        : html`<div class="sp-labels" role="group" aria-labelledby="sp-labels-label">
            ${vm.labels.map((label) => {
              const on = label.on;
              return html`<button
                class="sp-label"
                type="button"
                data-label=${label.id}
                aria-pressed=${String(on)}
                style=${statusToneStyle(label.tone)}
                @click=${() => intents.setLabel(label.id, !on)}
              >
                <span class="sp-label-dot" aria-hidden="true"></span><span>${label.name}</span>
              </button>`;
            })}
          </div>`
    }
  </section>`;
};

/** A story taking on a dependent is the same edge seen from its blocker, so either side is edited here. */
const renderDependenciesField = (
  m: UsmMessages,
  vm: UsmStoryDetailView,
  picker: DependencyPicker,
  choices: (side: 'blocker' | 'dependent', query: string) => readonly UsmDependencyChoiceView[],
  intents: UsmStoryDetailIntents,
): TemplateResult => {
  const pickerChoices =
    (side: 'blocker' | 'dependent') =>
    (query: string): readonly DependencyChoiceView[] =>
      choices(side, query).map((choice) => ({
        id: choice.id,
        label: choice.name,
        place: choice.place,
        leading: choice.icon === null ? nothing : statusIcon(choice.icon),
        ...(choice.icon === null ? {} : { toneStyle: statusToneStyle(choice.tone) }),
      }));
  const row = (
    attribute: 'data-blocker' | 'data-dependent',
    other: UsmDependencyRowView,
    removeAria: (name: string) => string,
    remove: () => void,
  ): TemplateResult | typeof nothing => {
    const id = other.id;
    return html`<li
      data-blocker=${attribute === 'data-blocker' ? id : nothing}
      data-dependent=${attribute === 'data-dependent' ? id : nothing}
      data-finished=${String(other.finished)}
    >
      <a class="sp-dep-name" href=${intents.storyHref(id)} style=${statusToneStyle(other.tone)}>
        ${other.icon === null ? nothing : statusIcon(other.icon)}<span>${other.name}</span>
      </a>
      <button
        class="dpk-icon-btn"
        type="button"
        data-role="remove"
        aria-label=${removeAria(other.name)}
        @click=${remove}
      >
        ${iconClose()}
      </button>
    </li>`;
  };
  return html`<section class="sp-field sp-deps">
    <h3>${m.storyDependenciesLabel}</h3>
    <div class="sp-dep-side">
      <h4>${m.storyBlockersLabel}</h4>
      ${
        vm.dependencies.blockers.length === 0
          ? html`<p class="sp-empty">${m.storyNoBlockers}</p>`
          : html`<ul class="sp-dep-list">
              ${vm.dependencies.blockers.map((other) =>
                row('data-blocker', other, m.removeBlockerAria, () => intents.removeBlocker(other.id)),
              )}
            </ul>`
      }
      ${renderDependencyPicker({
        side: 'blocker',
        label: m.addBlockerPlaceholder,
        noMatch: m.noDependencyMatch,
        choicesFor: pickerChoices('blocker'),
        state: picker,
        pick: intents.addBlocker,
      })}
    </div>
    <div class="sp-dep-side">
      <h4>${m.storyDependentsLabel}</h4>
      ${
        vm.dependencies.dependents.length === 0
          ? html`<p class="sp-empty">${m.storyNoDependents}</p>`
          : html`<ul class="sp-dep-list">
              ${vm.dependencies.dependents.map((other) =>
                row('data-dependent', other, m.removeDependentAria, () => intents.removeDependent(other.id)),
              )}
            </ul>`
      }
      ${renderDependencyPicker({
        side: 'dependent',
        label: m.addDependentPlaceholder,
        noMatch: m.noDependencyMatch,
        choicesFor: pickerChoices('dependent'),
        state: picker,
        pick: intents.addDependent,
      })}
    </div>
  </section>`;
};

const renderLinksField = (m: UsmMessages, vm: UsmStoryDetailView, intents: UsmStoryDetailIntents): TemplateResult => {
  const links = vm.links;
  const add = (event: Event): void => {
    event.preventDefault();
    const form = event.currentTarget instanceof HTMLFormElement ? event.currentTarget : null;
    const input = form?.querySelector('input');
    if (!form || !input) return;
    const url = input.value.trim();
    // An invalid URL stays in the field, marked, so nothing typed is lost.
    if (!intents.addLink(url)) {
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    input.removeAttribute('aria-invalid');
    form.reset();
  };
  return html`<section class="sp-field">
    <h3>${m.storyLinksLabel}</h3>
    ${
      links.length === 0
        ? nothing
        : html`<ul class="sp-links">
            ${links.map((link) => {
              const text = link.text;
              return html`<li data-kind=${link.kind}>
                <a class="sp-link" href=${link.url} target="_blank" rel="noopener noreferrer" title=${link.url}>
                  ${linkIcon(link.kind)}
                  <span class="sp-link-text">${text}</span>
                  <span class="sp-link-url">${link.title === text ? link.url : link.title}</span>
                </a>
                <button
                  class="dpk-icon-btn"
                  type="button"
                  aria-label=${m.removeLinkAria(text)}
                  @click=${() => intents.removeLink(link.url)}
                >
                  ${iconClose()}
                </button>
              </li>`;
            })}
          </ul>`
    }
    <form class="sp-add-link" @submit=${add}>
      <input
        class="dpk-input"
        type="url"
        inputmode="url"
        placeholder="https://"
        aria-label=${m.linkUrlLabel}
        @input=${(event: Event) => {
          if (event.currentTarget instanceof HTMLInputElement) event.currentTarget.removeAttribute('aria-invalid');
        }}
      />
      <button class="dpk-btn" type="submit">${m.addLinkButton}</button>
    </form>
  </section>`;
};

const renderComments = (m: UsmMessages, vm: UsmStoryDetailView, intents: UsmStoryDetailIntents): TemplateResult => {
  const story = vm.story;
  return html`<section class="sp-field sp-comments">
    <h3>${m.storyCommentsLabel}</h3>
    <dpk-comment-thread
      inline
      .comments=${vm.comments}
      draft-key=${`story-comment:${story.id}`}
      @dpk-thread-comment-add=${(event: CustomEvent<{ body: string }>) => {
        if (intents.addComment(event.detail.body)) event.preventDefault();
      }}
      @dpk-thread-comment-delete=${(event: CustomEvent<{ id: string }>) => {
        intents.removeComment(event.detail.id);
      }}
    ></dpk-comment-thread>
  </section>`;
};

export const storyDetailStyles = css`
  .sp-body {
    display: grid;
    align-content: start;
    gap: 22px;
  }
  .sp-heading {
    display: grid;
    justify-items: start;
    gap: 6px;
  }
  .sp-where {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 0;
    min-width: 0;
    color: var(--dpk-ink-faint);
    font-size: 11.5px;
    font-weight: 600;
  }
  .sp-where > span + span::before {
    content: '›';
    margin: 0 6px;
    color: var(--dpk-rule-strong);
  }
  .sp-heading .sp-title {
    justify-self: stretch;
  }
  .sp-copy-row {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .sp-copy {
    width: 22px;
    height: 22px;
  }
  .sp-copy svg {
    width: 13px;
    height: 13px;
  }
  .sp-copy[data-copied='true'] {
    color: var(--dpk-green);
  }
  .sp-key {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 2px 7px;
    border: 1px solid var(--dpk-rule);
    border-radius: 6px;
    background: var(--dpk-paper-sunken);
    color: var(--dpk-ink-soft);
    font: inherit;
    font-family: var(--dpk-mono);
    font-size: 11px;
    font-weight: 650;
    line-height: 18px;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
  }
  .sp-key:hover {
    border-color: var(--dpk-rule-strong);
    color: var(--dpk-ink);
  }
  .sp-key:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }
  .sp-key[data-copied='true'] {
    color: var(--dpk-green);
  }
  .sp-key svg {
    flex: none;
    width: 12px;
    height: 12px;
  }
  /* A dependency's name is one nowrap line with an ellipsis, and every grid
     box between it and the panel keeps the default min-width (auto): the line
     would then become the grid's minimum width and make the whole body scroll
     sideways instead of cropping the name. Each level opts out. */
  .sp-body > *,
  .sp-deps > *,
  .sp-dep-side > *,
  .sp-dep-list > li {
    min-width: 0;
  }
  .sp-title {
    margin: 0;
    font-size: 19px;
    font-weight: 700;
    letter-spacing: -0.015em;
    line-height: 1.35;
  }
  .sp-title dpk-inline-edit {
    display: block;
    margin: 0 -4px;
  }
  .sp-field {
    display: grid;
    gap: 8px;
  }
  .sp-field h3 {
    margin: 0;
    color: var(--dpk-ink-faint);
    font-size: 11px;
    font-weight: 650;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .sp-statuses {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .sp-status {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 5px 12px 5px 9px;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: 999px;
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink);
    font: inherit;
    font-size: 12.5px;
    font-weight: 600;
    cursor: pointer;
    transition:
      background 140ms var(--dpk-ease),
      border-color 140ms var(--dpk-ease);
  }
  .sp-status:hover {
    border-color: color-mix(in oklab, var(--usm-tone) 60%, var(--dpk-rule-strong));
  }
  .sp-status:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }
  .sp-status[aria-checked='true'] {
    border-color: var(--usm-tone);
    background: color-mix(in oklab, var(--usm-tone) 14%, var(--dpk-paper-raised));
    box-shadow: inset 0 0 0 1px var(--usm-tone);
  }
  .sp-estimates {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .sp-estimate {
    min-width: 34px;
    padding: 4px 10px;
    border: 1px solid var(--dpk-rule-strong);
    border-radius: var(--dpk-radius-sm);
    background: var(--dpk-paper-raised);
    color: var(--dpk-ink-soft);
    font: inherit;
    font-family: var(--dpk-mono);
    font-size: 12px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
    cursor: pointer;
    transition:
      background 140ms var(--dpk-ease),
      border-color 140ms var(--dpk-ease);
  }
  .sp-estimate[data-estimate=''] {
    font-family: inherit;
    font-weight: 550;
  }
  .sp-estimate:hover {
    border-color: var(--dpk-rule-hover);
  }
  .sp-estimate:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }
  .sp-estimate[aria-checked='true'] {
    border-color: var(--dpk-ink);
    background: var(--dpk-ink);
    color: var(--dpk-paper-raised);
  }
  .sp-field-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .sp-manage {
    /* A button, since it opens the settings rather than moving the page. */
    padding: 0;
    border: 0;
    background: none;
    color: var(--dpk-ink-faint);
    font: inherit;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0;
    text-transform: none;
    cursor: pointer;
  }
  .sp-manage:hover {
    color: var(--dpk-blue);
  }
  .sp-empty {
    margin: 0;
    color: var(--dpk-ink-faint);
    font-size: 12.5px;
  }
  .sp-labels {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .sp-label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px 3px 8px;
    border: 1px dashed var(--dpk-rule-strong);
    border-radius: 999px;
    background: transparent;
    color: var(--dpk-ink-soft);
    font: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition:
      background 140ms var(--dpk-ease),
      border-color 140ms var(--dpk-ease);
  }
  .sp-label:hover {
    border-color: color-mix(in oklab, var(--usm-tone) 60%, var(--dpk-rule-strong));
  }
  .sp-label:focus-visible {
    outline: none;
    box-shadow: var(--dpk-focus);
  }
  .sp-label[aria-pressed='true'] {
    border-style: solid;
    border-color: color-mix(in oklab, var(--usm-tone) 55%, transparent);
    background: color-mix(in oklab, var(--usm-tone) 14%, var(--dpk-paper-raised));
    color: var(--dpk-ink);
  }
  .sp-label-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--usm-tone);
    opacity: 0.5;
  }
  .sp-label[aria-pressed='true'] .sp-label-dot {
    opacity: 1;
  }
  .sp-deps {
    gap: 12px;
  }
  .sp-dep-side {
    display: grid;
    gap: 6px;
  }
  .sp-dep-side h4 {
    margin: 0;
    color: var(--dpk-ink-soft);
    font-size: 11.5px;
    font-weight: 650;
  }
  .sp-dep-list {
    display: grid;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .sp-dep-list li {
    display: flex;
    align-items: center;
    gap: 4px;
    border: 1px solid var(--dpk-rule);
    border-radius: var(--dpk-radius-sm);
    background: var(--dpk-paper-sunken);
  }
  .sp-dep-name {
    display: flex;
    align-items: center;
    gap: 8px;
    flex: 1 1 auto;
    min-width: 0;
    padding: 6px 4px 6px 10px;
    color: var(--dpk-ink);
    font-size: 12.5px;
    font-weight: 600;
    text-decoration: none;
  }
  .sp-dep-name span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sp-dep-name:hover span {
    text-decoration: underline;
  }
  .sp-dep-list li[data-finished='true'] .sp-dep-name span {
    color: var(--dpk-ink-faint);
    text-decoration: line-through;
  }
  .sp-description {
    display: block;
    margin: 0 -4px;
    color: var(--dpk-ink-soft);
    font-size: 13px;
    line-height: 1.65;
  }
  .sp-links {
    display: grid;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .sp-links li {
    display: flex;
    align-items: center;
    gap: 4px;
    border: 1px solid var(--dpk-rule);
    border-radius: var(--dpk-radius-sm);
    background: var(--dpk-paper-sunken);
  }
  .sp-link {
    display: grid;
    grid-template-columns: 16px minmax(0, 1fr);
    column-gap: 9px;
    align-items: center;
    flex: 1 1 auto;
    min-width: 0;
    padding: 7px 4px 7px 10px;
    color: var(--dpk-ink);
    text-decoration: none;
  }
  .sp-link:hover .sp-link-text {
    text-decoration: underline;
  }
  .sp-link svg {
    grid-row: span 2;
    width: 16px;
    height: 16px;
    color: var(--dpk-ink-soft);
  }
  .sp-link-text {
    overflow: hidden;
    font-family: var(--dpk-mono);
    font-size: 12.5px;
    font-weight: 650;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sp-link-url {
    overflow: hidden;
    color: var(--dpk-ink-faint);
    font-size: 11px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sp-add-link {
    display: flex;
    gap: 6px;
  }
  .sp-add-link input {
    flex: 1 1 auto;
    min-width: 0;
  }
  .sp-add-link input[aria-invalid='true'] {
    border-color: var(--dpk-accent);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--dpk-accent) 22%, transparent);
  }
  .sp-comments dpk-comment-thread {
    margin-top: 6px;
  }
  .sp-foot {
    display: flex;
    justify-content: flex-start;
    padding-top: 12px;
    border-top: 1px solid var(--dpk-rule);
  }
  .sp-delete {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--dpk-ink-soft);
  }
  .sp-delete svg {
    width: 14px;
    height: 14px;
  }
`;
