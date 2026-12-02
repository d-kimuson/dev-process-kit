import { css } from 'lit';

export const SUPPLEMENT_SLOT = 'supplement';

export const LEGACY_MEMO_SLOT = 'memo';

export const supplementsOf = (host: Element): readonly Element[] =>
  Array.from(host.children).filter((child) => child.getAttribute('slot') === SUPPLEMENT_SLOT);

export const supplementStyles = css`
  ::slotted([slot='supplement']:not([data-dpk-panel-active])) {
    display: none !important;
  }

  ::slotted([slot='supplement']) {
    display: block;
    max-width: 100%;
    font-size: 12.5px;
    line-height: 1.7;
    color: var(--dpk-ink-soft);
  }
`;
