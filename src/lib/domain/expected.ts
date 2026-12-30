import {
	addDays,
	addMonths,
	compareMonths,
	dateText,
	daysBetween,
	daysInMonth,
	parseDate
} from './dates.ts';
import { formatCents } from './money.ts';
import { formatDifference, formatRemaining } from './month.ts';
import type { Transaction } from './types.ts';

// Transactions that repeat, such as rent. Their dates are worked out from a schedule. A date is open
// until it has been entered as a transaction or discarded.

export const FREQUENCIES = {
	weekly: 'Every week',
	biweekly: 'Every 2 weeks',
	twice_monthly: 'Twice a month',
	monthly: 'Every month',
	quarterly: 'Every 3 months',
	semiannual: 'Every 6 months',
	annual: 'Every year'
} as const;

export type Frequency = keyof typeof FREQUENCIES;

const DAYS_APART = { weekly: 7, biweekly: 14 } as const;
const MONTHS_APART = {
	twice_monthly: 1,
	monthly: 1,
	quarterly: 3,
	semiannual: 6,
	annual: 12
} as const;

export type Schedule = {
	frequency: Frequency;
	/** The first date, whose day the later ones keep. */
	firstDate: string;
	/** The other day of the month, only when it repeats twice a month. */
	secondDay: number | null;
	/** The last day it can fall on, or null when it goes on. */
	endDate: string | null;
};

export type Expected = Schedule &
	Omit<Transaction, 'date'> & {
		id: number;
		description: string;
	};

/** A date that has been entered or discarded. */
export type Outcome = { expectedId: number; date: string };

/** One date of an expected transaction. It fits wherever a real transaction does. */
export type Occurrence = Transaction & { expectedId: number; description: string };

/** Every date up to and including `last`, earliest first. A missing day falls on the month's last. */
export function datesOf(schedule: Schedule, last: string): string[] {
	const { frequency, firstDate, secondDay, endDate } = schedule;
	const until = endDate !== null && endDate < last ? endDate : last;
	const dates: string[] = [];

	if (frequency === 'weekly' || frequency === 'biweekly') {
		for (let date = firstDate; date <= until; date = addDays(date, DAYS_APART[frequency])) {
			dates.push(date);
		}
		return dates;
	}

	const first = parseDate(firstDate);
	const days = [first.day];
	if (frequency === 'twice_monthly' && secondDay !== null) days.push(secondDay);
	days.sort((a, b) => a - b);
	const end = parseDate(until);
	for (
		let month = { year: first.year, month: first.month };
		compareMonths(month, end) <= 0;
		month = addMonths(month, MONTHS_APART[frequency])
	) {
		for (const wanted of days) {
			const date = dateText({ ...month, day: Math.min(wanted, daysInMonth(month)) });
			// The 30th and 31st are the same day in a shorter month
			if (date >= firstDate && date <= until && date !== dates.at(-1)) dates.push(date);
		}
	}
	return dates;
}

const keyOf = ({ expectedId, date }: Outcome) => `${expectedId} ${date}`;

/** Every open date up to and including `last`, earliest first. */
export function openOccurrences(
	items: readonly Expected[],
	outcomes: readonly Outcome[],
	last: string
): Occurrence[] {
	const closed = new Set(outcomes.map(keyOf));
	return items
		.flatMap((item) =>
			datesOf(item, last).map((date) => ({
				expectedId: item.id,
				description: item.description,
				date,
				amountCents: item.amountCents,
				categoryId: item.categoryId,
				accountId: item.accountId,
				toAccountId: item.toAccountId
			}))
		)
		.filter((occurrence) => !closed.has(keyOf(occurrence)))
		.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.expectedId - b.expectedId));
}

/** The first open date, whether or not it has passed, or null when none are left. */
export function nextDate(
	item: Expected,
	outcomes: readonly Outcome[],
	today: string
): string | null {
	const own = outcomes.filter(({ expectedId }) => expectedId === item.id);
	// Something is open within one repeat of the last date dealt with, and none repeats less than yearly
	const latest = [today, item.firstDate, ...own.map(({ date }) => date)].sort().at(-1)!;
	const { year } = parseDate(latest);
	return openOccurrences([item], own, `${year + 1}-12-31`)[0]?.date ?? null;
}

/**
 * The day that isn't the one `date` falls on, when it repeats twice a month. Null otherwise.
 * Together with the date it describes the schedule from then on.
 */
export function otherDay({ firstDate, secondDay }: Schedule, date: string): number | null {
	if (secondDay === null) return null;
	const { day, ...month } = parseDate(date);
	const firstDay = parseDate(firstDate).day;
	return Math.min(firstDay, daysInMonth(month)) === day ? secondDay : firstDay;
}

export const MATCH_DAYS = 7;

/**
 * The open date that a transaction seems to be, or null. The category and accounts must be the
 * same, the dates at most a week apart, and either the description the same or the amount within 10%.
 */
export function findMatch(
	transaction: Transaction & { description: string },
	occurrences: readonly Occurrence[]
): Occurrence | null {
	const distance = ({ date }: Occurrence) => Math.abs(daysBetween(date, transaction.date));
	const isSameText = ({ description }: Occurrence) =>
		description.toLowerCase() === transaction.description.toLowerCase();
	const isClose = ({ amountCents }: Occurrence) =>
		Math.abs(transaction.amountCents - amountCents) * 10 <= amountCents;
	const matches = occurrences
		.filter(
			(o) =>
				o.categoryId === transaction.categoryId &&
				o.accountId === transaction.accountId &&
				o.toAccountId === transaction.toAccountId &&
				// Money back is never the bill itself
				transaction.amountCents > 0 &&
				distance(o) <= MATCH_DAYS &&
				(isSameText(o) || isClose(o))
		)
		.sort((a, b) => Number(isSameText(b)) - Number(isSameText(a)) || distance(a) - distance(b));
	return matches[0] ?? null;
}

/** What is still to come beside a real figure, and where that would leave it. */
export type Outlook = {
	expectedCents: number;
	/** With the expected part included. */
	actualCents: number;
	/** The budget then, which can differ because some follow income. */
	plannedCents: number;
};

/** Compares a real figure with the same one worked out again with the open dates included. */
export function outlookOf(
	real: { actualCents: number },
	withExpected: { actualCents: number; plannedCents: number } | undefined
): Outlook | undefined {
	if (!withExpected || withExpected.actualCents === real.actualCents) return undefined;
	const { actualCents, plannedCents } = withExpected;
	return { expectedCents: actualCents - real.actualCents, actualCents, plannedCents };
}

/** "$180 expected, $1,020 left after" */
export function formatSpendingOutlook({
	expectedCents,
	actualCents,
	plannedCents
}: Outlook): string {
	return `${formatCents(expectedCents)} expected, ${formatRemaining(plannedCents - actualCents)} after`;
}

/** "$2,500 expected, $50 below plan after" */
export function formatIncomeOutlook({ expectedCents, actualCents, plannedCents }: Outlook): string {
	const difference = formatDifference(actualCents - plannedCents);
	return `${formatCents(expectedCents)} expected, ${difference.replace('On', 'on')} after`;
}
