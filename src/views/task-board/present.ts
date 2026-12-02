import type {
  ActionDescription,
  ActionTarget,
  ActionTone,
  CommentTargetOption,
  DraftAction,
  Navigation,
} from '../../core/types';
import type { TaskBoardMessages } from './messages';
import type { BoardTab } from './render/tabs';

import { payloadFor } from '../../core/schema';
import { targetRef } from '../../core/target';
import { taskBoardActions } from './actions';
import {
  TODO_STATUSES,
  findDesign,
  findMember,
  findQuestion,
  findTodo,
  isAnswered,
  isHumanTodo,
  isPlanned,
  todosOfDesign,
  type DesignDoc,
  type MemberKind,
  type ProposalDecision,
  type Question,
  type TaskBoardState,
  type Todo,
  type TaskStatus,
  type TodoStatus,
} from './model';

export const taskStatusLabel = (m: TaskBoardMessages, status: TaskStatus): string => {
  switch (status) {
    case 'working':
      return m.statusWorking;
    case 'waiting':
      return m.statusWaiting;
    case 'blocked':
      return m.statusBlocked;
    case 'done':
      return m.statusDone;
  }
};

export const todoStatusLabel = (m: TaskBoardMessages, status: TodoStatus): string => {
  switch (status) {
    case 'todo':
      return m.todoTodo;
    case 'doing':
      return m.todoDoing;
    case 'blocked':
      return m.todoBlocked;
    case 'done':
      return m.todoDone;
  }
};

export const memberKindLabel = (m: TaskBoardMessages, kind: MemberKind): string =>
  kind === 'agent' ? m.kindAgent : m.kindHuman;

const assigneeName = (m: TaskBoardMessages, state: TaskBoardState, assignee: string | null): string =>
  assignee === null ? m.unassigned : (findMember(state, assignee)?.name ?? assignee);

export const taskBoardTitle = (state: TaskBoardState): string =>
  state.title === '' ? 'Task Context Board' : state.title;

/** Never throws: an unknown target falls back to its raw id. */
export const taskPageTargetLabel = (m: TaskBoardMessages, state: TaskBoardState, target: ActionTarget): string => {
  switch (target.type) {
    case 'todo': {
      const todo = findTodo(state, target.id);
      return `${todo?.proposed === true ? m.proposalGroup : m.todoGroup} · ${todo?.title ?? target.id}`;
    }
    case 'design': {
      const design = findDesign(state, target.id);
      return `${m.designGroup} · ${design?.title ?? target.id}`;
    }
    case 'question': {
      const question = findQuestion(state, target.id);
      return question === undefined ? target.id : `${question.ref} · ${question.title}`;
    }
    case 'page':
      return m.wholeBoard;
    default:
      return target.id;
  }
};

type Summary = {
  readonly title: string;
  readonly tone: ActionTone;
  readonly body?: string;
  /** Overrides the label derived from the target (a new todo has no target of its own). */
  readonly targetLabel?: string;
};

const decisionTitle = (m: TaskBoardMessages, decision: ProposalDecision | 'clear'): Summary => {
  switch (decision) {
    case 'accept':
      return { title: m.accepted, tone: 'update' };
    case 'decline':
      return { title: m.declined, tone: 'update' };
    case 'clear':
      return { title: m.decisionCleared, tone: 'delete' };
  }
};

/** `before` is the pre-draft state: the "from" side of a change. */
const summarize = (m: TaskBoardMessages, before: TaskBoardState, action: DraftAction): Summary => {
  switch (action.type) {
    case 'ANSWER_QUESTION': {
      const payload = payloadFor(taskBoardActions.ANSWER_QUESTION, action);
      if (payload.kind === 'clear') return { title: m.answerCleared, tone: 'delete' };
      if (payload.kind === 'approve') {
        const assumption = findQuestion(before, action.target.id)?.assumption ?? null;
        return { title: m.approved, tone: 'update', ...(assumption === null ? {} : { body: m.quoted(assumption) }) };
      }
      return { title: m.answered, tone: 'update', body: m.quoted(payload.text.slice(0, 120)) };
    }
    case 'DECIDE_PROPOSAL':
      return decisionTitle(m, payloadFor(taskBoardActions.DECIDE_PROPOSAL, action).decision);
    case 'SET_TODO_STATUS': {
      const { status } = payloadFor(taskBoardActions.SET_TODO_STATUS, action);
      const from = findTodo(before, action.target.id)?.status;
      const to = todoStatusLabel(m, status);
      return {
        title: m.statusChanged,
        tone: 'update',
        body: from === undefined ? to : m.change(todoStatusLabel(m, from), to),
      };
    }
    case 'ADD_TODO': {
      const payload = payloadFor(taskBoardActions.ADD_TODO, action);
      return {
        title: m.todoAdded,
        tone: 'create',
        targetLabel: `${m.todoGroup} · ${payload.title}`,
        ...(payload.assignee === null ? {} : { body: `${m.assignee}: ${assigneeName(m, before, payload.assignee)}` }),
      };
    }
    case 'DELETE_TODO':
      return { title: m.todoRemoved, tone: 'delete' };
    default:
      return { title: action.type, tone: 'meta' };
  }
};

