import { html, nothing, type TemplateResult } from 'lit';

import type * as Chrome from '../../../components/browser/chrome';
import type { ViewRenderContext } from '../../../core/shell/contracts';
import type { BrowserPage } from '../browser-sim';
import type { BrowserView, NewTabShortcut } from '../browser-view';
import type { PrototypeMessages } from '../messages';
import type { PrototypePreview, PrototypeState } from '../model';

import { renderBrowserBody, renderBrowserBottom, renderBrowserTop } from '../../../components/browser/chrome';
import { renderDemoControls, type DemoControls } from './demo-controls';
import { frameStyle, type FrameWindow } from './frame-size';

export type BrowserCommand = Chrome.BrowserCommand<BrowserPage>;

export type BrowserFrame = {
  readonly view: BrowserView;
  readonly preview?: PrototypePreview;
  readonly hasContent: boolean;
  readonly viewport: PrototypePreview['viewport'];
  readonly window: FrameWindow;
  readonly shortcuts: readonly NewTabShortcut[];
  readonly loading: boolean;
  readonly switcher: boolean;
  readonly demo?: DemoControls;
  readonly send: (command: BrowserCommand) => void;
};

const browserLabels = (m: PrototypeMessages): Chrome.BrowserLabels => ({
  back: m.browserBack,
  forward: m.browserForward,
  reload: m.browserReload,
  address: m.browserAddress,
  tabs: m.browserTabs,
  newTab: m.newTab,
  closeTab: m.closeTab,
  profile: m.browserProfile,
  guest: m.browserGuest,
  shortcuts: m.newTabShortcuts,
  unreachableTitle: m.unreachableTitle,
  unreachableBody: m.unreachableBody,
});

const renderPage = (preview: PrototypePreview, hasContent: boolean): TemplateResult =>
  html`<slot name=${`preview:${preview.id}`}></slot> ${
      hasContent
        ? nothing
        : html`<div class="frame-placeholder">
            <span class="dpk-label">light dom preview</span>
            <code>&lt;div slot="preview" data-preview-id="${preview.id}"&gt;</code>
          </div>`
    }`;

export const renderBrowser = (
  context: ViewRenderContext<PrototypeState>,
  m: PrototypeMessages,
  frame: BrowserFrame,
): TemplateResult => {
  const { preview, viewport } = frame;
  const chrome: Chrome.BrowserChrome<BrowserPage> = {
    view: frame.view,
    // A phone browser has no tab strip: its tabs are behind the count in the bottom bar.
    phone: viewport === 'mobile',
    switcher: frame.switcher,
    shortcuts: frame.shortcuts.map((shortcut) => ({ ...shortcut, href: context.hashFor(shortcut.page) })),
    labels: browserLabels(m),
    ...(frame.demo === undefined ? {} : { extra: renderDemoControls(m, frame.demo) }),
    send: frame.send,
  };
  return html`<figure
    class="frame browser"
    data-kind="browser"
    data-viewport=${viewport}
    ?data-loading=${frame.loading}
    ?data-empty=${preview !== undefined && !frame.hasContent}
    data-window=${frame.window.kind}
    style=${frameStyle('browser', viewport, frame.window)}
  >
    ${renderBrowserTop(chrome)}
    <div class="viewport browser-page">
      ${renderBrowserBody(chrome, preview === undefined ? undefined : renderPage(preview, frame.hasContent))}
    </div>
    ${renderBrowserBottom(chrome)}
  </figure>`;
};
