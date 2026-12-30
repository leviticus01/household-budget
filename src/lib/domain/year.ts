import { daysInMonth, parseDate } from './dates.ts';
import { divideRounded, formatCents, sum } from './money.ts';
import {
	percentPlan,
	summarizeMonth,
	type BudgetData,
	type IncomeRow,
	type MonthRow
} from './month.ts';
import type { Category } from './types.ts';

export type YearFigures = {
	/** January to December. */
	months: { plannedCents: number; actualCents: number; remainingCents: number }[];
	/** The 12 monthly plans added together. */
	annualBudgetCents: number;
	/** Leaves out transactions dated after today. */
	spentToDateCents: number;
	/** Spent to date as basis points of the annual budget, or null when the budget is $0. */
	percentUsedBp: number | null;
	/** Counts the current month as a full month. Null before the year starts. */
	averagePerElapsedMonthCents: number | null;
	/** Annual budget − spent to date. */
	annualRemainingCents: number;
};

export type YearRow = YearFigures & { category: Category };

export type YearToDate = {
	plannedCents: number;
	actualCents: number;
	status: 'ahead' | 'behind';
	/** For example "Behind: $320 over planned spending". */
	label: string;
};

export type YearSummary = {
	/** Here "spent" means received, and "remaining" is what is still to come: planned − actual. */
	income: YearRow[];
	incomeTotals: YearFigures;
	expenses: YearRow[];
	/** Money set aside in external accounts. Counts as spending. */
	saving: YearRow[];
	/** Expenses and saving together. */
	expenseTotals: YearFigures;
	/** Categories that never count toward totals. */
	uncounted: YearRow[];
	monthly: {
		month: number;
		plannedIncomeCents: number;
		actualIncomeCents: number;
		plannedExpensesCents: number;
		actualExpensesCents: number;
		/** As in `MonthSummary`: show `surplusOf`. */
		surplusCents: number;
		reimbursableCents: number;
	}[];
	/** Null when the year hasn't started. */
	yearToDate: {
		income: YearToDate;
		expenses: YearToDate;
		/** As in `MonthSummary`: show `surplusOf`. */
		surplusCents: number;
		reimbursableCents: number;
	} | null;
};

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

/** Budget against actual for a whole year, as of `today`. */
export function summarizeYear(data: BudgetData, year: number, today: string): YearSummary {
	const now = parseDate(today);
	const elapsedMonths = year < now.year ? 12 : year > now.year ? 0 : now.month;

	const months = MONTHS.map((month) => summarizeMonth(data, { year, month }, today));

	const arrived = { ...data, transactions: data.transactions.filter((t) => t.date <= today) };
	const monthsToDate = MONTHS.slice(0, elapsedMonths).map((month) =>
		summarizeMonth(arrived, { year, month }, today)
	);

	function figures(monthly: YearFigures['months'], spentToDateCents: number): YearFigures {
		const annualBudgetCents = sum(monthly.map((m) => m.plannedCents));
		return {
			months: monthly,
			annualBudgetCents,
			spentToDateCents,
			percentUsedBp:
				annualBudgetCents === 0
					? null
					: divideRounded(spentToDateCents * 10_000, annualBudgetCents),
			averagePerElapsedMonthCents:
				elapsedMonths === 0 ? null : divideRounded(spentToDateCents, elapsedMonths),
			annualRemainingCents: annualBudgetCents - spentToDateCents
		};
	}

	const against = (plannedCents: number, actualCents: number) => ({
		plannedCents,
		actualCents,
		remainingCents: plannedCents - actualCents
	});

	/** One row per category that appears in any month, in the usual order. */
	function grid(section: 'income' | 'expenses' | 'saving' | 'uncounted'): YearRow[] {
		const appearing = new Set(months.flatMap((m) => m[section].map((r) => r.category)));
		return [...appearing]
			.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
			.map((category) => {
				const rowIn = (rows: (MonthRow | IncomeRow)[]) =>
					rows.find((r) => r.category.id === category.id);
				const monthly = months.map((m) => {
					const row = rowIn(m[section]);
					return against(row?.plannedCents ?? 0, row?.actualCents ?? 0);
				});
				const spent = sum(monthsToDate.map((m) => rowIn(m[section])?.actualCents ?? 0));
				return { category, ...figures(monthly, spent) };
			});
	}

	/** How much of a month's plan should have been used by today. */
	function plannedToDate(row: MonthRow | IncomeRow, index: number, incomeToDateCents: number) {
		const isCurrentMonth = year === now.year && index + 1 === now.month;
		if (!isCurrentMonth) return row.plannedCents;
		// Percent budgets already follow the income received so far
		if (row.percentBp !== null) return percentPlan(incomeToDateCents, row.percentBp);
		return divideRounded(row.plannedCents * now.day, daysInMonth(now));
	}

	function yearToDate(section: 'expenses' | 'income'): YearToDate {
		const totals = section === 'income' ? 'incomeTotals' : 'expenseTotals';
		// Rows come from the full months, so an archived category's plan counts here whenever it counts there
		const plannedCents = sum(
			monthsToDate.flatMap((toDate, i) => {
				const { income, expenses, saving } = months[i];
				const rows = section === 'income' ? income : [...expenses, ...saving];
				return rows.map((row) => plannedToDate(row, i, toDate.incomeTotals.actualCents));
			})
		);
		const actualCents = sum(monthsToDate.map((m) => m[totals].actualCents));
		return { plannedCents, actualCents, ...describeStatus(section, actualCents - plannedCents) };
	}

	return {
		income: grid('income'),
		incomeTotals: figures(
			months.map((m) => against(m.incomeTotals.plannedCents, m.incomeTotals.actualCents)),
			sum(monthsToDate.map((m) => m.incomeTotals.actualCents))
		),
		expenses: grid('expenses'),
		saving: grid('saving'),
		expenseTotals: figures(
			months.map((m) => m.expenseTotals),
			sum(monthsToDate.map((m) => m.expenseTotals.actualCents))
		),
		uncounted: grid('uncounted'),
		monthly: months.map((m, i) => ({
			month: i + 1,
			plannedIncomeCents: m.incomeTotals.plannedCents,
			actualIncomeCents: m.incomeTotals.actualCents,
			plannedExpensesCents: m.expenseTotals.plannedCents,
			actualExpensesCents: m.expenseTotals.actualCents,
			surplusCents: m.surplusCents,
			reimbursableCents: m.reimbursableCents
		})),
		yearToDate:
			elapsedMonths === 0
				? null
				: {
						income: yearToDate('income'),
						expenses: yearToDate('expenses'),
						surplusCents: sum(monthsToDate.map((m) => m.surplusCents)),
						reimbursableCents: sum(monthsToDate.map((m) => m.reimbursableCents))
					}
	};
}

/** Says ahead or behind in words, so nobody has to interpret a sign. Exactly on plan is ahead. */
function describeStatus(
	section: 'expenses' | 'income',
	actualMinusPlannedCents: number
): Pick<YearToDate, 'status' | 'label'> {
	const isIncome = section === 'income';
	const isAhead = isIncome ? actualMinusPlannedCents >= 0 : actualMinusPlannedCents <= 0;
	const direction = isIncome === isAhead ? 'over' : 'under';
	const amount = formatCents(Math.abs(actualMinusPlannedCents));
	return {
		status: isAhead ? 'ahead' : 'behind',
		label: `${isAhead ? 'Ahead' : 'Behind'}: ${amount} ${direction} planned ${isIncome ? 'income' : 'spending'}`
	};
}
