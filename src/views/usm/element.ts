import { html, nothing, type TemplateResult } from 'lit';

import type { TableData } from '../../components/table';
import type { ContextMenuGroup, ContextMenuRequest } from '../../core/context-menu/types';
import type { Locale } from '../../core/i18n';
import type { PanelDetail } from '../../core/panel/dom/host';
import type { DetailIntent } from '../../core/panel/model';
import type { ShellRegions, SettingsSection, ViewRenderContext } from '../../core/shell/contracts';
import type { ActionTarget } from '../../core/types';
import type { UsmTab } from './board-tabs';

import { cardAtom } from '../../components/atoms/render/card';
import { controlAtom } from '../../components/atoms/render/controls';
import { linkStyles } from '../../components/atoms/render/link';
import { defineDiagramEdge } from '../../components/diagram-edge/index';
import { defineDiagramNode } from '../../components/diagram-node/index';
import { defineDiagram } from '../../components/diagram/index';
import { ViewElement } from '../../core/element';
import { PopoverController } from '../../core/popover-controller';
import { SelectController } from '../../core/select/controller';
import { popoverSurface } from '../../core/theme-styles';
import { copyText } from '../../lib/dom/clipboard';
import { DismissController } from '../../lib/dom/dismiss';
import { DragController, type Drop } from '../../lib/dom/drag';
import { pointAnchor } from '../../lib/dom/popover';
import { PriorityOverflowController } from '../../lib/dom/priority-overflow';
import { revealInlineWithin, revealWithin } from '../../lib/dom/scroll';
import { defineUsmBurndownChart } from './components/burndown-chart';
import { defineInternalUsmSettingsSection } from './components/settings-section';
import { defineUsmStoryCard } from './components/story-card';
import { defineInternalUsmStoryDetail } from './components/story-detail';
import { defineUsmWeightBar } from './components/weight-bar';
import { highlightedStoriesOf, highlightOf } from './critical-path';
import { usmDefinitionFor } from './definition';
import { storyMenuGroup } from './dom/story-menu';
import { resolveCellDrop, resolveGroupDrop, resolvePickedStepMove, type CellRef } from './drop';
import {
  usmBoardIntents,
  usmBurndownIntents,
  usmChromeIntents,
  usmMilestoneIntents,
  usmSettingsIntents,
  usmStoryDetailIntents,
  usmTaskIntents,
  type UsmBoardIntents,
  type UsmBurndownIntents,
  type UsmChromeIntents,
  type UsmMilestoneIntents,
  type UsmTaskIntents,
} from './intents';
import { usmMessages, type UsmMessages } from './messages';
import { presentMilestoneOverview, type MilestoneCard } from './milestone-overview';
import { findStory, hasFeature, type UsmState } from './model';
import {
  presentUsmBurndown,
  presentUsmDependencies,
  presentUsmDependencyChoices,
  presentUsmFilter,
  presentUsmHighlight,
  presentUsmMap,
  presentUsmMoveDialog,
  presentUsmStoryDetail,
  presentUsmSettings,
  presentUsmTab,
  presentUsmTabs,
  presentUsmTaskBoard,
  type UsmBurndownView,
  type UsmDependenciesView,
  type UsmFilterView,
  type UsmHighlightView,
  type UsmMapView,
  type UsmMoveDialogView,
  type UsmPageTabView,
  type UsmSettingsSectionKind,
  type UsmTaskBoardView,
} from './present';
import { renderBoard, type UsmDragType } from './render/board';
import { burndownStyles, renderBurndown } from './render/burndown';
import { renderDependencyGraph } from './render/dependencies';
import { highlightStyles } from './render/highlight';
import { mapFilterStyles } from './render/map-filter';
import { mapToolbarStyles, renderMapToolbar } from './render/map-toolbar';
import { renderMilestoneOverview } from './render/milestone-overview';
import { renderMoveDialog } from './render/move-dialog';
import {
  pageTabsStyles,
  renderBoardBar,
  renderBoardHead,
  TABS_MENU_ITEM_HEIGHT,
  TABS_MENU_PADDING,
  TABS_MENU_WIDTH,
} from './render/page-tabs';
import { renderSettingsSection, type UsmSettingsSectionSurface } from './render/settings-section';
import { renderStoryTable } from './render/story-table';
import { renderTaskBoard } from './render/tasks';
import { statusStyles } from './render/tone';
import { storyInfoMarkdown } from './story-copy';
import { storyKey } from './story-key';
import { presentStoryTable, storyOfRowTarget } from './story-table';
import { usmStyles } from './styles';
import { IDLE_MODE, type UsmUiMode } from './ui-mode';

