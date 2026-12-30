import { describe, expect, it } from 'vitest';
import {
	addMonths,
	compareMonths,
	daysInMonth,
	formatDay,
	formatMonth,
	monthBounds,
	monthText,
	parseDate,
	parseMonth,
	parseYear,
	todayIn,
	yearsBeside,
	yearProgress
} from './dates.ts';

describe('daysInMonth', () => {
	it('knows every month', () => {
		const days = Array.from({ length: 12 }, (_, i) => daysInMonth({ year: 2027, month: i + 1 }));
		expect(days).toEqual([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
	});

	it('handles leap years, including century years', () => {
		expect(daysInMonth({ year: 2028, month: 2 })).toBe(29);
		expect(daysInMonth({ year: 2100, month: 2 })).toBe(28);
		expect(daysInMonth({ year: 2000, month: 2 })).toBe(29);
	});
});

describe('parseDate', () => {
	it('reads a date', () => {
		expect(parseDate('2027-01-05')).toEqual({ year: 2027, month: 1, day: 5 });
	});

	it.each(['2027-02-29', '2027-13-01', '2027-00-10', '2027-01-00', '2027-1-5', '1/5/2027', ''])(
		'rejects %j',
		(date) => {
			expect(() => parseDate(date)).toThrow(RangeError);
		}
	);
});

it('orders months across years', () => {
	const december = { year: 2027, month: 12 };
	const january = { year: 2028, month: 1 };
	expect(compareMonths(december, january)).toBe(-1);
	expect(compareMonths(january, december)).toBe(1);
	expect(compareMonths(january, january)).toBe(0);
});

describe('todayIn', () => {
	it('uses the configured time zone, not UTC', () => {
		const lateEvening = new Date('2027-02-01T05:30:00Z'); // 11:30 pm on Jan 31 in Chicago
		expect(todayIn('America/Chicago', lateEvening)).toBe('2027-01-31');
		expect(todayIn('UTC', lateEvening)).toBe('2027-02-01');
	});

	it('changes at local midnight, in standard and daylight time', () => {
		expect(todayIn('America/Chicago', new Date('2027-01-01T05:59:59Z'))).toBe('2026-12-31');
		expect(todayIn('America/Chicago', new Date('2027-01-01T06:00:00Z'))).toBe('2027-01-01');
		expect(todayIn('America/Chicago', new Date('2027-07-01T04:59:59Z'))).toBe('2027-06-30');
		expect(todayIn('America/Chicago', new Date('2027-07-01T05:00:00Z'))).toBe('2027-07-01');
	});
});

describe('parseYear', () => {
	it('reads a year from 2000 on, and nothing else', () => {
		expect(parseYear('2027')).toBe(2027);
		expect(['', '1999', '27', '20270', '2027-01', 'year'].map(parseYear)).toEqual(
			Array(6).fill(null)
		);
	});

	it('stops at the ends of the calendar', () => {
		expect(yearsBeside(2027)).toEqual({ previous: 2026, next: 2028 });
		expect(yearsBeside(2000).previous).toBeNull();
		expect(yearsBeside(9999).next).toBeNull();
	});
});

describe('parseMonth', () => {
	it('reads a month', () => {
		expect(parseMonth('2027-01')).toEqual({ year: 2027, month: 1 });
	});

	it.each(['2027-13', '2027-00', '2027-1', '1999-12', '2027-01-05', 'all', ''])(
		'returns null for %j',
		(text) => {
			expect(parseMonth(text)).toBeNull();
		}
	);
});

it('steps between months, across years', () => {
	expect(addMonths({ year: 2027, month: 12 }, 1)).toEqual({ year: 2028, month: 1 });
	expect(addMonths({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
	expect(addMonths({ year: 2027, month: 5 }, 0)).toEqual({ year: 2027, month: 5 });
});

it('gives a month as text and as its first and last dates', () => {
	expect(monthText({ year: 2028, month: 2 })).toBe('2028-02');
	expect(monthBounds({ year: 2028, month: 2 })).toEqual({
		first: '2028-02-01',
		last: '2028-02-29'
	});
});

it('writes out months and days without moving them to another day', () => {
	expect(formatMonth({ year: 2027, month: 1 })).toBe('January 2027');
	expect(formatDay('2027-01-01')).toBe('Fri, Jan 1, 2027');
	expect(formatDay('2027-12-31')).toBe('Fri, Dec 31, 2027');
});

it.each([
	['2026-01-01', 1, 365, '0.3'],
	['2026-12-23', 357, 365, '97.8'],
	['2026-12-31', 365, 365, '100.0'],
	['2028-02-29', 60, 366, '16.4'],
	['2028-12-31', 366, 366, '100.0']
])('%s is day %i of %i, and that share of the year', (date, day, days, percentage) => {
	const progress = yearProgress(date);
	expect(progress).toMatchObject({ day, days });
	expect(progress.percentage.toFixed(1)).toBe(percentage);
});