export const describeTaskBoardAction = (
  m: TaskBoardMessages,
  action: DraftAction,
  state: TaskBoardState,
  base?: TaskBoardState,
): ActionDescription => {
  let summary: Summary;
  try {
    summary = summarize(m, base ?? state, action);
  } catch {
    summary = { title: action.type, tone: 'meta' };
  }
  return {
    title: summary.title,
    targetLabel: summary.targetLabel ?? taskPageTargetLabel(m, state, action.target),
    tone: summary.tone,
    ...(summary.body === undefined ? {} : { summary: summary.body }),
  };
};

export const serializeTaskBoardAction = (action: DraftAction): string =>
  `${action.type} ${targetRef(action.target)} ${JSON.stringify(action.payload)}`;

/** Outputs carry a copy button instead: a link or a path is not something to discuss in place. */
export const taskBoardCommentTargets = (
  m: TaskBoardMessages,
  state: TaskBoardState,
): readonly CommentTargetOption[] => [
  ...state.questions.map((question) => ({
    value: `question:${question.id}`,
    label: `${question.ref} · ${question.title}`,
    group: m.questionGroup,
  })),
  ...state.todos.map((todo) => ({
    value: `todo:${todo.id}`,
    label: todo.title,
    group: todo.proposed ? m.proposalGroup : m.todoGroup,
  })),
  ...state.designs.map((design) => ({
    value: `design:${design.id}`,
    label: design.title,
    group: m.designGroup,
  })),
];

/** The board is one page: nothing to resolve. */
export const resolveTaskBoardNavigation = (_state: TaskBoardState, navigation: Navigation): Navigation => navigation;

/** How many notes are attached to a target, e.g. `todo:write-tests`. */
export type CommentCount = (target: string) => number;

export type QuestionReply = 'none' | 'approve' | 'answer';

export type QuestionViewModel = {
  readonly id: string;
  readonly ref: string;
  readonly title: string;
  readonly description: string | null;
  readonly blocking: boolean;
  /** Without one (a blocking question only) there is nothing to approve: the reader answers. */
  readonly assumption: string | null;
  readonly reply: QuestionReply;
  readonly resolved: boolean;
  readonly draft: string;
  readonly comments: number;
};

export type QuestionsViewModel = {
  /** The agent cannot go on until these are decided: always shown first. */
  readonly blocking: readonly QuestionViewModel[];
  /** The agent goes ahead on its assumption and adjusts if the reader answers otherwise. */
  readonly provisional: readonly QuestionViewModel[];
  readonly resolved: number;
  readonly total: number;
  readonly open: number;
  /** Blockers not replied to yet: while any is left, the agent is stuck. */
  readonly blockingOpen: number;
};

const presentQuestion = (state: TaskBoardState, question: Question, comments: CommentCount): QuestionViewModel => {
  const answer = state.answers[question.id];
  return {
    id: question.id,
    ref: question.ref,
    title: question.title,
    description: question.description,
    blocking: question.blocking,
    assumption: question.assumption,
    reply: answer?.kind ?? 'none',
    resolved: isAnswered(state, question),
    draft: answer?.kind === 'answer' ? answer.text : '',
    comments: comments(`question:${question.id}`),
  };
};

export const presentQuestions = (state: TaskBoardState, comments: CommentCount): QuestionsViewModel => {
  const questions = state.questions.map((question) => presentQuestion(state, question, comments));
  const resolved = questions.filter((question) => question.resolved).length;
  return {
    blocking: questions.filter((question) => question.blocking),
    provisional: questions.filter((question) => !question.blocking),
    resolved,
    total: questions.length,
    open: questions.length - resolved,
    blockingOpen: questions.filter((question) => question.blocking && !question.resolved).length,
  };
};

export type MemberOption = {
  readonly id: string;
  readonly label: string;
};

