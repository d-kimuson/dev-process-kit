export type SelectionBarOption = {
  readonly value: string;
  readonly label: string;
  /**
   * Set for an on/off choice: whether the selection has it (`'mixed'`: some of
   * it does). Such a menu stays open, so several can be switched in a row.
   */
  readonly checked?: boolean | 'mixed';
  readonly disabled?: boolean;
  readonly hint?: string;
};

export type SelectionBarAction = {
  readonly name: string;
  readonly label: string;
  readonly tone?: 'accent';
  readonly disabled?: boolean;
  readonly options?: readonly SelectionBarOption[];
  readonly entry?: { readonly placeholder: string };
};

export type SelectionBarActionDetail = {
  readonly action: string;
  readonly value: string | null;
  readonly entered: boolean;
  readonly rect: DOMRect;
};
