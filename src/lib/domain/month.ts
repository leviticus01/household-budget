import { compareMonths, parseDate, type YearMonth } from './dates.ts';
import { divideRounded, formatCents, percentOf, sum } from './money.ts';
import type { ExpenseFigure } from './preferences.ts';
import { categoryAmount, isReimbursable } from './transactions.ts';
import type { Account, Budget, BudgetOverride, Category, Transaction } from './types.ts';

export type BudgetData = {
	/** Every account, archived ones included. */
	accounts: readonly Account[];
	categories: readonly Category[];
	budgets: readonly Budget[];
	overrides: readonly BudgetOverride[];
	/** May cover more than the period being calculated; other dates are ignored. */
	transactions: readonly Transaction[];
};

export type MonthRow = {
	category: Category;
	plannedCents: number;
	actualCents: number;
	/** Planned − actual. */
	remainingCents: number;
	/** The percentage of income behind the plan, or null when the plan is a set amount. */
	percentBp: number | null;
};

export type IncomeRow = Omit<MonthRow, 'remainingCents'> & {
	/** Actual − planned, so a positive difference is more income than planned. */
	differenceCents: number;
};

export type CategoryList = 'expenses' | 'income' | 'saving' | 'uncounted';

/** Which list of the month a category belongs to. It can only be reordered within that list. */
export function sectionOf(category: Pick<Category, 'kind' | 'countsTowardTotals'>): CategoryList {
	const { kind, countsTowardTotals } = category;
	if (!countsTowardTotals) return 'uncounted';
	if (kind === 'income' || kind === 'saving') return kind;
	return 'expenses';
}

export type SpendingTotals = {
	plannedCents: number;
	actualCents: number;
	remainingCents: number;
};

export type MonthSummary = {
	expenses: MonthRow[];
	income: IncomeRow[];
	/** Money set aside in external accounts, such as Savings. Counts as spending. */
	saving: MonthRow[];
	/** Categories that never count toward totals, such as Reimbursable and Transfers. */
	uncounted: MonthRow[];
	/** The `expenses` rows alone, and the `saving` rows alone. */
	expenseSubtotals: SpendingTotals;
	savingSubtotals: SpendingTotals;
	/** Expenses and saving together. */
	expenseTotals: SpendingTotals;
	incomeTotals: { plannedCents: number; actualCents: number; differenceCents: number };
	/** Actual counted income − actual counted expenses. Show `surplusOf`, which can add Reimbursable. */
	surplusCents: number;
	/** Money paid back − money paid out in Reimbursable. Negative while more has gone out. */
	reimbursableCents: number;
};

export type SurplusFigures = Pick<MonthSummary, 'surplusCents' | 'reimbursableCents'>;

/** The surplus of all the transactions given, whatever their months, without any budgets. */
export function surplusFigures(
	data: Pick<BudgetData, 'accounts' | 'categories' | 'transactions'>
): SurplusFigures {
	const categories = new Map(data.categories.map((c) => [c.id, c]));
	const accountTypes = new Map(data.accounts.map((a) => [a.id, a.type]));
	let surplusCents = 0;
	let reimbursableCents = 0;
	for (const transaction of data.transactions) {
		const category = categories.get(transaction.categoryId);
		if (!category) throw new Error(`Unknown category ${transaction.categoryId}`);
		const amountCents = categoryAmount(transaction, category.kind, accountTypes);
		const section = sectionOf(category);
		if (section === 'income') surplusCents += amountCents;
		else if (section !== 'uncounted') surplusCents -= amountCents;
		else if (isReimbursable(category)) reimbursableCents -= amountCents;
	}
	return { surplusCents, reimbursableCents };
}

/**
 * The surplus to show. Counting Reimbursable lowers it when the money goes out and raises it when
 * the money comes back, so the two cancel out even when they are in different months.
 */
export function surplusOf(figures: SurplusFigures, countReimbursable: boolean): number {
	return figures.surplusCents + (countReimbursable ? figures.reimbursableCents : 0);
}

