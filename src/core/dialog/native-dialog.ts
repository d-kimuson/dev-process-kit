/** jsdom ships `HTMLDialogElement` but none of its methods, so the modal API is used where it exists and the `open` attribute elsewhere. */
const hasModalApi = (dialog: HTMLDialogElement): boolean =>
  // Asked of the element, not of a value captured when this module loaded: an
  // environment may patch the prototype in later, and that still counts.
  typeof dialog.showModal === 'function';

/** `open` reflects the attribute wherever the engine has it; the attribute itself is the answer anywhere it does not. */
export const isDialogOpen = (dialog: HTMLDialogElement): boolean => {
  const shown: unknown = (dialog as { open?: unknown }).open;
  return typeof shown === 'boolean' ? shown : dialog.hasAttribute('open');
};

export const openModal = (dialog: HTMLDialogElement): void => {
  if (hasModalApi(dialog)) {
    dialog.showModal();
    return;
  }
  dialog.setAttribute('open', '');
};

export const closeModal = (dialog: HTMLDialogElement): void => {
  if (typeof dialog.close === 'function') {
    // The engine only fires `close` when it was open, so neither does the fallback.
    dialog.close();
    return;
  }
  if (!isDialogOpen(dialog)) return;
  dialog.removeAttribute('open');
  dialog.dispatchEvent(new Event('close'));
};