const MOVE_DIALOG_SIZE = { width: 300, height: 240 };

const STATUSES_SECTION = 'statuses';
const LABELS_SECTION = 'labels';
const MEMBERS_SECTION = 'members';

/** One settings section's view and intents, derived from the host's context on every render. */
const usmSettingsSection = (
  kind: UsmSettingsSectionKind,
  context: ViewRenderContext<UsmState>,
  m: UsmMessages,
): UsmSettingsSectionSurface => ({
  view: presentUsmSettings(kind, context.state),
  intents: usmSettingsIntents(kind, context, m),
});

const SETTINGS_SECTION_OF: { readonly [type: string]: string | undefined } = {
  status: STATUSES_SECTION,
  label: LABELS_SECTION,
  member: MEMBERS_SECTION,
};

const FILTER_MENU_WIDTH = 240;
/** The height of one choice in a filter menu, and of the menu's padding: the room the menu asks for. */
const FILTER_OPTION_HEIGHT = 31;
const FILTER_MENU_PADDING = 14;
/** Room kept around a highlighted card brought into view: about the backbone's height and the milestone column's width. */
const HIGHLIGHT_REVEAL_MARGIN = 160;

export type UsmSurface = {
  readonly vm: {
    readonly map: UsmMapView;
    readonly tabs: readonly UsmPageTabView[];
    readonly tab: UsmTab;
    readonly filter: UsmFilterView;
    readonly highlight: UsmHighlightView;
    readonly burndown: UsmBurndownView;
    readonly milestones: readonly MilestoneCard[];
    readonly table: TableData;
    readonly dependencies: UsmDependenciesView;
    readonly tasks: UsmTaskBoardView;
    readonly moveDialog: UsmMoveDialogView | null;
  };
  readonly intents: {
    readonly board: UsmBoardIntents;
    readonly chrome: UsmChromeIntents;
    readonly burndown: UsmBurndownIntents;
    readonly milestones: UsmMilestoneIntents;
    readonly tasks: UsmTaskIntents;
  };
};

export class DpkViewUsm extends ViewElement<UsmState, UsmSurface> {
  static override styles = [
    ViewElement.styles,
    controlAtom,
    cardAtom,
    usmStyles,
    statusStyles,
    linkStyles,
    burndownStyles,
    mapToolbarStyles,
    mapFilterStyles,
    highlightStyles,
    pageTabsStyles,
    popoverSurface,
  ];

  protected override definitionFor(locale: Locale) {
    return usmDefinitionFor(locale);
  }

  static override properties = {
    mode: { state: true },
  };

  declare private mode: UsmUiMode;

