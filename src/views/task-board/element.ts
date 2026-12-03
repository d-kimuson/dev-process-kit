import { html, nothing, type TemplateResult } from 'lit';

import type { Locale } from '../../core/i18n';
import type { SidebarLayout } from '../../core/layouts/sidebar/model';
import type { ShellRegions, ViewRenderContext } from '../../core/shell/contracts';
import type { ActionTarget } from '../../core/types';
import type { TaskBoardState } from './model';

import { atomStyles } from '../../components/atoms/styles';
import { defineSelect } from '../../components/select';
import { ViewElement } from '../../core/element';
import { pageLocalTarget } from '../../core/page/page-target';
import { SelectControllerRegistry } from '../../core/select/controller';
import { REVEAL_TARGET_EVENT, type RevealTargetDetail } from '../../core/shell/reveal';
import { parseTargetRef } from '../../core/target';
import { copyText } from '../../lib/dom/clipboard';
import { taskBoardDefinitionFor } from './definition';
import { taskBoardIntents, type TaskBoardIntents } from './intents';
import { taskBoardMessages, type TaskBoardMessages } from './messages';
import { presentTaskBoardPage, taskStatusLabel, type TaskBoardPageView, type TodoFilter } from './present';
import { renderDesigns } from './render/designs';
import { renderQuestions } from './render/questions';
import { renderOutputs } from './render/records';
import { renderTabPanel, renderTabs, tabAfterKey, type BoardTab } from './render/tabs';
import { renderTasks } from './render/tasks';
import { taskBoardStyles } from './styles';

export type TaskBoardSurface = {
  readonly vm: TaskBoardPageView;
  readonly intents: TaskBoardIntents;
};

const COPIED_MS = 1500;

/** The targets a tab of this board holds; every other target is the page's to show. */
const TAB_TARGET_TYPES: ReadonlySet<string> = new Set(['design', 'question', 'todo']);

/**
 * `<dpk-view-task-board>` — the left rail holds the outputs the agent produced: out of the way of
 * the review, which floats over the page's right-hand edge.
 */
export class DpkViewTaskBoard extends ViewElement<TaskBoardState, TaskBoardSurface> {
  static override styles = [ViewElement.styles, atomStyles, taskBoardStyles];

  static override properties = {
    tab: { state: true },
    todoFilter: { state: true },
    selectedDesign: { state: true },
  };

  declare private tab: BoardTab;
  declare private todoFilter: TodoFilter;
  declare private selectedDesign: string | null;

  #focusAnswer: string | null = null;
  #copied: string | null = null;
  #copiedTimer: ReturnType<typeof setTimeout> | undefined;
  #draggingTodo: string | null = null;
  /** One status select per todo, since each card needs its own stable open/active state. */
  readonly #statusSelects = new SelectControllerRegistry(this);

  constructor() {
    super();
    this.tab = 'designs';
    this.todoFilter = 'all';
    this.selectedDesign = null;
  }

  protected override get sidebarLayout(): SidebarLayout {
    return { side: 'left', defaultWidth: 288, narrow: 'drawer' };
  }

  protected override definitionFor(locale: Locale) {
    return taskBoardDefinitionFor(locale);
  }

  /** The board has no navigation: a change's target is brought forward by its tab, or by the todo filter. */
  protected override showTarget(target: ActionTarget): void {
    switch (target.type) {
      case 'design':
        this.tab = 'designs';
        this.selectedDesign = target.id;
        return;
      case 'question':
        this.tab = 'questions';
        return;
      case 'todo':
        this.tab = 'tasks';
        this.todoFilter = 'all';
        return;
    }
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener(REVEAL_TARGET_EVENT, this.#onRevealTarget);
  }

  /**
   * Opens the tab a target sits in before the reveal scrolls to it. Every panel
   * stays in the tree while its tab is closed, so the target is marked but out of
   * sight, and the reveal cannot reach it without this answer.
   */
  readonly #onRevealTarget = (event: CustomEvent<RevealTargetDetail>): void => {
    const target = pageLocalTarget(parseTargetRef(event.detail.ref));
    if (!TAB_TARGET_TYPES.has(target.type)) return;
    event.preventDefault();
    this.showTarget(target);
  };

