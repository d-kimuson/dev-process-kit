/**
 * At most one card is being edited; one value (rather than a nullable field)
 * makes the exclusivity a fact of the type.
 */
export type ExampleMappingUiMode = { readonly kind: 'idle' } | { readonly kind: 'editing'; readonly cardId: string };

export const IDLE_MODE: ExampleMappingUiMode = { kind: 'idle' };

export type MappingCardIntent =
  | { readonly kind: 'select' }
  | { readonly kind: 'rename'; readonly name: string }
  | { readonly kind: 'delete' };

export type MappingCardMode = 'view' | 'editing';

export const modeConcerns = (mode: ExampleMappingUiMode, cardId: string): boolean => {
  return mode.kind !== 'idle' && mode.cardId === cardId;
};

export const cardModeOf = (mode: ExampleMappingUiMode, cardId: string): MappingCardMode => {
  return modeConcerns(mode, cardId) && mode.kind === 'editing' ? 'editing' : 'view';
};

export const reduceCardIntent = (
  mode: ExampleMappingUiMode,
  cardId: string,
  intent: MappingCardIntent,
): ExampleMappingUiMode => {
  switch (intent.kind) {
    case 'rename':
    case 'delete':
      return modeConcerns(mode, cardId) ? IDLE_MODE : mode;
    case 'select':
      return mode;
  }
};