/** Where a proposed todo stands: `null` for a todo the agent was asked to do. */
export type ProposalState = 'pending' | ProposalDecision | null;

export type TodoViewModel = {
  readonly id: string;
  readonly title: string;
  readonly note: string | null;
  readonly reason: string | null;
  readonly design: { readonly id: string; readonly title: string } | null;
  readonly status: TodoStatus;
  readonly statusLabel: string;
  readonly assignee: string | null;
  readonly assigneeName: string | null;
  readonly assigneeKind: MemberKind | null;
  /** A person has it, so the reader sets its status; the agent reports its own. */
  readonly editable: boolean;
  readonly proposal: ProposalState;
  readonly added: boolean;
  readonly changed: boolean;
  readonly comments: number;
  /** `data-grill-questions` for it, when it names any of the page's questions. */
  readonly questions?: string;
};

export type TodoFilter = 'all' | 'human';

export type TodoProgress = {
  readonly done: number;
  readonly total: number;
  readonly label: string;
};

export type TaskLaneTone = 'gray' | 'blue' | 'red' | 'green';

export type TaskLaneViewModel = {
  readonly status: TodoStatus;
  readonly label: string;
  readonly tone: TaskLaneTone;
  readonly cards: readonly TodoViewModel[];
};

export type TasksViewModel = {
  /** Every status in reading order: an empty column keeps the board's shape. */
  readonly lanes: readonly TaskLaneViewModel[];
  /** `all` whenever the board names no person to filter by. */
  readonly filter: TodoFilter;
  readonly canFilter: boolean;
  /** How many todos people have, done ones included. */
  readonly humanCount: number;
  /** Over the planned todos: a proposal counts once the reader accepts it. */
  readonly progress: TodoProgress;
  readonly statuses: readonly { readonly value: TodoStatus; readonly label: string }[];
  /** Empty when the board names nobody: then there is nothing to assign to. */
  readonly members: readonly MemberOption[];
};

const LANE_TONES: Readonly<Record<TodoStatus, TaskLaneTone>> = {
  todo: 'gray',
  doing: 'blue',
  blocked: 'red',
  done: 'green',
};

export type DesignTaskViewModel = {
  readonly id: string;
  readonly title: string;
  readonly status: TodoStatus;
  readonly statusLabel: string;
  /** `pending`, `accept`, `decline`, or `null` for a todo the agent was asked to do. */
  readonly proposal: ProposalState;
};

export type DesignViewModel = {
  readonly id: string;
  readonly title: string;
  readonly body: string | null;
  readonly tasks: readonly DesignTaskViewModel[];
  readonly comments: number;
  readonly questions?: string;
};

export type DesignListItemViewModel = {
  readonly id: string;
  readonly title: string;
  readonly taskCount: number;
};

export type DesignsViewModel = {
  readonly items: readonly DesignListItemViewModel[];
  /** The doc whose body is open, or `null` when the board has no doc. */
  readonly selected: DesignViewModel | null;
};

/** The selected doc is view state; a doc the agent has since removed falls back to the first. */
export const presentDesigns = (
  m: TaskBoardMessages,
  state: TaskBoardState,
  comments: CommentCount,
  selectedId: string | null = null,
): DesignsViewModel => {
  const selected = state.designs.find((design) => design.id === selectedId) ?? state.designs[0];
  return {
    items: state.designs.map((design) => ({
      id: design.id,
      title: design.title,
      taskCount: todosOfDesign(state, design.id).length,
    })),
    selected: selected === undefined ? null : presentDesign(m, state, selected, comments),
  };
};

const presentDesign = (
  m: TaskBoardMessages,
  state: TaskBoardState,
  design: DesignDoc,
  comments: CommentCount,
): DesignViewModel => ({
  id: design.id,
  title: design.title,
  body: design.body,
  tasks: todosOfDesign(state, design.id).map((todo) => ({
    id: todo.id,
    title: todo.title,
    status: todo.status,
    statusLabel: todoStatusLabel(m, todo.status),
    proposal: todo.proposed ? (state.decisions[todo.id] ?? 'pending') : null,
  })),
  comments: comments(`design:${design.id}`),
  ...(design.questions === undefined ? {} : { questions: design.questions }),
});

