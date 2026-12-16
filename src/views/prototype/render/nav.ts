import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { repeat } from 'lit/directives/repeat.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';

import type { SelectController } from '../../../core/select/controller';
import type { PrototypeNavIntents } from '../intents';
import type { PrototypeMessages } from '../messages';

import { iconClose, iconNote } from '../../../core/render/icons';
import { onCommit } from '../../../lib/dom/events';
import { renderMarkdown } from '../../../lib/markdown';
import {
  prototypeAppMarks,
  type AppScreen,
  type AppSection,
  type NavMarks,
  type NavStep,
  type PrototypeNavView,
  type ScreenLocation,
  type ScreenTreeNode,
} from '../present';
import { PROTOTYPE_VIEWS, type PrototypeView } from '../view-mode';

export type NavSelects = {
  readonly app: SelectController;
  readonly activity: SelectController;
  readonly story: SelectController;
};

export const renderNav = (
  vm: PrototypeNavView,
  m: PrototypeMessages,
  intents: PrototypeNavIntents,
  selects: NavSelects,
): TemplateResult => {
  return html`
    <div class="nav">
      ${renderViewSwitch(vm.view, m, intents)}
      ${
        vm.view === 'app'
          ? renderAppScreens(vm, m, intents, selects.app)
          : vm.scenario !== null
            ? renderScenarioNav(vm.scenario, m, intents, selects)
            : html`<p class="nav-empty">${m.noActivityBefore}<code>activities</code>${m.noActivityAfter}</p>`
      }
    </div>
  `;
};

const VIEW_NAME = { scenario: 'viewScenario', app: 'viewApp' } as const;
const VIEW_HINT = { scenario: 'viewScenarioHint', app: 'viewAppHint' } as const;

const renderViewSwitch = (
  current: PrototypeView,
  m: PrototypeMessages,
  intents: PrototypeNavIntents,
): TemplateResult => html`<nav class="dpk-segmented view-switch" aria-label=${m.viewLabel}>
  ${PROTOTYPE_VIEWS.map(
    (view) =>
      html`<a
        class="view-option"
        href=${intents.viewHref(view)}
        title=${m[VIEW_HINT[view]]}
        aria-current=${view === current ? 'page' : nothing}
        data-view=${view}
        >${m[VIEW_NAME[view]]}</a
      >`,
  )}
</nav>`;

const renderAppScreens = (
  vm: PrototypeNavView,
  m: PrototypeMessages,
  intents: PrototypeNavIntents,
  select: SelectController,
): TemplateResult => {
  const { sections, current, description } = vm.app;
  const row: ScreenRow = { vm, intents, m };
  const others = current?.others ?? [];
  return html`
    ${sections.length > 1 && current ? renderAppSelect(m, sections, current, select, intents) : nothing}
    ${
      sections.length === 1 && current?.app.description
        ? html`<p class="app-description">${current.app.description}</p>`
        : nothing
    }
    <div class="steps-head">
      <span class="dpk-label">${m.appScreens}</span>
      <span class="dpk-label">${current?.screens.length ?? 0}</span>
    </div>
    <p class="app-hint">${m.appScreensHint}</p>
    ${current?.trees.map(
      (tree) => html`<section class="app-tree">
        <h3 class="app-origin">${hostOf(tree.origin)}</h3>
        <ul class="tree">
          ${renderTreeNode(row, tree.root, 0)}
        </ul>
      </section>`,
    )}
    ${
      others.length === 0
        ? nothing
        : html`<section class="app-group">
            ${(current?.trees.length ?? 0) > 0 ? html`<h3 class="app-group-heading">${m.appOutsideBrowser}</h3>` : nothing}
            <ul class="steps app-screens">
              ${others.map((screen) => {
                const isOn = isCurrent(row, screen);
                return html`<li class="step-row" data-current=${String(isOn)}>
                  <a
                    class="step-link"
                    href=${intents.appScreenHref(screen.screen.id)}
                    aria-current=${isOn ? 'page' : nothing}
                  >
                    <span class="step-name">${screen.screen.title}</span>
                    ${renderNotes(row, screen)}
                  </a>
                </li>`;
              })}
            </ul>
          </section>`
    }
    ${
      description
        ? html`<div class="detail">
            <div class="screen-description dpk-prose">${unsafeHTML(renderMarkdown(description))}</div>
          </div>`
        : nothing
    }
  `;
};

