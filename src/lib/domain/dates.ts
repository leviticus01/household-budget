export type YearMonth = { year: number; month: number };
export type CalendarDate = YearMonth & { day: number };

export function daysInMonth({ year, month }: YearMonth): number {
	if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
	return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** Reads a YYYY-MM-DD string, rejecting anything that isn't a real date. */
export function parseDate(date: string): CalendarDate {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
	if (match) {
		const [year, month, day] = match.slice(1).map(Number);
		if (month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth({ year, month })) {
			return { year, month, day };
		}
	}
	throw new RangeError(`Not a valid date: ${date}`);
}

/** How far through its year a date is, counting that day as passed: December 31 is 100%. */
export function yearProgress(date: string): { day: number; days: number; percentage: number } {
	const { year, month, day } = parseDate(date);
	const daysBefore = (last: number) =>
		Array.from({ length: last }, (_, i) => daysInMonth({ year, month: i + 1 })).reduce(
			(total, days) => total + days,
			0
		);
	const passed = daysBefore(month - 1) + day;
	const days = daysBefore(12);
	return { day: passed, days, percentage: (passed / days) * 100 };
}

/** Negative when `a` is the earlier month, zero when they are the same, positive when it is later. */
export function compareMonths(a: YearMonth, b: YearMonth): number {
	return (a.year - b.year) * 12 + (a.month - b.month);
}

/** Today's date as YYYY-MM-DD in the household's time zone, whatever zone the server runs in. */
export function todayIn(timeZone: string, now = new Date()): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(now);
	const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
	return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Reads a YYYY-MM string, or returns null if it isn't a real month from 2000 on. */
export function parseMonth(text: string): YearMonth | null {
	const match = /^([2-9]\d{3})-(0[1-9]|1[0-2])$/.exec(text);
	return match ? { year: Number(match[1]), month: Number(match[2]) } : null;
}

/** Reads a year such as 2027, or returns null if it isn't a real one from 2000 on. */
export function parseYear(text: string): number | null {
	return parseMonth(`${text}-01`)?.year ?? null;
}

/** The years either side of one, or null past the ends of the calendar. */
export function yearsBeside(year: number): { previous: number | null; next: number | null } {
	return { previous: parseYear(String(year - 1)), next: parseYear(String(year + 1)) };
}

/** A month as YYYY-MM, the way it appears in addresses. */
export function monthText({ year, month }: YearMonth): string {
	return `${year}-${String(month).padStart(2, '0')}`;
}

/** The month that is `count` months later, or earlier when it is negative. */
export function addMonths({ year, month }: YearMonth, count: number): YearMonth {
	const index = year * 12 + (month - 1) + count;
	return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** A date as YYYY-MM-DD. */
export function dateText({ year, month, day }: CalendarDate): string {
	return `${monthText({ year, month })}-${String(day).padStart(2, '0')}`;
}

// Counting in UTC from start to finish, where every day has 24 hours
const DAY_MS = 86_400_000;
const dayNumber = (date: string) => {
	const { year, month, day } = parseDate(date);
	return Date.UTC(year, month - 1, day) / DAY_MS;
};

/** The date that is `count` days later, or earlier when it is negative. */
export function addDays(date: string, count: number): string {
	return new Date((dayNumber(date) + count) * DAY_MS).toISOString().slice(0, 10);
}

/** How many days `to` is after `from`. Negative when it is before. */
export function daysBetween(from: string, to: string): number {
	return dayNumber(to) - dayNumber(from);
}

/** The first and last dates of a month, as YYYY-MM-DD. */
export function monthBounds(period: YearMonth): { first: string; last: string } {
	const prefix = monthText(period);
	return { first: `${prefix}-01`, last: `${prefix}-${daysInMonth(period)}` };
}

/** The YYYY-MM part of a YYYY-MM-DD date. */
export function monthOf(date: string): string {
	return date.slice(0, 7);
}

// These build the date in UTC and print it in UTC, so no time zone can move it to another day

const monthFormat = new Intl.DateTimeFormat('en-US', {
	timeZone: 'UTC',
	year: 'numeric',
	month: 'long'
});
const dayFormat = new Intl.DateTimeFormat('en-US', {
	timeZone: 'UTC',
	weekday: 'short',
	year: 'numeric',
	month: 'short',
	day: 'numeric'
});

const shortDayFormat = new Intl.DateTimeFormat('en-US', {
	timeZone: 'UTC',
	year: 'numeric',
	month: 'short',
	day: 'numeric'
});

/** "January 2027" */
export function formatMonth({ year, month }: YearMonth): string {
	return monthFormat.format(Date.UTC(year, month - 1));
}

/** "Tue, Jan 5, 2027" */
export function formatDay(date: string): string {
	const { year, month, day } = parseDate(date);
	return dayFormat.format(Date.UTC(year, month - 1, day));
}

/** "Jan 5, 2027", for tables */
export function formatShortDay(date: string): string {
	const { year, month, day } = parseDate(date);
	return shortDayFormat.format(Date.UTC(year, month - 1, day));
}
