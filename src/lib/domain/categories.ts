import type { CategoryKind } from './types.ts';

export const CATEGORY_KINDS: Record<CategoryKind, string> = {
	expense: 'Expense',
	income: 'Income',
	saving: 'Set aside in an external account',
	transfer: 'Transfer between accounts',
	card_payment: 'Card payment'
};

/** Moving money between your own accounts is neither spending nor income, so it never counts. */
export function canCount(kind: CategoryKind): boolean {
	return kind !== 'transfer' && kind !== 'card_payment';
}
