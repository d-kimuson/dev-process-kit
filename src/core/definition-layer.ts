import type { ViewDefinition } from './types';

/**
 * A definition layered over another: the base, with the layer's own answers on
 * top. `actions` is read through unless the layer names its own, because a
 * definition may compute its vocabulary on every lookup — the app's does, its
 * pages arriving while it runs — and a spread would freeze the pages that
 * existed then, so an action of a page that arrived later would derive as a
 * type the template does not know.
 */
export const layerDefinition = <S>(
  definition: ViewDefinition<S>,
  layer: Partial<ViewDefinition<S>>,
): ViewDefinition<S> => {
  const { actions, ...answers } = layer;
  return {
    ...definition,
    ...answers,
    get actions() {
      return actions ?? definition.actions;
    },
  };
};
