import { and, between, eq } from 'drizzle-orm';
import { monthBounds, type YearMonth } from '../../domain/dates.ts';
import { summarizeMonth, type MonthSummary } from '../../domain/month.ts';
import type { Transaction } from '../../domain/types.ts';
import type { Db } from '../db/connection.ts';
import { budgetOverrides, budgets, runningTotalStarts, transactions } from '../db/schema.ts';
import { listAccounts } from './accounts.ts';
import { listCategoriesFor } from './categories.ts';
import { listTransactionMonths } from './transactions.ts';

/**
 * Budget against actual for one month, with the categories in this person's order. `today` decides
 * whether the month is in the future.
 */
export function getMonthSummary(
	db: Db,
	period: YearMonth,
	today: string,
	userId: number,
	/** Open expected dates to count as if they were real. */
	extra: readonly Transaction[] = []
): MonthSummary {
	const { year, month } = period;
	const { first, last } = monthBounds(period);
	return summarizeMonth(
		{
			// Archived and external ones too: this month's transactions may use them
			accounts: listAccounts(db),
			categories: listCategoriesFor(db, userId),
			budgets: db.select().from(budgets).where(eq(budgets.year, year)).all(),
			overrides: db
				.select()
				.from(budgetOverrides)
				.where(and(eq(budgetOverrides.year, year), eq(budgetOverrides.month, month)))
				.all(),
			transactions: [
				...db
					.select()
					.from(transactions)
					.where(between(transactions.date, first, last))
					.all(),
				...extra
			]
		},
		period,
		today
	);
}

/** Every year with a budget, transaction or starting balance, earliest first. */
export function listYearsInUse(db: Db): number[] {
	const years = [
		...db.selectDistinct({ year: budgets.year }).from(budgets).all(),
		...db.selectDistinct({ year: runningTotalStarts.year }).from(runningTotalStarts).all()
	].map((row) => row.year);
	const months = listTransactionMonths(db).map((month) => Number(month.slice(0, 4)));
	return [...new Set([...years, ...months])].sort((a, b) => a - b);
}
