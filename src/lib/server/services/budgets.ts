import { and, asc, eq } from 'drizzle-orm';
import { canUsePercent, isSamePlan, plansToKeep } from '../../domain/budgets.ts';
import { compareMonths, type YearMonth } from '../../domain/dates.ts';
import type { Plan } from '../../domain/types.ts';
import type { Db } from '../db/connection.ts';
import { budgetOverrides, budgets, categories } from '../db/schema.ts';
import { listCategoriesFor } from './categories.ts';

const MAX_BUDGET_CENTS = 10_000_000_00;
const FIRST = { year: 2000, month: 1 };
const LAST = { year: 9999, month: 12 };

/** What a form has to supply. */
export interface PlanInput {
	categoryId: number | null;
	year: number;
	/** `fixed` or `percent_of_income`. */
	rule: string;
	/** Cents or basis points, whichever the rule needs. Null when it couldn't be read. */
	size: number | null;
}

export type PlanErrors = Partial<Record<'categoryId' | 'month' | 'rule' | 'size', string>>;

type Invalid = { ok: false; errors: PlanErrors };

export type SaveBudgetResult =
	| {
			ok: true;
			name: string;
			plan: Plan;
			/** Months the change was meant for that still use a budget of their own. */
			monthsUnchanged: number[];
	  }
	| Invalid;

export type SaveMonthBudgetResult = { ok: true; name: string; plan: Plan } | Invalid;

/** Every category that can have a budget, in this person's order, with its budgets for a year. */
export function listBudgets(db: Db, userId: number, year: number) {
	const yearly = db.select().from(budgets).where(eq(budgets.year, year)).all();
	const monthly = db
		.select()
		.from(budgetOverrides)
		.where(eq(budgetOverrides.year, year))
		.orderBy(asc(budgetOverrides.month))
		.all();
	return (
		listCategoriesFor(db, userId)
			.filter((category) => category.countsTowardTotals)
			.map((category) => ({
				category,
				budget: yearly.find((b) => b.categoryId === category.id) ?? null,
				months: monthly.filter((o) => o.categoryId === category.id)
			}))
			// An archived category's budget still counts in months with activity
			.filter((row) => row.category.active || row.budget || row.months.length > 0)
	);
}

export type BudgetSettingsRow = ReturnType<typeof listBudgets>[number];

/** The years that have budgets, earliest first. */
export function listBudgetYears(db: Db): number[] {
	return db
		.selectDistinct({ year: budgets.year })
		.from(budgets)
		.orderBy(asc(budgets.year))
		.all()
		.map((row) => row.year);
}

function validate(db: Db, input: PlanInput, month: number) {
	const { categoryId, rule, size } = input;
	const errors: PlanErrors = {};
	const period: YearMonth = { year: input.year, month };
	const isMonth =
		Number.isInteger(period.year) && Number.isInteger(month) && month >= 1 && month <= 12;
	if (!isMonth || compareMonths(period, FIRST) < 0 || compareMonths(period, LAST) > 0) {
		errors.month = 'Choose a month.';
	}

	const category =
		categoryId === null
			? undefined
			: db.select().from(categories).where(eq(categories.id, categoryId)).get();
	if (!category) errors.categoryId = 'That category no longer exists.';
	else if (!category.countsTowardTotals) {
		errors.categoryId = `${category.name} never counts toward totals, so it has no budget.`;
	}

	const isPercent = rule === 'percent_of_income';
	if (!isPercent && rule !== 'fixed') {
		errors.rule = 'Choose a set amount or a percent of income.';
	} else if (isPercent && category && !canUsePercent(category.kind)) {
		errors.rule = 'Income needs a set amount, not a percent of itself.';
	}

	if (size === null || !Number.isSafeInteger(size) || size < 0) {
		errors.size = isPercent
			? 'Enter a percentage from 0 to 100, such as 10 or 12.5.'
			: 'Enter an amount such as 400, without a minus sign.';
	} else if (isPercent && size > 10_000) {
		errors.size = 'Enter a percentage from 0 to 100, such as 10 or 12.5.';
	} else if (size > MAX_BUDGET_CENTS) {
		errors.size = 'That amount is too large.';
	}

	const plan: Plan = isPercent
		? { amountCents: null, percentBp: size }
		: { amountCents: size, percentBp: null };
	if (!category || Object.keys(errors).length > 0) return { ok: false as const, errors };
	return { ok: true as const, category, plan };
}

