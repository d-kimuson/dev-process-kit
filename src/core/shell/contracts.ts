import type { TemplateResult, nothing } from 'lit';

import type { DraftExport } from '../controller';
import type { StaleAction } from '../derive';
import type { Grill, GrillAnswers } from '../grill';
import type {
  ActionInput,
  BatchDispatchOutcome,
  ActionTarget,
  DispatchOutcome,
  DraftAction,
  Navigation,
  NavigationPatch,
  ValidationIssue,
} from '../types';

export type ViewSnapshot<S> = {
  readonly base: S;
  readonly state: S;
  readonly navigation: Navigation;
  readonly actions: readonly DraftAction[];
  readonly comments: readonly DraftAction[];
  readonly stale: readonly StaleAction[];
  readonly issues: readonly ValidationIssue[];
  readonly grill: Grill;
  readonly answers: GrillAnswers;
};

export type ViewRenderContext<S> = {
  readonly state: S;
  readonly base: S;
  readonly navigation: Navigation;
  readonly actions: readonly DraftAction[];
  readonly comments: readonly DraftAction[];
  readonly stale: readonly StaleAction[];
  readonly commentCount: (target: string | ActionTarget) => number;
  readonly dispatch: (input: ActionInput) => DispatchOutcome;
  readonly dispatchBatch: (inputs: readonly ActionInput[]) => BatchDispatchOutcome;
  readonly navigate: (patch: NavigationPatch, options?: { replace?: boolean }) => void;
  readonly hashFor: (patch: NavigationPatch) => string;
  readonly requestComment: (target: string | ActionTarget) => void;
};

export type ViewApi<S> = {
  readonly version: string;
  readonly template: string;
  readonly host: HTMLElement;
  readonly ready: Promise<void>;
  readonly base: S;
  readonly state: S;
  readonly navigation: Navigation;
  readonly actions: readonly DraftAction[];
  readonly comments: readonly DraftAction[];
  readonly stale: readonly StaleAction[];
  readonly issues: readonly ValidationIssue[];
  dispatch(input: ActionInput): DispatchOutcome;
  dispatchBatch(inputs: readonly ActionInput[]): BatchDispatchOutcome;
  comment(target: string | ActionTarget, body: string): DispatchOutcome;
  /** The comment's target and place in the draft stay. */
  editComment(id: string, body: string): DispatchOutcome;
  removeAction(id: string): void;
  clearActions(): void;
  importDraft(actions: readonly DraftAction[]): void;
  navigate(patch: NavigationPatch, options?: { replace?: boolean }): void;
  hashFor(patch: NavigationPatch): string;
  snapshot(): ViewSnapshot<S>;
  exportDraft(): DraftExport;
  exportBrief(): string;
  subscribe(listener: (snapshot: ViewSnapshot<S>) => void): () => void;
};

/**
 * Every region is optional: one with no content takes no room and draws no
 * buttons.
 */
export type ShellRegions = {
  /**
   * A page content that sits inside a page draws them in a bar of its own
   * instead, since the page owns the screen's one header.
   */
  readonly header?: TemplateResult | typeof nothing;
  /** On the side `sidebarLayout` names. */
  readonly sidebar?: TemplateResult | typeof nothing;
  readonly sidebarHidden?: boolean;
  readonly rail?: TemplateResult | typeof nothing;
  readonly main?: TemplateResult | typeof nothing;
  readonly footer?: TemplateResult | typeof nothing;
};

/**
 * A section is rendered in the side panel's shadow root, not the template's own
 * root, where the template's page CSS does not reach: it must be self-styled
 * (its own shadow root and styles) or carry no styling of its own.
 */
export type SettingsSection<S> = {
  /** Stable within the template; `openSettings(id)` opens it. */
  readonly id: string;
  readonly label: string;
  readonly render: (context: ViewRenderContext<S>) => TemplateResult | typeof nothing;
};

/**
 * `<dpk-app>` draws its active page content's sections, and only that content
 * knows its own state.
 */
export type BoundSettingsSection = {
  readonly id: string;
  readonly label: string;
  render(): TemplateResult | typeof nothing;
};
