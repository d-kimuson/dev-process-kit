import * as v from 'valibot';

import { EXTEND_RIGHT_CLICK_RUN_EVENT } from '../../core/events';

export const DEFAULT_RUN_EVENT = EXTEND_RIGHT_CLICK_RUN_EVENT;

export type ExtendRightClickItem = {
  readonly kind: 'item';
  readonly id: string;
  readonly label: string;
  readonly danger?: boolean | undefined;
  readonly event?: string | undefined;
  readonly detail?: Record<string, unknown> | undefined;
  readonly copy?: string | undefined;
};

export type ExtendRightClickSubmenu = {
  readonly kind: 'submenu';
  readonly id: string;
  readonly label: string;
  readonly entries: readonly ExtendRightClickEntry[];
};

export type ExtendRightClickEntry = ExtendRightClickItem | ExtendRightClickSubmenu;

export type ExtendRightClickGroup = {
  readonly id: string;
  readonly heading?: string | undefined;
  readonly entries: readonly ExtendRightClickEntry[];
};

export type ExtendRightClickTarget = {
  readonly selector: string;
  readonly label?: string | undefined;
  readonly groups: readonly ExtendRightClickGroup[];
};

export type ExtendRightClickConfig = { readonly targets: readonly ExtendRightClickTarget[] };

const idSchema = v.pipe(v.string(), v.minLength(1));
const textSchema = v.pipe(v.string(), v.minLength(1));

const itemSchema = v.strictObject({
  kind: v.literal('item'),
  id: idSchema,
  label: textSchema,
  danger: v.optional(v.boolean()),
  event: v.optional(textSchema),
  detail: v.optional(v.record(v.string(), v.unknown())),
  copy: v.optional(textSchema),
});

const submenuSchema = v.strictObject({
  kind: v.literal('submenu'),
  id: idSchema,
  label: textSchema,
  // Deferred so the two schemas may refer to each other; a submenu nests arbitrarily deep.
  entries: v.array(v.lazy(() => entrySchema)),
});

const entrySchema: v.GenericSchema<unknown, ExtendRightClickEntry> = v.lazy(() =>
  v.variant('kind', [itemSchema, submenuSchema]),
);

const groupSchema = v.strictObject({
  id: idSchema,
  heading: v.optional(textSchema),
  entries: v.array(entrySchema),
});

const targetSchema = v.strictObject({
  selector: v.pipe(v.string(), v.trim(), v.minLength(1)),
  label: v.optional(textSchema),
  groups: v.array(groupSchema),
});

const configSchema = v.strictObject({ targets: v.array(targetSchema) });

const collectIds = (entries: readonly ExtendRightClickEntry[], ids: Set<string>): void => {
  for (const entry of entries) {
    if (ids.has(entry.id)) throw new Error(`duplicate id: ${entry.id}`);
    ids.add(entry.id);
    if (entry.kind === 'submenu') collectIds(entry.entries, ids);
  }
};

export const parseExtendRightClickData = (input: unknown): ExtendRightClickConfig => {
  const config = v.parse(configSchema, input);
  const ids = new Set<string>();
  for (const target of config.targets) {
    for (const group of target.groups) {
      if (ids.has(group.id)) throw new Error(`duplicate id: ${group.id}`);
      ids.add(group.id);
      collectIds(group.entries, ids);
    }
  }
  return config;
};
