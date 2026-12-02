import { clamp } from 'es-toolkit/math';
import * as v from 'valibot';

export type ComboboxOption = {
  readonly value: string;
  readonly label: string;
  readonly description: string | null;
  readonly group: string | null;
  readonly avatar: string | null;
};

export type ComboboxGroup = { readonly group: string | null; readonly options: readonly ComboboxOption[] };

const optionSchema = v.strictObject({
  value: v.pipe(v.string(), v.minLength(1)),
  label: v.pipe(v.string(), v.minLength(1)),
  description: v.optional(v.string()),
  group: v.optional(v.string()),
  avatar: v.optional(v.string()),
});

const dataSchema = v.strictObject({
  options: v.array(optionSchema),
  value: v.optional(v.union([v.string(), v.array(v.string())])),
});

export const normalizeValue = (input: unknown): readonly string[] => {
  if (typeof input === 'string') return input === '' ? [] : [input];
  if (Array.isArray(input)) return input.filter((item): item is string => typeof item === 'string' && item !== '');
  return [];
};

export const parseComboboxData = (
  input: unknown,
): { readonly options: readonly ComboboxOption[]; readonly value: readonly string[] | null } => {
  const parsed = v.parse(dataSchema, input);
  const seen = new Set<string>();
  const options = parsed.options.map((option): ComboboxOption => {
    if (seen.has(option.value)) throw new Error(`duplicate option value: ${option.value}`);
    seen.add(option.value);
    return {
      value: option.value,
      label: option.label,
      description: option.description ?? null,
      group: option.group ?? null,
      avatar: option.avatar ?? null,
    };
  });
  return { options, value: parsed.value === undefined ? null : normalizeValue(parsed.value) };
};

export const filterOptions = (options: readonly ComboboxOption[], query: string): readonly ComboboxOption[] => {
  const needle = query.trim().toLowerCase();
  if (needle === '') return options;
  return options.filter(
    (option) =>
      option.label.toLowerCase().includes(needle) || (option.description?.toLowerCase().includes(needle) ?? false),
  );
};

export const groupOptions = (options: readonly ComboboxOption[]): readonly ComboboxGroup[] => {
  const order: (string | null)[] = [];
  const buckets = new Map<string | null, ComboboxOption[]>();
  for (const option of options) {
    let bucket = buckets.get(option.group);
    if (bucket === undefined) {
      bucket = [];
      buckets.set(option.group, bucket);
      order.push(option.group);
    }
    bucket.push(option);
  }
  return order.map((group) => ({ group, options: buckets.get(group) ?? [] }));
};

export const clampActiveIndex = (index: number, count: number): number => {
  if (count === 0) return -1;
  return clamp(index, 0, count - 1);
};

export const moveActiveIndex = (index: number, delta: number, count: number): number => {
  if (count === 0) return -1;
  if (index < 0) return delta > 0 ? 0 : count - 1;
  return (index + delta + count) % count;
};

export const toggleSelection = (current: readonly string[], value: string, multiple: boolean): readonly string[] => {
  if (!multiple) return [value];
  return current.includes(value) ? current.filter((picked) => picked !== value) : [...current, value];
};

export const removeValue = (current: readonly string[], value: string): readonly string[] =>
  current.filter((picked) => picked !== value);

export const isSelected = (value: readonly string[], target: string): boolean => value.includes(target);

export const sameValues = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

export const selectedOptions = (
  options: readonly ComboboxOption[],
  value: readonly string[],
): readonly ComboboxOption[] =>
  value.flatMap((picked) => {
    const option = options.find((candidate) => candidate.value === picked);
    return option ? [option] : [];
  });

export const selectedLabel = (options: readonly ComboboxOption[], value: readonly string[]): string | null => {
  const first = value[0];
  if (first === undefined) return null;
  return options.find((option) => option.value === first)?.label ?? null;
};

export const initialsFor = (label: string): string => {
  const words = label.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase();
};

const AVATAR_TONES = ['blue', 'green', 'amber', 'violet', 'accent', 'danger'] as const;

export type AvatarTone = (typeof AVATAR_TONES)[number];

export const avatarTone = (seed: string): AvatarTone => {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 31 + seed.charCodeAt(index)) | 0;
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length] ?? 'blue';
};
