import type { DraftAction } from '../../core/types';

import { assertNever, parseViewAction } from '../../core/schema';
import { taskBoardActions } from './actions';
import {
  findMember,
  findQuestion,
  findTodo,
  isHumanTodo,
  withAnswer,
  withDecision,
  withTodo,
  type TaskBoardState,
} from './model';

/** `null` means "not applicable to this base": the core keeps those actions as stale rather than dropping them. */
export const applyTaskBoardAction = (state: TaskBoardState, action: DraftAction): TaskBoardState | null => {
  const typed = parseViewAction(taskBoardActions, action);
  if (typed === null) return null;
  const id = typed.target.id;
  switch (typed.type) {
    case 'ANSWER_QUESTION': {
      const question = findQuestion(state, id);
      if (question === undefined) return null;
      const answer = typed.payload;
      if (answer.kind === 'clear') return withAnswer(state, id, null);
      if (answer.kind === 'approve') {
        return question.assumption === null ? null : withAnswer(state, id, { kind: 'approve' });
      }
      return withAnswer(state, id, { kind: 'answer', text: answer.text });
    }
    case 'DECIDE_PROPOSAL': {
      if (findTodo(state, id)?.proposed !== true) return null;
      const { decision } = typed.payload;
      return withDecision(state, id, decision === 'clear' ? null : decision);
    }
    case 'SET_TODO_STATUS': {
      const todo = findTodo(state, id);
      if (todo === undefined || !isHumanTodo(state, todo)) return null;
      const { status } = typed.payload;
      return withTodo(state, id, (current) => ({ ...current, status }));
    }
    case 'ADD_TODO': {
      const { payload } = typed;
      if (findTodo(state, payload.id) !== undefined) return null;
      if (payload.assignee !== null && findMember(state, payload.assignee) === undefined) return null;
      return {
        ...state,
        todos: [
          ...state.todos,
          {
            id: payload.id,
            title: payload.title,
            status: 'todo',
            assignee: payload.assignee,
            note: null,
            design: null,
            proposed: false,
            reason: null,
            added: true,
          },
        ],
      };
    }
    case 'DELETE_TODO': {
      if (findTodo(state, id)?.added !== true) return null;
      return { ...state, todos: state.todos.filter((todo) => todo.id !== id) };
    }
    default:
      return assertNever(typed);
  }
};
