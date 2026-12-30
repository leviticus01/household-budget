import { parsePercent } from '../domain/budgets.ts';
import { parseDollars } from '../domain/money.ts';
import type {
	AccountFormValues,
	CategoryFormValues,
	ExpectedFormValues,
	PlanFormValues
} from '../settings-forms.ts';
import { readId, textField } from './form-data.ts';
import type { PlanInput } from './services/budgets.ts';
import type { ExpectedInput } from './services/expected.ts';

export function readAccountForm(form: FormData): AccountFormValues {
	return {
		name: textField(form, 'name'),
		type: textField(form, 'type'),
		provider: textField(form, 'provider'),
		ownerLabel: textField(form, 'ownerLabel')
	};
}

export function readCategoryForm(form: FormData): CategoryFormValues {
	return {
		name: textField(form, 'name'),
		kind: textField(form, 'kind'),
		countsTowardTotals: form.has('counts')
	};
}

/** Reads a budget both as typed, to show it again, and as input for the service. */
export function readPlanForm(
	form: FormData,
	year: number
): { values: PlanFormValues; input: PlanInput; month: number } {
	const values = {
		rule: textField(form, 'rule'),
		size: textField(form, 'size'),
		month: textField(form, 'month')
	};
	return {
		values,
		// Zero is refused as a month
		month: readId(values.month) ?? 0,
		input: {
			categoryId: readId(textField(form, 'id')),
			year,
			rule: values.rule,
			size:
				values.rule === 'percent_of_income' ? parsePercent(values.size) : parseDollars(values.size)
		}
	};
}

/** Reads an expected transaction both as typed, to show it again, and as input for the service. */
export function readExpectedForm(form: FormData): {
	values: ExpectedFormValues;
	input: ExpectedInput;
} {
	const values = {
		amount: textField(form, 'amount'),
		description: textField(form, 'description'),
		categoryId: textField(form, 'categoryId'),
		accountId: textField(form, 'accountId'),
		toAccountId: textField(form, 'toAccountId'),
		frequency: textField(form, 'frequency'),
		nextDate: textField(form, 'nextDate'),
		otherDay: textField(form, 'otherDay'),
		endDate: textField(form, 'endDate')
	};
	return {
		values,
		input: {
			description: values.description,
			amountCents: parseDollars(values.amount),
			categoryId: readId(values.categoryId),
			accountId: readId(values.accountId),
			toAccountId: readId(values.toAccountId),
			frequency: values.frequency,
			nextDate: values.nextDate,
			otherDay: readId(values.otherDay.trim()),
			endDate: values.endDate
		}
	};
}
