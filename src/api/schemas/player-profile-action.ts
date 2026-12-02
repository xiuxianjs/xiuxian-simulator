export interface PlayerProfileActionResult {
  action: 'rename' | 'gender' | 'signature';
  value: string;
  cleared: boolean;
}

export interface PlayerRenamePreview {
  currentName: string;
  newName: string;
  cardName: string;
  cardQuantity: number;
  expiresAt: string;
  validForMinutes: number;
  confirmationRef: string;
}

export interface PlayerRenameReceipt extends PlayerProfileActionResult {
  action: 'rename';
  outcome: 'renamed' | 'cancelled';
}