const renderAppSelect = (
  m: PrototypeMessages,
  sections: readonly AppSection[],
  current: AppSection,
  select: SelectController,
  intents: PrototypeNavIntents,
): TemplateResult => html`<div class="field">
  <span class="dpk-label">${m.appSelectLabel}</span>
  ${select.render({
    options: sections.map((section, index) => ({ value: String(index), label: section.app.name })),
    trailing: (option) => {
      const section = sections[Number(option.value)];
      return section ? renderMarks(m, prototypeAppMarks(section.app)) : nothing;
    },
    value: String(sections.indexOf(current)),
    onChange: (value) => {
      const first = sections[Number(value)]?.screens[0];
      if (first) intents.selectApp(first.screen.id);
    },
    ariaLabel: m.appSelectLabel,
  })}
  ${current.app.description ? html`<p class="app-description">${current.app.description}</p>` : nothing}
</div>`;

type ScreenRow = {
  readonly vm: PrototypeNavView;
  readonly intents: PrototypeNavIntents;
  readonly m: PrototypeMessages;
};

const renderTreeNode = (row: ScreenRow, node: ScreenTreeNode, depth: number): TemplateResult => html`<li
  class="tree-node"
>
  ${
    node.screens.length === 0 && depth === 0
      ? nothing
      : node.screens.length === 0
        ? html`<div class="tree-row" data-depth=${String(depth)} data-current="false">
            <span class="tree-link" title=${node.path}><code class="tree-path">${node.segment}</code></span>
          </div>`
        : node.screens.map((screen) => {
            const current = isCurrent(row, screen);
            return html`<div class="tree-row" data-depth=${String(depth)} data-current=${String(current)}>
              <a
                class="tree-link"
                href=${row.intents.appScreenHref(screen.screen.id)}
                title=${node.path}
                aria-current=${current ? 'page' : nothing}
              >
                <code class="tree-path">${node.segment}</code>
                <span class="tree-title">${screen.screen.title}</span>
                ${renderNotes(row, screen)}
              </a>
            </div>`;
          })
  }
  ${
    node.children.length > 0
      ? html`<ul class="tree">
          ${node.children.map((child) => renderTreeNode(row, child, depth + 1))}
        </ul>`
      : nothing
  }
</li>`;

const isCurrent = (row: ScreenRow, entry: AppScreen): boolean => entry.screen.id === row.vm.app.currentScreenId;

/** The badges of a place in the sidebar: what this revision changed there, its kept notes, and its review comments. */
const renderMarks = (m: PrototypeMessages, marks: NavMarks, comments = 0): TemplateResult | typeof nothing => {
  if (!marks.changed && marks.notes === 0 && comments === 0) return nothing;
  return html`<span class="nav-marks">
    ${marks.changed ? html`<span class="mark-changed">${m.changed}</span>` : nothing}
    ${
      marks.notes > 0
        ? html`<span class="mark-notes" title=${m.uiNotes(marks.notes)} aria-label=${m.uiNotes(marks.notes)}
            >${iconNote()}${marks.notes}</span
          >`
        : nothing
    }
    ${comments > 0 ? html`<span class="step-note">${comments}</span>` : nothing}
  </span>`;
};

const renderNotes = (row: ScreenRow, entry: AppScreen): TemplateResult | typeof nothing =>
  renderMarks(
    row.m,
    row.vm.screenMarks.get(entry.screen.id) ?? { changed: false, notes: 0 },
    row.vm.screenNotes.get(entry.screen.id) ?? 0,
  );

const hostOf = (origin: string): string => origin.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');

