import { parseMonth } from '../domain/dates.ts';
import { parseDollars } from '../domain/money.ts';
import type { StartFormValues } from '../start-form.ts';
import { textField } from './form-data.ts';
import type { StartInput } from './services/running-total.ts';

/** Reads the submitted form both as typed, to show it again, and as input for the service. */
export function readStartForm(form: FormData): { values: StartFormValues; input: StartInput } {
	const values = { amount: textField(form, 'amount'), isBelowZero: form.has('isBelowZero') };
	return {
		values,
		input: {
			month: parseMonth(textField(form, 'month')),
			sizeCents: parseDollars(values.amount),
			isBelowZero: values.isBelowZero
		}
	};
}
