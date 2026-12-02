import type { DiagramMessages } from './messages';

export const presentStats = (
  nodes: number,
  edges: number,
  labels: { readonly node: string; readonly edge: string },
): string => `${nodes} ${labels.node} · ${edges} ${labels.edge}`;

export const changeSummary = (m: DiagramMessages, before: string, after: string): string => m.change(before, after);
