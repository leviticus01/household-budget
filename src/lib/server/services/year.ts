import { between, eq } from 'drizzle-orm';
import { monthBounds } from '../../domain/dates.ts';
import type { Transaction } from '../../domain/types.ts';
import { summarizeYear, type YearSummary } from '../../domain/year.ts';
import type { Db } from '../db/connection.ts';
import { budgetOverrides, budgets, transactions } from '../db/schema.ts';
import { listAccounts } from './accounts.ts';
import { listCategoriesFor } from './categories.ts';

/** Budget against actual for a whole year as of `today`, with the categories in this person's order. */
export function getYearSummary(
	db: Db,
	year: number,
	today: string,
	userId: number,
	/** Open expected dates in this year, to count as if they were real. */
	extra: readonly Transaction[] = []
): YearSummary {
	const { first } = monthBounds({ year, month: 1 });
	const { last } = monthBounds({ year, month: 12 });
	return summarizeYear(
		{
			// Archived and external ones too: this year's transactions may use them
			accounts: listAccounts(db),
			categories: listCategoriesFor(db, userId),
			budgets: db.select().from(budgets).where(eq(budgets.year, year)).all(),
			overrides: db.select().from(budgetOverrides).where(eq(budgetOverrides.year, year)).all(),
			// Only this year's, because every month goes through all of them
			transactions: [
				...db
					.select()
					.from(transactions)
					.where(between(transactions.date, first, last))
					.all(),
				...extra
			]
		},
		year,
		today
	);
}
