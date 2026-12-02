import * as v from 'valibot';
import { describe, expect, it } from 'vitest';

import type { ActionDescriptor, ViewDefinition } from './types';

import { layerDefinition } from './definition-layer';
import { defineAction } from './schema';
import { tinyBase, tinyDefinition, type TinyState } from './testing/tiny-template';

const LATE = defineAction('LATE', 'item', v.object({}));

/** The app's shape: a vocabulary computed on every lookup, since its pages arrive while it runs. */
const liveVocabulary = (vocabulary: Record<string, ActionDescriptor>): ViewDefinition<TinyState> => ({
  ...tinyDefinition,
  get actions() {
    return vocabulary;
  },
});

describe('layerDefinition', () => {
  it('keeps the base answers the layer leaves out, and answers with the layer where it does', () => {
    const layer = layerDefinition(tinyDefinition, { hasTarget: () => false });
    expect(layer.hasTarget(tinyBase(), { type: 'item', id: 'a' })).toBe(false);
    expect(layer.name).toBe('tiny');
    expect(layer.parseBase({ items: [{ id: 'a', name: 'A' }] })).toEqual(tinyBase([{ id: 'a', name: 'A' }]));
  });

  it('reads a vocabulary computed on every lookup when the lookup happens, not when the layer is made', () => {
    const vocabulary: Record<string, ActionDescriptor> = { SET_NAME: tinyDefinition.actions['SET_NAME']! };
    const layer = layerDefinition(liveVocabulary(vocabulary), {});
    expect(layer.actions['LATE']).toBeUndefined();
    vocabulary['LATE'] = LATE;
    expect(layer.actions['LATE']).toBe(LATE);
  });

  it('keeps the layered vocabulary over the base one', () => {
    const layer = layerDefinition(tinyDefinition, { actions: { LATE } });
    expect(layer.actions).toEqual({ LATE });
  });
});
