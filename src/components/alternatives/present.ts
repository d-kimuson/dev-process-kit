import type { AlternativesMessages } from './messages';
import type { AlternativeOption, AlternativeStatus, AlternativesData } from './model';

export type AlternativeView = {
  readonly id: string;
  readonly status: AlternativeStatus;
  readonly key: string | null;
  readonly title: string;
  readonly statusLabel: string;
  readonly summary: string | null;
  readonly reason: { readonly label: string; readonly text: string } | null;
  readonly tradeoffs: { readonly label: string; readonly items: readonly string[] } | null;
};

export const presentStatus = (m: AlternativesMessages, status: AlternativeStatus): string => {
  switch (status) {
    case 'adopted':
      return m.adopted;
    case 'rejected':
      return m.rejected;
    case 'considered':
      return m.considered;
  }
};

export const presentAlternative = (m: AlternativesMessages, option: AlternativeOption): AlternativeView => ({
  id: option.id,
  status: option.status,
  key: option.label === option.id ? null : option.id,
  title: option.label,
  statusLabel: presentStatus(m, option.status),
  summary: option.summary,
  reason: option.reason === null ? null : { label: m.reason, text: option.reason },
  tradeoffs: option.tradeoffs.length === 0 ? null : { label: m.tradeoffs, items: option.tradeoffs },
});

export const presentAlternatives = (m: AlternativesMessages, data: AlternativesData): readonly AlternativeView[] =>
  data.options.map((option) => presentAlternative(m, option));