/**
 * Changes a category's budget for a year. From January means the whole year. From a later month,
 * the months before it keep their old budget as budgets of their own. Months that already have
 * their own budget always keep it.
 */
export function saveBudget(db: Db, input: PlanInput, fromMonth: number): SaveBudgetResult {
	return db.transaction(
		(tx) => {
			const checked = validate(db, input, fromMonth);
			if (!checked.ok) return checked;
			const { category, plan } = checked;
			const { year } = input;
			const categoryId = category.id;

			const before = tx
				.select()
				.from(budgets)
				.where(and(eq(budgets.year, year), eq(budgets.categoryId, categoryId)))
				.get();
			const ownMonths = tx
				.select({ month: budgetOverrides.month })
				.from(budgetOverrides)
				.where(and(eq(budgetOverrides.year, year), eq(budgetOverrides.categoryId, categoryId)))
				.orderBy(asc(budgetOverrides.month))
				.all()
				.map((row) => row.month);

			if (!before || !isSamePlan(before, plan)) {
				const kept = plansToKeep(before, ownMonths, fromMonth);
				if (kept.length > 0) {
					tx.insert(budgetOverrides)
						.values(kept.map((own) => ({ ...own, year, categoryId })))
						.run();
				}
				const values = {
					...plan,
					rule: plan.percentBp === null ? ('fixed' as const) : ('percent_of_income' as const)
				};
				tx.insert(budgets)
					.values({ ...values, year, categoryId })
					.onConflictDoUpdate({ target: [budgets.year, budgets.categoryId], set: values })
					.run();
			}
			return {
				ok: true,
				name: category.name,
				plan,
				monthsUnchanged: ownMonths.filter((month) => month >= fromMonth)
			};
		},
		{ behavior: 'immediate' }
	);
}

/** Gives one month its own budget, replacing any it had. */
export function saveMonthBudget(db: Db, input: PlanInput, month: number): SaveMonthBudgetResult {
	const checked = validate(db, input, month);
	if (!checked.ok) return checked;
	const { category, plan } = checked;
	db.insert(budgetOverrides)
		.values({ ...plan, year: input.year, month, categoryId: category.id })
		.onConflictDoUpdate({
			target: [budgetOverrides.year, budgetOverrides.month, budgetOverrides.categoryId],
			set: plan
		})
		.run();
	return { ok: true, name: category.name, plan };
}

/** Puts a month back on the year's budget. Returns what it had, or null if it had none. */
export function removeMonthBudget(
	db: Db,
	categoryId: number,
	{ year, month }: YearMonth
): Plan | null {
	const removed = db
		.delete(budgetOverrides)
		.where(
			and(
				eq(budgetOverrides.categoryId, categoryId),
				eq(budgetOverrides.year, year),
				eq(budgetOverrides.month, month)
			)
		)
		.returning({ amountCents: budgetOverrides.amountCents, percentBp: budgetOverrides.percentBp })
		.get();
	return removed ?? null;
}

/**
 * The budgets that copying the year before would add: those of active categories that have none this
 * year yet. Monthly budgets aren't copied, and nothing already entered is replaced.
 */
export function listBudgetsToCopy(db: Db, year: number) {
	const taken = new Set(
		db
			.select({ categoryId: budgets.categoryId })
			.from(budgets)
			.where(eq(budgets.year, year))
			.all()
			.map((row) => row.categoryId)
	);
	return db
		.select({
			categoryId: budgets.categoryId,
			rule: budgets.rule,
			amountCents: budgets.amountCents,
			percentBp: budgets.percentBp
		})
		.from(budgets)
		.innerJoin(categories, eq(categories.id, budgets.categoryId))
		.where(and(eq(budgets.year, year - 1), eq(categories.active, true)))
		.all()
		.filter((row) => !taken.has(row.categoryId));
}

/** Copies last year's budgets into a year. Returns how many were added. */
export function copyBudgets(db: Db, year: number): number {
	if (!Number.isInteger(year) || year <= FIRST.year || year > LAST.year) return 0;
	return db.transaction(
		(tx) => {
			const rows = listBudgetsToCopy(db, year);
			if (rows.length > 0) {
				tx.insert(budgets)
					.values(rows.map((row) => ({ ...row, year })))
					.run();
			}
			return rows.length;
		},
		{ behavior: 'immediate' }
	);
}