  override disconnectedCallback(): void {
    this.removeEventListener(REVEAL_TARGET_EVENT, this.#onRevealTarget);
    super.disconnectedCallback();
    clearTimeout(this.#copiedTimer);
  }

  protected override renderSurface(context: ViewRenderContext<TaskBoardState>): TaskBoardSurface {
    return {
      vm: presentTaskBoardPage(
        taskBoardMessages(this.locale),
        context.state,
        context.base,
        {
          tab: this.tab,
          todoFilter: this.todoFilter,
          selectedDesign: this.selectedDesign,
          copied: this.#copied,
        },
        context.commentCount,
      ),
      intents: this.#intents(context),
    };
  }

  protected override renderRegions({ vm, intents }: TaskBoardSurface): ShellRegions {
    const m = taskBoardMessages(this.locale);
    const { tab, questions } = vm;
    return {
      header: this.#renderHeaderStatus(m, vm),
      // The outputs sit on the left, clear of the review's own right-hand rail.
      sidebar: html`<div class="board-rail">${renderOutputs(m, vm.outputs, vm.copied, intents)}</div>`,
      main: html`
        <div class="board">
          ${renderTabs(
            m,
            tab,
            { questions: questions.open, alert: questions.blockingOpen > 0 },
            (next) => {
              this.tab = next;
            },
            (event) => this.#tabKey(event),
          )}
          ${renderTabPanel('designs', tab, renderDesigns(m, vm.designs, intents))}
          ${renderTabPanel(
            'questions',
            tab,
            questions.total === 0
              ? html`<p class="dpk-empty board-empty" data-variant="dashed">${m.noQuestions}</p>`
              : renderQuestions(m, questions, intents),
          )}
          ${renderTabPanel('tasks', tab, renderTasks(m, vm.tasks, intents, this.#statusSelects))}
        </div>
      `,
    };
  }

  #intents(context: ViewRenderContext<TaskBoardState>): TaskBoardIntents {
    return taskBoardIntents(context, {
      carriedTodo: () => this.#draggingTodo,
      carryTodo: (todoId) => {
        this.#draggingTodo = todoId;
      },
      selectDesign: (designId) => {
        this.selectedDesign = designId;
      },
      filterTodos: (filter) => {
        this.todoFilter = filter;
      },
      focusAnswer: (questionId) => {
        this.#focusAnswer = questionId;
      },
      copy: (outputId, href) => void this.#copy(outputId, href),
    });
  }

  protected override updated(): void {
    super.updated();
    const focus = this.#focusAnswer;
    if (focus === null) return;
    this.#focusAnswer = null;
    this.renderRoot.querySelector<HTMLTextAreaElement>(`[data-answer-text="${focus}"]`)?.focus();
  }

  #tabKey(event: KeyboardEvent): void {
    const next = tabAfterKey(this.tab, event.key);
    if (next === null) return;
    event.preventDefault();
    this.tab = next;
    void this.updateComplete.then(() =>
      this.renderRoot.querySelector<HTMLButtonElement>(`[data-tab="${next}"]`)?.focus(),
    );
  }

  /** The agent's status stays in view while the reader scrolls the board. */
  #renderHeaderStatus(m: TaskBoardMessages, vm: TaskBoardPageView): TemplateResult | typeof nothing {
    if (vm.status === null) return nothing;
    return html`<span class="dpk-status board-status board-status--header" data-status=${vm.status}>
      ${taskStatusLabel(m, vm.status)}
    </span>`;
  }

  async #copy(outputId: string, href: string): Promise<void> {
    if (!(await copyText(href))) return;
    clearTimeout(this.#copiedTimer);
    this.#copied = outputId;
    this.requestUpdate();
    this.#copiedTimer = setTimeout(() => {
      this.#copied = null;
      this.requestUpdate();
    }, COPIED_MS);
  }
}

export const defineTaskBoardElement = (): void => {
  defineSelect();
  if (!customElements.get('dpk-view-task-board')) {
    customElements.define('dpk-view-task-board', DpkViewTaskBoard);
  }
};
