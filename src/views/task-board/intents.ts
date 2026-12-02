import type { ViewRenderContext } from '../../core/shell/contracts';
import type { TodoFilter } from './present';

import { createEntityId } from '../../core/target';
import { answerQuestion, addTodo, decideProposal, deleteTodo, setTodoStatus, type AnswerInput } from './actions';
import { findTodo, isHumanTodo, type ProposalDecision, type TaskBoardState, type TodoStatus } from './model';

/** What the board's templates ask for: change the draft, or move the reader between its parts. */
export type TaskBoardIntents = {
  readonly answer: (questionId: string, answer: AnswerInput) => void;
  readonly answerOther: (questionId: string) => void;
  readonly decide: (todoId: string, decision: ProposalDecision | 'clear') => void;
  readonly selectDesign: (designId: string) => void;
  readonly setStatus: (todoId: string, status: TodoStatus) => void;
  readonly filterTodos: (filter: TodoFilter) => void;
  readonly addTodo: (title: string, assignee: string | null) => void;
  readonly deleteTodo: (todoId: string) => void;
  readonly beginTodoDrag: (todoId: string) => void;
  readonly endTodoDrag: () => void;
  /** Keeps the browser from refusing the drop while a card is being carried. */
  readonly allowTodoDrop: (event: DragEvent) => void;
  readonly dropTodo: (status: TodoStatus) => void;
  readonly copy: (outputId: string, href: string) => void;
  /** Opens the review rail with a note on `target` (`todo:write-tests`). */
  readonly comment: (target: string) => void;
};

/** The element's own state and effects; a card being carried and the copied output live there. */
export type TaskBoardIntentEffects = {
  readonly carriedTodo: () => string | null;
  readonly carryTodo: (todoId: string | null) => void;
  readonly selectDesign: (designId: string) => void;
  readonly filterTodos: (filter: TodoFilter) => void;
  readonly focusAnswer: (questionId: string) => void;
  readonly copy: (outputId: string, href: string) => void;
};

export const taskBoardIntents = (
  context: ViewRenderContext<TaskBoardState>,
  effects: TaskBoardIntentEffects,
): TaskBoardIntents => {
  const answer = (questionId: string, input: AnswerInput): boolean => {
    return context.dispatch(answerQuestion(questionId, input)).ok;
  };
  return {
    answer: (questionId, input) => {
      answer(questionId, input);
    },
    answerOther: (questionId) => {
      if (answer(questionId, { kind: 'answer', text: '' })) effects.focusAnswer(questionId);
    },
    decide: (todoId, decision) => {
      context.dispatch(decideProposal(todoId, decision));
    },
    selectDesign: (designId) => effects.selectDesign(designId),
    setStatus: (todoId, status) => {
      context.dispatch(setTodoStatus(todoId, status));
    },
    filterTodos: (filter) => effects.filterTodos(filter),
    addTodo: (title, assignee) => {
      // A new todo's id is taken from its title, clear of every todo the board has had.
      const taken = [...context.base.todos, ...context.state.todos].map((todo) => todo.id);
      context.dispatch(addTodo(createEntityId(title, taken), title, assignee));
    },
    deleteTodo: (todoId) => {
      context.dispatch(deleteTodo(todoId));
    },
    beginTodoDrag: (todoId) => effects.carryTodo(todoId),
    endTodoDrag: () => effects.carryTodo(null),
    allowTodoDrop: (event) => {
      // Only a card being carried can be dropped; anything else is the page's own drag.
      if (effects.carriedTodo() === null) return;
      event.preventDefault();
    },
    dropTodo: (status) => {
      const id = effects.carriedTodo();
      effects.carryTodo(null);
      if (id === null) return;
      const todo = findTodo(context.state, id);
      // Only a todo a person has: the agent reports its own progress by rewriting the board.
      if (todo === undefined || todo.status === status || !isHumanTodo(context.state, todo)) return;
      context.dispatch(setTodoStatus(id, status));
    },
    copy: (outputId, href) => effects.copy(outputId, href),
    comment: (target) => context.requestComment(target),
  };
};
