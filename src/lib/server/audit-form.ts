import type { AuditFormValues } from '../audit-form.ts';
import { textField } from './form-data.ts';

const texts = (form: FormData, name: string) =>
	form.getAll(name).map((value) => (typeof value === 'string' ? value : ''));

/** Reads a submitted audit as typed. */
export function readAuditForm(form: FormData): { values: AuditFormValues; seen: string } {
	const types = texts(form, 'manualType');
	return {
		values: {
			balances: Object.fromEntries(
				texts(form, 'account').map((id) => [
					id,
					{ amount: textField(form, `balance-${id}`), isReversed: form.has(`reversed-${id}`) }
				])
			),
			pending: texts(form, 'pending'),
			manual: texts(form, 'manualAmount').map((amount, i) => ({ amount, type: types[i] ?? '' })),
			decision: textField(form, 'decision')
		},
		seen: textField(form, 'seen')
	};
}