const presentTodo = (
  m: TaskBoardMessages,
  state: TaskBoardState,
  base: TaskBoardState,
  todo: Todo,
  comments: CommentCount,
): TodoViewModel => {
  const before = findTodo(base, todo.id);
  const member = findMember(state, todo.assignee);
  const design = todo.design === null ? undefined : findDesign(state, todo.design);
  return {
    id: todo.id,
    title: todo.title,
    note: todo.note,
    reason: todo.reason,
    design: design === undefined ? null : { id: design.id, title: design.title },
    status: todo.status,
    statusLabel: todoStatusLabel(m, todo.status),
    assignee: todo.assignee,
    assigneeName: member?.name ?? null,
    assigneeKind: member?.kind ?? null,
    editable: isHumanTodo(state, todo),
    proposal: todo.proposed ? (state.decisions[todo.id] ?? 'pending') : null,
    added: todo.added,
    changed: before !== undefined && before.status !== todo.status,
    comments: comments(`todo:${todo.id}`),
    ...(todo.questions === undefined ? {} : { questions: todo.questions }),
  };
};

export const presentTasks = (
  m: TaskBoardMessages,
  state: TaskBoardState,
  base: TaskBoardState,
  comments: CommentCount,
  requested: TodoFilter = 'all',
): TasksViewModel => {
  const canFilter = state.members.some((member) => member.kind === 'human');
  const filter = canFilter ? requested : 'all';
  const todos = state.todos.map((todo) => presentTodo(m, state, base, todo, comments));
  const human = (todo: TodoViewModel): boolean => todo.assigneeKind === 'human';
  const shown = filter === 'human' ? todos.filter(human) : todos;
  const planned = state.todos.filter((todo) => isPlanned(state, todo));
  const done = planned.filter((todo) => todo.status === 'done').length;
  return {
    lanes: TODO_STATUSES.map((status) => ({
      status,
      label: todoStatusLabel(m, status),
      tone: LANE_TONES[status],
      cards: shown.filter((todo) => todo.status === status),
    })),
    filter,
    canFilter,
    humanCount: todos.filter(human).length,
    progress: {
      done,
      total: planned.length,
      label: planned.length === 0 ? m.noTodosYet : m.progress(done, planned.length),
    },
    statuses: TODO_STATUSES.map((value) => ({ value, label: todoStatusLabel(m, value) })),
    members: state.members.map((member) => ({
      id: member.id,
      label: m.memberOption(member.name, memberKindLabel(m, member.kind)),
    })),
  };
};

export type OutputLocation = { readonly kind: 'url'; readonly host: string } | { readonly kind: 'path' };

/** Only a scheme followed by `//` is a URL; a drive letter (`C:\work`) stays a path. */
export const outputLocation = (href: string): OutputLocation => {
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(href)) return { kind: 'path' };
  try {
    return { kind: 'url', host: new URL(href).host };
  } catch {
    return { kind: 'path' };
  }
};

export type OutputViewModel = {
  readonly id: string;
  readonly title: string;
  /** A label was given, so the href is shown on its own line too. */
  readonly labelled: boolean;
  readonly href: string;
  readonly kind: string | null;
  readonly description: string | null;
  readonly place: OutputLocation;
  readonly questions?: string;
};

/** What the board draws: its tab, the agent's status and the four parts behind the tabs. */
export type TaskBoardPageView = {
  readonly tab: BoardTab;
  readonly status: TaskStatus | null;
  readonly copied: string | null;
  readonly outputs: readonly OutputViewModel[];
  readonly questions: QuestionsViewModel;
  readonly designs: DesignsViewModel;
  readonly tasks: TasksViewModel;
};

export type TaskBoardUiState = {
  readonly tab: BoardTab;
  readonly todoFilter: TodoFilter;
  readonly selectedDesign: string | null;
  /** The output the reader last copied. */
  readonly copied: string | null;
};

export const presentTaskBoardPage = (
  m: TaskBoardMessages,
  state: TaskBoardState,
  base: TaskBoardState,
  ui: TaskBoardUiState,
  comments: CommentCount,
): TaskBoardPageView => ({
  tab: ui.tab,
  status: state.status,
  copied: ui.copied,
  outputs: presentOutputs(state),
  questions: presentQuestions(state, comments),
  designs: presentDesigns(m, state, comments, ui.selectedDesign),
  tasks: presentTasks(m, state, base, comments, ui.todoFilter),
});

export const presentOutputs = (state: TaskBoardState): readonly OutputViewModel[] =>
  state.outputs.map((output) => ({
    id: output.id,
    title: output.label ?? output.href,
    labelled: output.label !== null,
    href: output.href,
    kind: output.kind,
    description: output.description,
    place: outputLocation(output.href),
    ...(output.questions === undefined ? {} : { questions: output.questions }),
  }));