  readonly #drag = new DragController<UsmDragType>(this);
  readonly #popovers = new PopoverController(this);
  readonly #tabsFit = new PriorityOverflowController(this, {
    row: () => this.renderRoot.querySelector('.page-nav'),
    items: (row) => [...row.querySelectorAll('.page-tabs [role="tab"]')],
    keyOf: (tab) => tab.getAttribute('data-tab') ?? '',
    kept: (tab) => tab.getAttribute('aria-selected') === 'true',
    more: (row) => row.querySelector('[data-tabs-more-trigger]'),
  });
  /** Whether the map has brought its highlight into view since it was turned on, so the reader's own scrolling is left alone. */
  #revealedHighlight = false;
  readonly #milestoneSelect = new SelectController(this);
  readonly #moveDialogSelect = new SelectController(this);
  #moveDialogStepId: string | null = null;

  constructor() {
    super();
    this.mode = IDLE_MODE;
    // Escape on the map lets go of the selected story; an Escape inside the side panel is the panel's.
    new DismissController(this, {
      open: () => this.navigation['story'] !== undefined,
      closesOn: () => false,
      ownsEscape: (path) =>
        this.mode.kind === 'idle' &&
        !path.some((node) => node instanceof Element && node.localName === 'dpk-internal-layout-panel') &&
        (path.includes(this) || path[0] === document.body || path[0] === document.documentElement),
      dismiss: () => this.context().navigate({ story: null }),
    });
    new DismissController(this, {
      open: () => this.mode.kind === 'filtering',
      closesOn: (path) =>
        !path.some(
          (node) => node instanceof Element && (node.id === 'filter-menu' || node.hasAttribute('data-filter-trigger')),
        ),
      ownsEscape: () => true,
      dismiss: () => (this.mode = IDLE_MODE),
    });
    new DismissController(this, {
      open: () => this.mode.kind === 'choosing-tab',
      closesOn: (path) =>
        !path.some(
          (node) => node instanceof Element && (node.id === 'tabs-menu' || node.hasAttribute('data-tabs-more-trigger')),
        ),
      ownsEscape: () => true,
      dismiss: () => (this.mode = IDLE_MODE),
    });
  }

  protected override renderSurface(context: ViewRenderContext<UsmState>): UsmSurface {
    const m = usmMessages(this.locale);
    const tab = presentUsmTab(context.state, context.navigation);
    return {
      vm: {
        map: presentUsmMap(
          m,
          context.state,
          context.navigation,
          context.commentCount,
          highlightedStoriesOf(context.state, context.navigation),
        ),
        tabs: presentUsmTabs(context.state),
        tab,
        filter: presentUsmFilter(m, context.state, context.navigation),
        highlight: presentUsmHighlight(context.state, context.navigation),
        burndown: presentUsmBurndown(context.state, context.navigation, new Date()),
        milestones: presentMilestoneOverview(context.state),
        table: presentStoryTable(m, context.state),
        dependencies: presentUsmDependencies(context.state, context.navigation),
        tasks: presentUsmTaskBoard(context.state, context.navigation, context.commentCount),
        moveDialog:
          this.mode.kind === 'picking-step'
            ? presentUsmMoveDialog(context.state, this.mode.storyId, this.mode.activityId)
            : null,
      },
      intents: {
        board: usmBoardIntents(context, m, {
          selectStory: (storyId) => this.#onSelectStory(storyId),
          dropOnCell: (cell, drop) => this.#onCellDrop(cell, drop),
          dropOnGroupCell: (activityId, milestoneId, drop) => this.#onGroupDrop(activityId, milestoneId, drop),
          copyStory: (storyId) => this.#copyStory(storyId),
        }),
        chrome: usmChromeIntents(context),
        burndown: usmBurndownIntents(context, m),
        milestones: usmMilestoneIntents(context, m),
        tasks: usmTaskIntents(context, {
          selectStory: (storyId) => this.#onSelectStory(storyId),
          copyStory: (storyId) => this.#copyStory(storyId),
        }),
      },
    };
  }

  protected override renderRegions({ vm, intents }: UsmSurface): ShellRegions {
    return { main: this.#renderMain(vm, intents) };
  }

  protected override renderSettingsSections(
    context: ViewRenderContext<UsmState>,
  ): readonly SettingsSection<UsmState>[] {
    const m = usmMessages(this.locale);
    const sections = [
      renderSettingsSection(STATUSES_SECTION, m.statusesSection, this.locale, (current) =>
        usmSettingsSection('statuses', current, m),
      ),
      renderSettingsSection(LABELS_SECTION, m.labelsSection, this.locale, (current) =>
        usmSettingsSection('labels', current, m),
      ),
    ];
    if (hasFeature(context.state, 'assignees')) {
      sections.push(
        renderSettingsSection(MEMBERS_SECTION, m.membersSection, this.locale, (current) =>
          usmSettingsSection('members', current, m),
        ),
      );
    }
    return sections;
  }

  /**
   * Navigation cannot reach into the settings panel, so "Show" opens the section the target is defined in; a member's section is part of its feature.
   */
  protected override showTarget(target: ActionTarget): void {
    const section = SETTINGS_SECTION_OF[target.type];
    if (section === undefined) return;
    if (target.type === 'member' && !hasFeature(this.context().state, 'assignees')) return;
    this.openSettings(section);
  }

  protected override updated(): void {
    super.updated();
    this.#revealHighlight();
    if (this.mode.kind === 'filtering') {
      const menu = this.renderRoot.querySelector<HTMLElement>('#filter-menu');
      const trigger = this.renderRoot.querySelector(`[data-filter-trigger="${CSS.escape(this.mode.key)}"]`);
      const height = (menu?.childElementCount ?? 0) * FILTER_OPTION_HEIGHT + FILTER_MENU_PADDING;
      if (menu && trigger) this.#popovers.open(menu, trigger, { width: FILTER_MENU_WIDTH, height });
      return;
    }
    if (this.mode.kind === 'choosing-tab') {
      const menu = this.renderRoot.querySelector<HTMLElement>('#tabs-menu');
      const trigger = this.renderRoot.querySelector('[data-tabs-more-trigger]');
      if (!menu) {
        this.mode = IDLE_MODE;
        return;
      }
      const height = menu.childElementCount * TABS_MENU_ITEM_HEIGHT + TABS_MENU_PADDING;
      if (trigger)
        this.#popovers.open(menu, trigger, { width: TABS_MENU_WIDTH, height }, { placement: 'bottom-start' });
      return;
    }
    // The step picker floats where the story was dropped (top layer) until the
    // reader picks or cancels; leaving the mode removes it from the DOM.
    if (this.mode.kind !== 'picking-step') return;
    const dialog = this.renderRoot.querySelector<HTMLElement>('#move-dialog');
    if (dialog) this.#popovers.open(dialog, pointAnchor(this.mode.point.x, this.mode.point.y), MOVE_DIALOG_SIZE);
  }

  /**
   * The margin clears the backbone and the milestone column stuck over the map.
   */
  #revealHighlight(): void {
    // The navigation, not the render context: this runs before the element is initialized too.
    const on = highlightOf(this.navigation) !== null;
    if (!on) {
      this.#revealedHighlight = false;
      return;
    }
    // The scroller is `<dpk-matrix>`'s own; the card is still this element's light-DOM
    // descendant (slotted into matrix, not reparented into its shadow tree).
    const matrix = this.renderRoot.querySelector('dpk-matrix');
    const scroller = matrix?.shadowRoot?.querySelector('.matrix-scroll') ?? null;
    const card = this.renderRoot.querySelector('dpk-internal-usm-story-card[data-highlight="on"]');
    if (this.#revealedHighlight || !scroller || !card) return;
    this.#revealedHighlight = true;
    revealWithin(scroller, card, HIGHLIGHT_REVEAL_MARGIN);
    revealInlineWithin(scroller, card, HIGHLIGHT_REVEAL_MARGIN);
  }

  #renderMain(vm: UsmSurface['vm'], intents: UsmSurface['intents']): TemplateResult {
    const m = usmMessages(this.locale);
    return html`
      ${renderBoardHead(
        renderBoardBar(
          m,
          { map: vm.map, tabs: vm.tabs, tab: vm.tab },
          { chrome: intents.chrome, board: intents.board },
          {
            folded: this.#tabsFit.hidden,
            minimum: this.#tabsFit.minimum,
            open: this.mode.kind === 'choosing-tab',
            toggle: () => (this.mode = this.mode.kind === 'choosing-tab' ? IDLE_MODE : { kind: 'choosing-tab' }),
            close: () => (this.mode = IDLE_MODE),
          },
        ),
        this.#renderToolbar(m, vm, intents.chrome),
      )}
      ${this.#renderTab(m, vm, intents)}
      ${renderMoveDialog(m, vm.moveDialog, this.#moveDialogSelect, this.#moveDialogStepId, {
        pick: (stepId) => {
          this.#moveDialogStepId = stepId;
          this.requestUpdate();
        },
        confirm: (stepId) => this.#confirmPickedStep(stepId),
        cancel: () => {
          this.#moveDialogStepId = null;
          this.mode = IDLE_MODE;
        },
      })}
    `;
  }

  #renderToolbar(m: UsmMessages, vm: UsmSurface['vm'], chrome: UsmChromeIntents): TemplateResult | typeof nothing {
    if (vm.tab !== 'map' || !vm.map.hasSteps) return nothing;
    return renderMapToolbar(m, vm, chrome, {
      openFor: this.mode.kind === 'filtering' ? this.mode.key : null,
      toggle: (key) => {
        const open = this.mode.kind === 'filtering' && this.mode.key === key;
        this.mode = open ? IDLE_MODE : { kind: 'filtering', key };
      },
      close: () => (this.mode = IDLE_MODE),
    });
  }

  #renderTab(m: UsmMessages, vm: UsmSurface['vm'], intents: UsmSurface['intents']): TemplateResult {
    switch (vm.tab) {
      case 'list':
        return renderStoryTable(vm.table, intents.board.selectStory);
      case 'dependencies':
        return renderDependencyGraph(
          m,
          vm.highlight,
          intents.chrome,
          vm.dependencies.graph,
          vm.dependencies.selection,
          intents.board.selectStory,
        );
      case 'tasks':
        return renderTaskBoard(m, vm.tasks, this.#drag, intents.tasks);
      case 'milestones':
        return renderMilestoneOverview(m, vm.milestones, intents.milestones);
      case 'burndown':
        return renderBurndown(m, vm.burndown, intents.burndown, this.#milestoneSelect);
      case 'map':
        return renderBoard({ m, vm: vm.map, drag: this.#drag, intents: intents.board });
    }
  }

  /** The story's card menu copies its info; the map only knows the story. */
  #copyStory(storyId: string): void {
    const story = findStory(this.derivation.state, storyId);
    if (story === undefined) return;
    void copyText(storyInfoMarkdown(usmMessages(this.locale), this.derivation.state, story));
  }

  #onSelectStory(storyId: string): void {
    const context = this.context();
    const story = findStory(context.state, storyId);
    if (!story) return;
    context.navigate({ step: story.stepId, story: story.id });
    this.openPanelDetail();
  }

  /**
   * The story's own items on a row of the list tab, the same three the story's
   * card offers on the map. A row's comment target belongs to `dpk-table`, which
   * contributes the kit's comment item itself; this adds nothing for a card,
   * whose own element already offers these items.
   */
  getContextMenuItems(request: ContextMenuRequest): readonly ContextMenuGroup[] | null {
    const state = this.derivation.state;
    const story = storyOfRowTarget(state, request.target);
    return story === undefined
      ? null
      : [storyMenuGroup(usmMessages(this.locale), story, () => this.#copyStory(story.id))];
  }

  protected override get providesPanelDetail(): boolean {
    return true;
  }

  protected override get panelDetailIntent(): DetailIntent {
    return 'open';
  }

  protected override renderPanelDetail(context: ViewRenderContext<UsmState>): PanelDetail | null {
    const story = findStory(context.state, context.navigation['story']);
    if (story === undefined) return null;
    const m = usmMessages(this.locale);
    const target = { type: 'story', id: story.id };
    const vm = presentUsmStoryDetail(m, context.state, story);
    const intents = usmStoryDetailIntents(context, story.id, {
      openSettings: (section) => this.openSettings(section),
    });
    return {
      key: story.id,
      kind: m.storyDetailKind,
      title: storyKey(story),
      render: () =>
        html`<dpk-internal-usm-story-detail
          .vm=${vm}
          .intents=${intents}
          .choices=${(side: 'blocker' | 'dependent', query: string) =>
            presentUsmDependencyChoices(context.state, story.id, side, query)}
          .messages=${m}
        ></dpk-internal-usm-story-detail>`,
      focus: () =>
        this.renderRoot
          .querySelector<HTMLElement>(`dpk-internal-usm-story-card[data-story="${CSS.escape(story.id)}"]`)
          ?.focus({ preventScroll: true }),
      comment: () => context.requestComment(target),
    };
  }

  #onCellDrop(cell: CellRef, drop: Drop<'story'>): void {
    const context = this.context();
    context.dispatch(resolveCellDrop(context.state, cell, drop.item.id, drop.hoveredId, drop.place));
  }

  /**
   * A drop on an activity column names no step: inside the same activity the story keeps it, across activities the reader picks one.
   */
  #onGroupDrop(activityId: string, milestoneId: string | undefined, drop: Drop<'story'>): void {
    const context = this.context();
    const story = findStory(context.state, drop.item.id);
    if (!story) return;
    if (story.activityId !== activityId) {
      this.#moveDialogStepId = null;
      this.mode = {
        kind: 'picking-step',
        storyId: story.id,
        activityId,
        milestoneId,
        point: { x: drop.event.clientX, y: drop.event.clientY },
      };
      return;
    }
    const input = resolveGroupDrop(context.state, activityId, milestoneId, story.id, drop.hoveredId, drop.place);
    if (input) context.dispatch(input);
  }

  #confirmPickedStep(stepId: string): void {
    const pending = this.mode;
    if (pending.kind !== 'picking-step') return;
    const context = this.context();
    context.dispatch(
      resolvePickedStepMove(context.state, pending.storyId, pending.activityId, stepId, pending.milestoneId),
    );
    this.#moveDialogStepId = null;
    this.mode = IDLE_MODE;
  }
}

export const defineUsmElement = (): void => {
  // The dependencies tab is drawn by the kit's diagram, so the view carries it.
  defineDiagram();
  defineDiagramNode();
  defineDiagramEdge();
  defineUsmStoryCard();
  defineInternalUsmStoryDetail();
  defineInternalUsmSettingsSection();
  defineUsmBurndownChart();
  defineUsmWeightBar();
  if (!customElements.get('dpk-view-usm')) customElements.define('dpk-view-usm', DpkViewUsm);
};
