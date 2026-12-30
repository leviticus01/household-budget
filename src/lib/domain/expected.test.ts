import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from './dates.ts';
import {
	datesOf,
	findMatch,
	formatIncomeOutlook,
	formatSpendingOutlook,
	nextDate,
	openOccurrences,
	otherDay,
	outlookOf,
	type Expected,
	type Schedule
} from './expected.ts';
import { summarizeMonth } from './month.ts';
import { monthStart, startingBalance } from './running-total.ts';
import { CARD, CHECKING, entry, household, PAY, RENT, CHARITY } from './test-data.ts';

const schedule = (changes: Partial<Schedule> = {}): Schedule => ({
	frequency: 'monthly',
	firstDate: '2027-01-01',
	secondDay: null,
	endDate: null,
	...changes
});

const rent = (changes: Partial<Expected> = {}): Expected => ({
	id: 1,
	description: 'Rent',
	amountCents: 1_000_00,
	categoryId: RENT.id,
	accountId: CHECKING,
	toAccountId: null,
	...schedule(),
	...changes
});

describe('counting days', () => {
	it('crosses months, years, leap days and clock changes', () => {
		expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
		expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
		expect(addDays('2027-03-13', 7)).toBe('2027-03-20');
		expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
		expect(daysBetween('2027-03-01', '2027-02-27')).toBe(-2);
	});
});