const renderScenarioNav = (
  scenario: NonNullable<PrototypeNavView['scenario']>,
  m: PrototypeMessages,
  intents: PrototypeNavIntents,
  selects: NavSelects,
): TemplateResult => {
  const { activityId, storyId, steps, current, currentRef, screens } = scenario;
  return html`
    <div class="field">
      <span class="dpk-label">Activity</span>
      ${selects.activity.render({
        options: scenario.activities.map((entry) => ({ value: entry.id, label: entry.name })),
        trailing: (option) => {
          const marks = scenario.activities.find((entry) => entry.id === option.value)?.marks;
          return marks ? renderMarks(m, marks) : nothing;
        },
        value: activityId,
        onChange: (value) => intents.selectActivity(value),
        ariaLabel: 'Activity',
      })}
    </div>
    <div class="field">
      <span class="dpk-label">User Story</span>
      ${selects.story.render({
        options: scenario.stories.map((entry) => ({ value: entry.id, label: entry.name })),
        trailing: (option) => {
          const marks = scenario.stories.find((entry) => entry.id === option.value)?.marks;
          return marks ? renderMarks(m, marks) : nothing;
        },
        value: storyId,
        onChange: (value) => intents.selectStory(activityId, value),
        ariaLabel: 'User Story',
      })}
    </div>
    <div class="steps-head">
      <span class="dpk-label">Step</span>
      <span class="dpk-label">${steps.length}</span>
    </div>
    <ol class="steps">
      ${repeat(
        steps,
        (entry: NavStep) => entry.ref,
        (entry: NavStep, index) => html`
          <li class="step-row" data-current=${String(entry.step.id === current?.id)}>
            <a class="step-link" href=${intents.stepHref(activityId, storyId, entry.step.id)}>
              <span class="step-index">${String(index + 1).padStart(2, '0')}</span>
              <span class="step-name">${entry.step.name}</span>
              ${renderMarks(m, entry.marks, entry.commentCount)}
            </a>
            <span class="row-tools">
              <button
                class="dpk-icon-btn"
                type="button"
                aria-label=${m.deleteStepAria}
                @click=${() => intents.deleteStep(entry.ref)}
              >
                ${iconClose()}
              </button>
            </span>
          </li>
        `,
      )}
    </ol>
    <button class="dpk-btn" type="button" @click=${() => intents.addStep(storyId, m.newStepName)}>
      ${m.addStepButton}
    </button>
    ${
      current
        ? keyed(
            currentRef,
            html`<div class="detail">
              <div class="detail-row">
                <span class="dpk-label">${m.stepNameLabel}</span>
                <span class="detail-value">
                  <dpk-inline-edit
                    wrap
                    .value=${current.name}
                    .label=${m.stepNameLabel}
                    @dpk-commit=${onCommit((value) => intents.renameStep(currentRef ?? current.id, value))}
                  ></dpk-inline-edit>
                </span>
              </div>
              <div class="detail-row">
                <span class="dpk-label">${m.descriptionLabel}</span>
                <span class="detail-value">
                  <dpk-inline-edit
                    multiline
                    markdown
                    .value=${current.description ?? ''}
                    .placeholder=${m.descriptionPlaceholder}
                    .label=${m.descriptionLabel}
                    @dpk-commit=${onCommit((value) => intents.describeStep(currentRef ?? current.id, value))}
                  ></dpk-inline-edit>
                </span>
              </div>
              ${renderStepScreens(m, screens, intents)}
            </div>`,
          )
        : nothing
    }
  `;
};

const renderStepScreens = (
  m: PrototypeMessages,
  screens: readonly ScreenLocation[],
  intents: PrototypeNavIntents,
): TemplateResult | typeof nothing => {
  if (screens.length === 0) return nothing;
  return html`<div class="detail-row">
    <span class="dpk-label">${m.screenGroup}</span>
    <span class="detail-value">
      ${screens.map(
        ({ app, screen }) =>
          html`<div class="step-screen-entry">
            <a class="step-screen" href=${intents.appHref(screen.id)} title=${m.openInApp}
              >${app.name} › ${screen.title}</a
            >
            ${
              screen.description
                ? html`<div class="screen-description dpk-prose">
                    ${unsafeHTML(renderMarkdown(screen.description))}
                  </div>`
                : nothing
            }
          </div>`,
      )}
    </span>
  </div>`;
};
