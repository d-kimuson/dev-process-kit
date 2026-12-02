import { onInputChange } from '../../../lib/dom/events';

export const onNumberChange = (current: number, commit: (value: number) => void): ((event: Event) => void) =>
  onInputChange((text, input) => {
    const value = text.trim() === '' ? Number.NaN : Number(text);
    if (!Number.isFinite(value) || value < 0) {
      input.value = String(current);
      return;
    }
    if (value !== current) commit(value);
  });
