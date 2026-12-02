import type { TemplateResult } from 'lit';

import type { ColumnIcon } from '../present';

import { iconDiamond, iconKey, iconLink } from '../../../core/render/icons';

const ICONS: Record<ColumnIcon, () => TemplateResult> = {
  primary: iconKey,
  foreign: iconLink,
  'not-null': iconDiamond,
  nullable: iconDiamond,
};

export const columnIconGlyph = (icon: ColumnIcon): TemplateResult => ICONS[icon]();