describe('datesOf', () => {
	it.each([
		['weekly', ['2027-01-01', '2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29']],
		['biweekly', ['2027-01-01', '2027-01-15', '2027-01-29']]
	] as const)('repeats %s', (frequency, dates) => {
		expect(datesOf(schedule({ frequency }), '2027-01-31')).toEqual(dates);
	});

	it.each([
		['monthly', 12],
		['quarterly', 4],
		['semiannual', 2],
		['annual', 1]
	] as const)('repeats %s', (frequency, count) => {
		expect(datesOf(schedule({ frequency }), '2027-12-31')).toHaveLength(count);
		expect(datesOf(schedule({ frequency }), '2028-01-01').at(-1)).toBe('2028-01-01');
	});

	it('uses the last day of a shorter month, then goes back to the usual day', () => {
		expect(datesOf(schedule({ firstDate: '2027-01-31' }), '2027-04-30')).toEqual([
			'2027-01-31',
			'2027-02-28',
			'2027-03-31',
			'2027-04-30'
		]);
		expect(
			datesOf(schedule({ frequency: 'annual', firstDate: '2028-02-29' }), '2032-12-31')
		).toEqual(['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
	});

	it('repeats twice a month, from the first date on', () => {
		const twice = schedule({
			frequency: 'twice_monthly',
			firstDate: '2027-01-15',
			secondDay: 1
		});
		expect(datesOf(twice, '2027-03-01')).toEqual([
			'2027-01-15',
			'2027-02-01',
			'2027-02-15',
			'2027-03-01'
		]);
	});

	it('gives one date when both days fall on the same one', () => {
		const twice = schedule({
			frequency: 'twice_monthly',
			firstDate: '2027-01-30',
			secondDay: 31
		});
		expect(datesOf(twice, '2027-02-28')).toEqual(['2027-01-30', '2027-01-31', '2027-02-28']);
	});

	it('includes the end date, and nothing after it', () => {
		expect(datesOf(schedule({ endDate: '2027-02-01' }), '2027-12-31')).toEqual([
			'2027-01-01',
			'2027-02-01'
		]);
	});

	it('is empty before the first date', () => {
		expect(datesOf(schedule(), '2026-12-31')).toEqual([]);
	});
});

describe('open dates', () => {
	it('leaves out only the dates dealt with, for that item alone', () => {
		const open = openOccurrences(
			[rent(), rent({ id: 2 })],
			[{ expectedId: 1, date: '2027-01-01' }],
			'2027-02-01'
		);
		expect(open.map((o) => [o.expectedId, o.date])).toEqual([
			[2, '2027-01-01'],
			[1, '2027-02-01'],
			[2, '2027-02-01']
		]);
	});

	it('finds the next one, late or not', () => {
		expect(nextDate(rent(), [], '2027-03-10')).toBe('2027-01-01');
		expect(nextDate(rent(), [{ expectedId: 1, date: '2027-01-01' }], '2027-01-01')).toBe(
			'2027-02-01'
		);
		const yearly = rent({ frequency: 'annual' });
		expect(nextDate(yearly, [{ expectedId: 1, date: '2027-01-01' }], '2027-01-01')).toBe(
			'2028-01-01'
		);
		const ended = rent({ endDate: '2027-01-31' });
		expect(nextDate(ended, [{ expectedId: 1, date: '2027-01-01' }], '2027-01-01')).toBeNull();
	});

	it('names the other day of a pair, whichever comes next', () => {
		const pair = schedule({ frequency: 'twice_monthly', firstDate: '2027-01-15', secondDay: 31 });
		expect(otherDay(pair, '2027-01-15')).toBe(31);
		expect(otherDay(pair, '2027-02-28')).toBe(15);
		expect(otherDay(schedule(), '2027-02-01')).toBeNull();
	});
});

describe('findMatch', () => {
	const open = openOccurrences([rent()], [], '2027-03-31');
	const paid = (changes = {}) => ({
		...entry('2027-02-03', RENT, 1_000_00),
		description: 'RENT',
		...changes
	});

	it('finds the nearest date', () => {
		expect(findMatch(paid(), open)?.date).toBe('2027-02-01');
		expect(findMatch(paid({ date: '2027-01-30' }), open)?.date).toBe('2027-02-01');
	});

	it('accepts a different amount with the same description, or the other way round', () => {
		expect(findMatch(paid({ amountCents: 1_500_00 }), open)).not.toBeNull();
		expect(
			findMatch(paid({ description: 'Landlord', amountCents: 1_100_00 }), open)
		).not.toBeNull();
		expect(findMatch(paid({ description: 'Landlord', amountCents: 1_100_01 }), open)).toBeNull();
	});

	it('needs the same category and account, a near date, and money going the usual way', () => {
		expect(findMatch(paid({ categoryId: CHARITY.id }), open)).toBeNull();
		expect(findMatch(paid({ accountId: CARD }), open)).toBeNull();
		expect(findMatch(paid({ date: '2027-02-08' }), open)).not.toBeNull();
		expect(findMatch(paid({ date: '2027-02-09' }), open)).toBeNull();
		expect(findMatch(paid({ amountCents: -1_000_00 }), open)).toBeNull();
	});

	it('prefers the same description to a nearer date', () => {
		const both = openOccurrences(
			[rent({ description: 'Garage', firstDate: '2027-02-03' }), rent({ id: 2 })],
			[],
			'2027-02-28'
		);
		expect(findMatch(paid(), both)?.expectedId).toBe(2);
	});
});

describe('expected figures', () => {
	const pay = rent({
		id: 2,
		description: 'Pay',
		amountCents: 2_500_00,
		categoryId: PAY.id,
		firstDate: '2027-01-15'
	});
	const charity = rent({
		id: 3,
		description: 'Charity',
		amountCents: 500_00,
		categoryId: CHARITY.id,
		firstDate: '2027-01-20'
	});
	const real = [entry('2027-01-02', PAY, 2_500_00)];
	const january = { year: 2027, month: 1 };

	it('compares a percent budget with the income expected too', () => {
		const data = household({ transactions: real });
		const open = openOccurrences([pay, charity], [], '2027-01-31');
		const before = summarizeMonth(data, january, '2027-01-10');
		const after = summarizeMonth(
			{ ...data, transactions: [...real, ...open] },
			january,
			'2027-01-10'
		);
		const find = (summary: typeof before) =>
			summary.expenses.find((r) => r.category.id === CHARITY.id)!;
		expect(find(before).plannedCents).toBe(250_00);
		const outlook = outlookOf(find(before), find(after))!;
		expect(outlook).toEqual({
			expectedCents: 500_00,
			actualCents: 500_00,
			plannedCents: 500_00
		});
		expect(formatSpendingOutlook(outlook)).toBe('$500 expected, $0 left after');
		expect(formatIncomeOutlook(outlookOf(before.incomeTotals, after.incomeTotals)!)).toBe(
			'$2,500 expected, on plan after'
		);
	});

	it('says when expected spending would go over', () => {
		const outlook = outlookOf(
			{ actualCents: 50_00 },
			{ actualCents: 140_00, plannedCents: 100_00 }
		)!;
		expect(formatSpendingOutlook(outlook)).toBe('$90 expected, $40 over after');
	});

	it('has nothing to say when nothing is expected', () => {
		expect(outlookOf({ actualCents: 5 }, { actualCents: 5, plannedCents: 9 })).toBeUndefined();
	});

	it('carries what earlier months expect, but not from before an entered balance', () => {
		const starts = [{ ...january, balanceCents: 100_00 }];
		const start = (firstDate: string) =>
			startingBalance(
				monthStart(
					{
						...household(),
						transactions: openOccurrences([rent({ firstDate })], [], '2027-03-31'),
						starts
					},
					{ year: 2027, month: 3 }
				),
				true
			)?.cents;
		// Two rents, in January and February
		expect(start('2027-01-01')).toBe(-1_900_00);
		// December's doesn't count
		expect(start('2026-12-01')).toBe(-1_900_00);
	});
});
