import { render } from 'lit';

import { PANEL_HOST, type DetailReport, type PanelDetail, type PanelHost } from '../../../core/panel/dom/host';
import { DpkInternalBaseDetailFields } from './detail-fields';

export type PanelReport = { readonly detail: PanelDetail | null; readonly report: DetailReport };

export const connectInPanelOwner = (board: HTMLElement): PanelReport[] => {
  const reports: PanelReport[] = [];
  const host: PanelHost = {
    provideDetail: () => () => undefined,
    showDetail: (_source, detail, report) => reports.push({ detail, report }),
    addSection: () => ({ name: '', update: () => undefined, withdraw: () => undefined }),
    invalidate: () => undefined,
    open: () => undefined,
    provideReview: () => () => undefined,
    close: () => undefined,
    isOpen: false,
    room: 0,
    section: 'detail',
    tabs: [],
    subscribe: () => () => undefined,
  };
  const owner = document.createElement('div');
  Object.defineProperty(owner, PANEL_HOST, { value: host });
  owner.append(board);
  document.body.append(owner);
  return reports;
};

type Board = HTMLElement & { readonly updateComplete: Promise<boolean> };

export const mountInPanelOwner = async <T extends Board>(
  tag: string,
  type: abstract new () => T,
  data: unknown,
  lang = 'en',
): Promise<{ readonly board: T; readonly reports: PanelReport[] }> => {
  const board = document.createElement(tag);
  if (!(board instanceof type)) throw new Error(`${tag} did not upgrade`);
  board.setAttribute('lang', lang);
  board.innerHTML = `<script type="application/json">${JSON.stringify(data)}</script>`;
  const reports = connectInPanelOwner(board);
  for (let index = 0; index < 3; index++) await board.updateComplete;
  return { board, reports };
};

export const clickIn = async (board: Board, selector: string): Promise<void> => {
  const target = board.shadowRoot?.querySelector(selector);
  if (target === null || target === undefined) throw new Error(`nothing at ${selector}`);
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
  await board.updateComplete;
};

export const selectedDetail = (reports: readonly PanelReport[]): PanelDetail | null => {
  const report = reports.filter((candidate) => candidate.report !== 'refresh').at(-1);
  if (report === undefined) throw new Error('no selection reported');
  return report.detail;
};

export type ShownDetail = {
  readonly kind: string;
  readonly title: string;
  readonly name: string;
  readonly rows: readonly (readonly [string, string])[];
};

export const shownDetail = async (detail: PanelDetail | null): Promise<ShownDetail> => {
  if (detail === null) throw new Error('no detail');
  const root = document.createElement('div');
  document.body.append(root);
  render(detail.render(), root);
  const view = root.firstElementChild;
  if (!(view instanceof DpkInternalBaseDetailFields) || view.shadowRoot === null) throw new Error('no detail fields');
  await view.updateComplete;
  const text = (node: Element | null): string => node?.textContent?.trim() ?? '';
  return {
    kind: detail.kind,
    title: detail.title,
    name: text(view.shadowRoot.querySelector('h3')),
    rows: [...view.shadowRoot.querySelectorAll('.detail-field')].map(
      (row) => [text(row.querySelector('dt')), text(row.querySelector('dd'))] as const,
    ),
  };
};
