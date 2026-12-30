import { formatMonth, monthText } from '../domain/dates.ts';

export const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** Every month of some years, earliest first, for a list grouped by year. */
export function monthOptions(years: Iterable<number>) {
	return [...new Set(years)]
		.sort((a, b) => a - b)
		.map((year) => ({
			year,
			months: MONTHS.map((month) => ({
				value: monthText({ year, month }),
				label: formatMonth({ year, month })
			}))
		}));
}
