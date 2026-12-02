export type WbMode = { readonly kind: 'idle' } | { readonly kind: 'editing'; readonly itemId: string };

export const WB_IDLE: WbMode = { kind: 'idle' };

export const isEditing = (mode: WbMode, itemId: string): boolean => mode.kind === 'editing' && mode.itemId === itemId;