/** What a percent budget plans for a given income. Never below $0. */
export function percentPlan(incomeCents: number, percentBp: number): number {
	return Math.max(0, percentOf(incomeCents, percentBp));
}

function totalSpending(rows: readonly MonthRow[]): SpendingTotals {
	return {
		plannedCents: sum(rows.map((r) => r.plannedCents)),
		actualCents: sum(rows.map((r) => r.actualCents)),
		remainingCents: sum(rows.map((r) => r.remainingCents))
	};
}

/** One amount as a percentage of another, or null when there is nothing to compare it with. */
export function percentageOf(cents: number, wholeCents: number): number | null {
	return wholeCents > 0 ? (cents / wholeCents) * 100 : null;
}

/** "25%". Spending that would round to nothing shows as "<1%". */
export function formatPercentage(percentage: number): string {
	const rounded = Math.round(percentage);
	return rounded === 0 && percentage > 0 ? '<1%' : `${rounded}%`;
}

/** "$50 left", or "$50 over" when more was spent than planned. */
export function formatRemaining(cents: number): string {
	return cents < 0 ? `${formatCents(-cents)} over` : `${formatCents(cents)} left`;
}

/**
 * The main figure beside an expense: "$40 left", "$60 spent" or "60% used". `verb` says what
 * happened to the money, such as "spent" or "set aside".
 */
export function formatSpending(
	totals: SpendingTotals,
	figure: ExpenseFigure,
	verb: string
): string {
	const { plannedCents, actualCents, remainingCents } = totals;
	if (figure === 'left') return formatRemaining(remainingCents);
	if (figure === 'spent') return `${formatCents(actualCents)} ${verb}`;
	if (plannedCents <= 0) return 'No budget';
	// In whole basis points, so that it rounds the same way as the year's figures
	const usedBp = divideRounded(actualCents * 10_000, plannedCents);
	return `${formatPercentage(usedBp / 100)} used`;
}

/** The smaller line under it, with the figures it leaves out: "$60 of $100 spent". */
export function formatSpendingDetail(
	totals: SpendingTotals,
	figure: ExpenseFigure,
	verb: string
): string {
	const { plannedCents, actualCents, remainingCents } = totals;
	return figure === 'spent'
		? `${formatRemaining(remainingCents)}, ${formatCents(plannedCents)} budget`
		: `${formatCents(actualCents)} of ${formatCents(plannedCents)} ${verb}`;
}

/** Income against its plan, given actual − planned: "$50 above plan", "$50 below plan" or "On plan". */
export function formatDifference(cents: number): string {
	if (cents === 0) return 'On plan';
	return `${formatCents(Math.abs(cents))} ${cents > 0 ? 'above' : 'below'} plan`;
}

const LARGEST_SLICES = 5;

export type SpendingSlice = {
	/** Null for the slice that gathers the smaller categories. */
	category: Category | null;
	actualCents: number;
	/** Of all the slices together. */
	percentage: number;
};

/**
 * Splits a month's spending into slices for a pie chart, largest first: the five largest categories
 * and one slice for the rest. A category with more money back than spent can't be a slice.
 */
export function spendingSlices(rows: readonly MonthRow[]): SpendingSlice[] {
	const spent = rows
		.filter((r) => r.actualCents > 0)
		.toSorted((a, b) => b.actualCents - a.actualCents);
	// Gathering up a single category would only hide its name
	const shown = spent.length > LARGEST_SLICES + 1 ? spent.slice(0, LARGEST_SLICES) : spent;
	const rest = spent.slice(shown.length);
	const slices: Omit<SpendingSlice, 'percentage'>[] = shown.map(({ category, actualCents }) => ({
		category,
		actualCents
	}));
	if (rest.length > 0) {
		slices.push({ category: null, actualCents: sum(rest.map((r) => r.actualCents)) });
	}
	const total = sum(slices.map((s) => s.actualCents));
	return slices.map((s) => ({ ...s, percentage: (s.actualCents / total) * 100 }));
}

