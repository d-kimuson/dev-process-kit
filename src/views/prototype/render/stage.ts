import { html, nothing, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { Monitor, Play, RotateCcw, Smartphone, Tablet, User } from 'lucide';

import type { SelectController } from '../../../core/select/controller';
import type { PrototypeStageIntents } from '../intents';
import type { PrototypeMessages } from '../messages';
import type { PrototypePreview } from '../model';

import { iconMaximize, iconMinimize, lucide } from '../../../core/render/icons';
import { renderMarkdown } from '../../../lib/markdown';
import {
  deviceClassOf,
  deviceFor,
  deviceLabel,
  devicesOf,
  hasDevice,
  type DeviceChoice,
  type DeviceClass,
  type DevicePreset,
} from '../devices';
import {
  prototypeMailHeader,
  prototypeStageTargets,
  type MailHeader,
  type PageHeading,
  type PrototypeStageView,
  type StageFrames,
  type StagePane,
} from '../present';
import { renderActionsMenu, renderActionsToggle, type ActionsMenuView } from './actions-menu';
import { renderBrowser, type BrowserFrame } from './browser';
import { renderChangesToggle, type ChangesView } from './changes';
import { renderDemoControls, type DemoControls } from './demo-controls';
import { frameStyle, type FrameWindow } from './frame-size';
import { renderSheet, type SheetFrame } from './sheet';
import {
  renderUiCommentHint,
  renderUiCommentLayer,
  renderUiCommentToggle,
  renderUiComposer,
  type UiCommentView,
} from './ui-comment';
import { renderUiNoteBadges, renderUiNotesPop, type UiNotesView } from './ui-notes';

export { VIEWPORT_MIN_HEIGHT, VIEWPORT_WIDTH } from './frame-size';

export type StageLift = { readonly mode: 'maximized' | 'demo'; readonly height: number };

export type StageDevices = {
  readonly choice: DeviceChoice;
  readonly zoom: number;
  readonly onPick: (id: string) => void;
};

export type StageControls = {
  readonly hasPreviewContent: (previewId: string) => boolean;
  readonly lift: StageLift | null;
  readonly onToggleMaximize: () => void;
  readonly onToggleDemo: () => void;
  readonly onResetData: () => void;
  readonly onLiftedWheel: (event: WheelEvent) => void;
  readonly browser: Omit<BrowserFrame, 'preview' | 'hasContent' | 'viewport' | 'window' | 'demo'> | null;
  readonly devices: StageDevices | null;
  readonly deviceSelect: SelectController;
  /** A sheet preview's grid and selection, by preview id; `null` until its table has been read. */
  readonly sheet: (previewId: string) => SheetFrame | null;
  readonly canvasEvents: {
    readonly click: (event: MouseEvent) => void;
    readonly pointermove: (event: PointerEvent) => void;
    readonly pointerleave: () => void;
    readonly wheel: (event: WheelEvent) => void;
    readonly scroll: () => void;
  };
};

export type StageOptions = StageControls & {
  readonly uiComment: UiCommentView;
  readonly uiNotes: UiNotesView;
  readonly actions: ActionsMenuView;
  readonly changes: ChangesView;
};

export const renderStage = (
  vm: PrototypeStageView,
  m: PrototypeMessages,
  options: StageOptions,
  intents: PrototypeStageIntents,
): TemplateResult => {
  const { located, location } = vm;
  const app = vm.view === 'app';
  const parked = renderParkedPreviews(vm.declaredPreviewIds, []);

  if (located?.kind === 'story') {
    // A story nothing has prototyped yet is still a destination: a mock links
    // its menu item here instead of leaving it dead.
    const { story } = located;
    return html`
      <div class="stage">
        <section class="stage-story" data-dpk-target=${prototypeStageTargets(located, null)}>
          ${renderPageHead(m, vm.storyHeading ?? { title: story.name })}
          ${
            story.description
              ? html`<div class="story-description dpk-prose">${unsafeHTML(renderMarkdown(story.description))}</div>`
              : nothing
          }
          <p class="stage-empty">${m.storyWithoutSteps}</p>
        </section>
        ${parked}
      </div>
    `;
  }

  if (!location) {
    return html`
      <div class="stage">
        ${
          app
            ? html`<p class="stage-empty">${m.noScreens}</p>`
            : html`<p class="stage-empty">
                ${m.noStepBefore}<strong>Activity › UserStory › Step</strong>${m.noStepAfter}
              </p>`
        }
        ${parked}
      </div>
    `;
  }

  const frames = vm.frames;
  if (frames === null) return html`${parked}`;
  const { layout, panes, shown } = frames;
  // Alone on stage, a screen's tabs sit in the stage bar; side by side, each pane carries its own.
  const [single] = layout === 'single' ? panes : [];
  const ui = options.uiComment;
  const lift = options.lift;
  const demo = lift?.mode === 'demo';
  const browser = options.browser;
  // The new tab page (or an unreachable address) covers the page the hash names.
  const onScreen = browser !== null && browser.view.entry?.kind !== 'page' ? [] : shown;
  const [browserPreview] = onScreen;
  const viewport = (browserPreview ?? shown[0])?.viewport ?? 'desktop';
  // A desktop browser has room for the demo's controls at the free end of its tab strip.
  const controlsInBrowser = demo && browser !== null && viewport !== 'mobile';
  const demoControls: DemoControls = {
    onExit: options.onToggleDemo,
    onResetData: options.onResetData,
    uiComment: ui,
    actions: options.actions,
    changes: options.changes,
  };
  const devicePreview = browserPreview ?? shown[0];
  const kind = browser !== null ? 'browser' : (devicePreview?.kind ?? 'browser');
  // A demo's desktop browser is the reader's own screen: it fills the tab rather than a device's size.
  const fills = demo && kind === 'browser' && deviceClassOf(viewport) === 'desktop';
  const devices = options.devices;
  const device = devices === null || fills || !hasDevice(kind) ? null : deviceFor(viewport, devices.choice);
  const frameWindow: FrameWindow | null =
    device !== null && devices !== null
      ? { kind: 'device', width: device.width, height: device.height, zoom: devices.zoom }
      : fills
        ? { kind: 'fill' }
        : null;
  return html`
    ${lift === null ? nothing : html`<div class="stage-placeholder" style=${`height:${lift.height}px`}></div>`}
    <div
      class=${lift === null ? 'stage' : demo ? 'stage is-demo' : 'stage is-maximized'}
      data-ui-comment=${ui.mode.kind}
      popover=${lift === null ? nothing : 'manual'}
      @wheel=${lift === null ? nothing : { handleEvent: options.onLiftedWheel, passive: false }}
    >
      ${
        demo
          ? // A demo is the app alone: no title, no tools, only commenting on it and a way out.
            controlsInBrowser
            ? nothing
            : renderDemoControls(m, demoControls)
          : html`<div class="stage-bar">
              ${renderPageHead(m, vm.heading ?? { title: '' })}
              <div class="stage-tools">
                ${single?.kind === 'screen' && single.tabs.length > 0 ? renderPreviewTabs(frames, single, intents) : nothing}
                ${
                  device !== null && devices !== null
                    ? renderDevicePicker(m, device, devices, options.deviceSelect)
                    : nothing
                }
                ${options.actions.groups.length > 0 ? renderActionsToggle(m, options.actions) : nothing}
                ${shown.length > 0 && app ? renderResetDataToggle(m, options.onResetData) : nothing}
                ${shown.length > 0 ? renderChangesToggle(m, options.changes) : nothing}
                ${
                  // On the page, the rail starts commenting on the UI; a maximized stage covers the rail.
                  shown.length > 0 && lift !== null ? renderUiCommentToggle(m, ui) : nothing
                }
                ${
                  shown.length === 0
                    ? nothing
                    : app
                      ? renderDemoToggle(m, options.onToggleDemo)
                      : renderMaximizeToggle(m, lift !== null, options.onToggleMaximize)
                }
              </div>
            </div>`
      }
      ${
        // The situation belongs to the scenario: a screen of the app view has none.
        vm.situation === undefined ? nothing : renderSituation(m, vm.situation)
      }
      ${demo ? nothing : renderUiCommentHint(m, ui)}
      <div
        class="canvas"
        data-layout=${layout}
        data-dpk-target=${prototypeStageTargets(location, frames)}
        @click=${{ handleEvent: options.canvasEvents.click, capture: true }}
        @pointermove=${{ handleEvent: options.canvasEvents.pointermove, capture: true }}
        @pointerleave=${options.canvasEvents.pointerleave}
        @wheel=${{ handleEvent: options.canvasEvents.wheel, passive: false }}
        @scroll=${{ handleEvent: options.canvasEvents.scroll, capture: true }}
      >
        ${
          browser !== null
            ? renderBrowser(m, {
                ...browser,
                ...(browserPreview === undefined ? {} : { preview: browserPreview }),
                ...(controlsInBrowser ? { demo: demoControls } : {}),
                hasContent: browserPreview === undefined || options.hasPreviewContent(browserPreview.id),
                viewport,
                window: frameWindow ?? { kind: 'fill' },
              })
            : layout === 'side-by-side'
              ? html`<div class="panes">
                  ${panes.map(
                    (pane) =>
                      html`<div class="pane" data-viewport=${pane.preview.viewport} data-pane=${pane.kind}>
                        ${renderPaneHead(frames, pane, intents)}
                        ${renderFrame(
                          vm,
                          m,
                          pane.preview,
                          options.hasPreviewContent(pane.preview.id),
                          null,
                          options.sheet(pane.preview.id),
                        )}
                      </div>`,
                  )}
                </div>`
              : shown.map((preview) =>
                  renderFrame(
                    vm,
                    m,
                    preview,
                    options.hasPreviewContent(preview.id),
                    frameWindow,
                    options.sheet(preview.id),
                  ),
                )
        }
        ${shown.length === 0 ? html`<p class="dpk-label">${m.noPreviewMetadata}</p>` : nothing}
        <div class="changes-layer" aria-hidden="true"></div>
        ${renderUiNoteBadges(m, options.uiNotes)} ${renderUiCommentLayer(m, ui)}
      </div>
      ${renderUiComposer(m, ui)} ${renderUiNotesPop(m, options.uiNotes)} ${renderActionsMenu(m, options.actions)}
      ${renderParkedPreviews(
        vm.declaredPreviewIds,
        onScreen.map((preview) => preview.id),
      )}
    </div>
  `;
};

const iconActor = lucide(User);
const iconPlay = lucide(Play);
const iconResetData = lucide(RotateCcw);
const DEVICE_ICONS = {
  phone: lucide(Smartphone),
  tablet: lucide(Tablet),
  desktop: lucide(Monitor),
} as const satisfies Record<DeviceClass, () => TemplateResult>;

const renderPageHead = (m: PrototypeMessages, heading: PageHeading): TemplateResult => {
  return html`<div class="page-head">
    ${
      heading.actor === undefined
        ? nothing
        : html`<span class="page-actor" role="note" aria-label=${m.pageActor(heading.actor)} title=${heading.actor}>
            ${iconActor()} <span class="page-actor-name">${heading.actor}</span>
          </span>`
    }
    <h2 class="page-title">${heading.title}</h2>
  </div>`;
};

const renderSituation = (m: PrototypeMessages, situation: string): TemplateResult => {
  return html`<aside class="situation">
    <span class="situation-label">${m.situation}</span>
    <p class="situation-text">${situation}</p>
  </aside>`;
};

const renderPreviewTabs = (
  frames: StageFrames,
  pane: Extract<StagePane, { kind: 'screen' }>,
  intents: PrototypeStageIntents,
): TemplateResult => {
  return html`<div class="dpk-segmented tabs" role="tablist">
    ${pane.tabs.map((preview) => {
      const current = preview.id === pane.preview.id;
      return html`<a
        class="tab"
        role="tab"
        data-current=${String(current)}
        aria-selected=${current ? 'true' : 'false'}
        href=${intents.renditionHref(frames, preview.id)}
        >${preview.label ?? preview.viewport}</a
      >`;
    })}
  </div>`;
};

const renderPaneHead = (
  frames: StageFrames,
  pane: StagePane,
  intents: PrototypeStageIntents,
): TemplateResult | typeof nothing => {
  if (pane.kind === 'material') {
    return pane.preview.label === undefined
      ? nothing
      : html`<span class="pane-label" title=${pane.preview.label}>${pane.preview.label}</span>`;
  }
  return html`<div class="pane-head">
    <span class="pane-label" title=${pane.screen.screen.title}>${pane.screen.screen.title}</span>
    ${pane.tabs.length > 0 ? renderPreviewTabs(frames, pane, intents) : nothing}
  </div>`;
};

const renderDevicePicker = (
  m: PrototypeMessages,
  device: DevicePreset,
  devices: StageDevices,
  select: SelectController,
): TemplateResult => {
  const percent = Math.round(devices.zoom * 100);
  return html`<span class="device-pick" title=${m.deviceHint}>
    ${DEVICE_ICONS[device.deviceClass]()}
    ${select.render({
      options: devicesOf(device.deviceClass).map((candidate) => ({
        value: candidate.id,
        label: deviceLabel(m, candidate),
      })),
      value: device.id,
      onChange: (value) => devices.onPick(value),
      ariaLabel: m.device,
      className: 'device-select',
    })}
    ${percent < 100 ? html`<span class="device-zoom" title=${m.deviceZoom(percent)}>${percent}%</span>` : nothing}
  </span>`;
};

const renderResetDataToggle = (m: PrototypeMessages, onResetData: () => void): TemplateResult => {
  return html`<button class="dpk-btn stage-reset-data" type="button" title=${m.resetDataHint} @click=${onResetData}>
    ${iconResetData()} ${m.resetData}
  </button>`;
};

const renderDemoToggle = (m: PrototypeMessages, onToggle: () => void): TemplateResult => {
  return html`<button class="dpk-btn stage-demo" type="button" title=${m.demoHint} @click=${onToggle}>
    ${iconPlay()} ${m.demo}
  </button>`;
};

const renderMaximizeToggle = (m: PrototypeMessages, maximized: boolean, onToggle: () => void): TemplateResult => {
  return html`<button
    class="dpk-btn stage-maximize"
    type="button"
    aria-pressed=${maximized ? 'true' : 'false'}
    title=${m.maximizeHint}
    @click=${onToggle}
  >
    ${maximized ? html`${iconMinimize()} ${m.restore}` : html`${iconMaximize()} ${m.maximize}`}
  </button>`;
};

export const renderFrame = (
  vm: PrototypeStageView,
  m: PrototypeMessages,
  preview: PrototypePreview,
  hasContent: boolean,
  frameWindow: FrameWindow | null = null,
  /** A sheet's grid: the letters, numbers, formula bar and selection drawn around the author's table. */
  sheet: SheetFrame | null = null,
): TemplateResult => {
  return html`
    <figure
      class="frame"
      data-kind=${preview.kind}
      data-viewport=${preview.viewport}
      data-window=${frameWindow?.kind ?? nothing}
      ?data-empty=${!hasContent}
      style=${frameStyle(preview.kind, preview.viewport, frameWindow)}
    >
      ${
        preview.kind === 'browser'
          ? html`<div class="dpk-browser-frame-bar">
              <span class="dpk-browser-frame-url">${vm.previewUrls.get(preview.id) ?? ''}</span>
            </div>`
          : preview.kind === 'mail'
            ? renderMailHeader(prototypeMailHeader(m, preview))
            : nothing
      }
      <div class="viewport">
        ${
          preview.kind === 'sheet'
            ? renderSheet({ m, preview, frame: sheet, hasContent })
            : html`${preview.kind === 'native' ? renderStatusBar() : nothing}
                <slot name=${`preview:${preview.id}`}></slot>
                ${
                  hasContent
                    ? nothing
                    : html`<div class="frame-placeholder">
                        <span class="dpk-label">light dom preview</span>
                        <code>&lt;div slot="preview" data-preview-id="${preview.id}"&gt;</code>
                      </div>`
                }`
        }
      </div>
    </figure>
  `;
};

const renderMailHeader = (header: MailHeader): TemplateResult => {
  return html`<header class="dpk-received-mail">
    ${header.subject === undefined ? nothing : html`<h3 class="dpk-received-mail-subject">${header.subject}</h3>`}
    <div class="dpk-received-mail-envelope">
      ${
        header.initial === undefined
          ? nothing
          : html`<span class="dpk-avatar" data-size="lg" aria-hidden="true">${header.initial}</span>`
      }
      <dl class="dpk-received-mail-meta">
        ${header.rows.map(
          (row) =>
            html`<div>
              <dt>${row.label}</dt>
              <dd>${row.value}</dd>
            </div>`,
        )}
      </dl>
    </div>
  </header>`;
};

const renderStatusBar = (): TemplateResult => html`<div class="dpk-status-bar"><span>9:41</span></div>`;

/**
 * Every declared preview except the one on screen needs a slot here, else its light DOM element falls into the generic `slot="preview"` bucket and shows as an orphan.
 */
export const renderParkedPreviews = (declaredIds: readonly string[], shownIds: readonly string[]): TemplateResult => {
  const parked = declaredIds.filter((id) => !shownIds.includes(id));
  if (parked.length === 0) return html`${nothing}`;
  return html`<div class="parked" aria-hidden="true">
    ${parked.map((id) => html`<slot name=${`preview:${id}`}></slot>`)}
  </div>`;
};
