import { toDollarsInput } from './domain/money.ts';

/** The running total's starting balance form, as typed. */
export interface StartFormValues {
	amount: string;
	isBelowZero: boolean;
}

/** An entered balance as it should appear in the form, or an empty form when there is none. */
export function savedStartValues(balanceCents: number | null): StartFormValues {
	if (balanceCents === null) return { amount: '', isBelowZero: false };
	return { amount: toDollarsInput(balanceCents), isBelowZero: balanceCents < 0 };
}