/**
 * How far along a progress bar is, from 0 to 100. Anything spent without a plan fills it.
 * Money back can take the actual below $0, which leaves it empty.
 */
export function progressPercent(actualCents: number, plannedCents: number): number {
	if (actualCents <= 0) return 0;
	if (actualCents >= plannedCents) return 100;
	return (actualCents / plannedCents) * 100;
}

/** Budget against actual for one month. `today` decides whether the month is in the future. */
export function summarizeMonth(data: BudgetData, period: YearMonth, today: string): MonthSummary {
	const { year, month } = period;
	const kinds = new Map(data.categories.map((c) => [c.id, c.kind]));
	const accountTypes = new Map(data.accounts.map((a) => [a.id, a.type]));

	const actuals = new Map<number, number>();
	for (const transaction of data.transactions) {
		const { date, categoryId } = transaction;
		if (compareMonths(parseDate(date), period) !== 0) continue;
		const kind = kinds.get(categoryId);
		// Skipping it would make the totals quietly wrong
		if (!kind) throw new Error(`Unknown category ${categoryId}`);
		const amountCents = categoryAmount(transaction, kind, accountTypes);
		actuals.set(categoryId, (actuals.get(categoryId) ?? 0) + amountCents);
	}

	// An archived category appears, and its budget counts, only in months where it has activity
	const visible = data.categories
		.filter((c) => c.active || actuals.has(c.id))
		.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

	const budgets = new Map(
		data.budgets.filter((b) => b.year === year).map((b) => [b.categoryId, b])
	);
	const overrides = new Map(
		data.overrides.filter((o) => o.year === year && o.month === month).map((o) => [o.categoryId, o])
	);

	function buildRow(category: Category, incomeForPercentCents: number | null): MonthRow {
		const plan = overrides.get(category.id) ?? budgets.get(category.id);
		const percentBp = plan?.percentBp ?? null;
		let plannedCents = plan?.amountCents ?? 0;
		if (percentBp !== null) {
			if (incomeForPercentCents === null) {
				throw new Error(
					`Income category ${category.name} cannot be budgeted as a percent of income`
				);
			}
			plannedCents = percentPlan(incomeForPercentCents, percentBp);
		}
		const actualCents = actuals.get(category.id) ?? 0;
		return {
			category,
			plannedCents,
			actualCents,
			remainingCents: plannedCents - actualCents,
			percentBp
		};
	}

	const income = visible
		.filter((c) => sectionOf(c) === 'income')
		.map((c): IncomeRow => {
			const { remainingCents, ...row } = buildRow(c, null);
			return { ...row, differenceCents: 0 - remainingCents };
		});
	const incomeTotals = {
		plannedCents: sum(income.map((r) => r.plannedCents)),
		actualCents: sum(income.map((r) => r.actualCents)),
		differenceCents: sum(income.map((r) => r.differenceCents))
	};

	// Income hasn't arrived yet in a future month, so percent budgets follow the income planned for it
	const isFuture = compareMonths(period, parseDate(today)) > 0;
	const incomeForPercentCents = isFuture ? incomeTotals.plannedCents : incomeTotals.actualCents;

	const expenses = visible
		.filter((c) => sectionOf(c) === 'expenses')
		.map((c) => buildRow(c, incomeForPercentCents));
	const saving = visible
		.filter((c) => sectionOf(c) === 'saving')
		.map((c) => buildRow(c, incomeForPercentCents));
	const uncounted = visible
		.filter((c) => sectionOf(c) === 'uncounted')
		.map((c) => buildRow(c, incomeForPercentCents));
	const expenseTotals = totalSpending([...expenses, ...saving]);
	const reimbursable = uncounted.filter((r) => isReimbursable(r.category));

	return {
		expenses,
		income,
		saving,
		uncounted,
		expenseSubtotals: totalSpending(expenses),
		savingSubtotals: totalSpending(saving),
		expenseTotals,
		incomeTotals,
		surplusCents: incomeTotals.actualCents - expenseTotals.actualCents,
		reimbursableCents: 0 - sum(reimbursable.map((r) => r.actualCents))
	};
}
