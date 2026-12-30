import { formatMonth } from './dates.ts';
import { formatCents, sum } from './money.ts';
import { percentPlan, sectionOf } from './month.ts';
import type { Category, CategoryKind, Plan } from './types.ts';

/** 100%, in basis points. */
const WHOLE_BP = 10_000;

/** Income can't be planned as a percent of itself. */
export function canUsePercent(kind: CategoryKind): boolean {
	return kind !== 'income';
}

/**
 * Reads a typed percentage such as "10", "12.5" or "10%" as basis points. Returns null for anything
 * else, including percentages outside 0–100 and fractions smaller than a basis point.
 */
export function parsePercent(text: string): number | null {
	const match = /^(\d{1,3})?(?:\.(\d{0,2}))?\s*%?$/.exec(text.trim());
	if (!match) return null;
	const [, whole, fraction = ''] = match;
	if (!whole && !fraction) return null;
	const basisPoints = Number(whole ?? 0) * 100 + Number(fraction.padEnd(2, '0'));
	return basisPoints <= WHOLE_BP ? basisPoints : null;
}

/** "10% of income" or "$400" */
export function formatPlan({ amountCents, percentBp }: Plan): string {
	return percentBp === null ? formatCents(amountCents ?? 0) : `${percentBp / 100}% of income`;
}

/**
 * What to save as monthly budgets so that a change from one month on leaves the earlier months as
 * they were. A percent stays a percent, so those months keep following income. Months that already
 * have their own budget need nothing.
 */
export function plansToKeep(
	before: Plan | undefined,
	monthsWithOwnPlan: Iterable<number>,
	fromMonth: number
): (Plan & { month: number })[] {
	const own = new Set(monthsWithOwnPlan);
	const { amountCents, percentBp } = before ?? { amountCents: 0, percentBp: null };
	return Array.from({ length: fromMonth - 1 }, (_, i) => i + 1)
		.filter((month) => !own.has(month))
		.map((month) => ({ month, amountCents, percentBp }));
}

/** "Jan–Mar 10% of income, Jul $500", from months in order. Neighbors with the same plan share a range. */
export function formatMonthPlans(months: readonly (Plan & { month: number })[]): string {
	const runs: { first: number; last: number; plan: Plan }[] = [];
	for (const own of months) {
		const run = runs.at(-1);
		if (run && run.last === own.month - 1 && isSamePlan(run.plan, own)) run.last = own.month;
		else runs.push({ first: own.month, last: own.month, plan: own });
	}
	const short = (month: number) => formatMonth({ year: 2000, month }).slice(0, 3);
	return runs
		.map(({ first, last, plan }) => {
			const range = first === last ? short(first) : `${short(first)}–${short(last)}`;
			return `${range} ${formatPlan(plan)}`;
		})
		.join(', ');
}

export function isSamePlan(a: Plan, b: Plan): boolean {
	return a.amountCents === b.amountCents && a.percentBp === b.percentBp;
}

export type PlanTotal = {
	/** An ordinary month, leaving out budgets for single months. */
	monthlyCents: number;
	/** All 12 months, each with its own budgets where it has them. */
	annualCents: number;
};

/**
 * What a year's budgets add up to. A percent is of the income planned for the same month, even in
 * months that are over: this is the plan, not how it went. Archived categories are left out, since
 * their budgets count only in months with activity.
 */
export function planTotals(
	rows: readonly {
		category: Pick<Category, 'kind' | 'countsTowardTotals' | 'active'>;
		budget: Plan | null;
		months: readonly (Plan & { month: number })[];
	}[]
): Record<'income' | 'expenses' | 'saving' | 'leftOver', PlanTotal> {
	const active = rows.filter((row) => row.category.active);

	/** `month` is null for an ordinary month. */
	function planned(section: 'income' | 'expenses' | 'saving', month: number | null): number {
		const incomeCents = section === 'income' ? 0 : planned('income', month);
		return sum(
			active
				.filter((row) => sectionOf(row.category) === section)
				.map(({ budget, months }) => {
					const plan = months.find((own) => own.month === month) ?? budget;
					if (!plan) return 0;
					return plan.percentBp === null
						? (plan.amountCents ?? 0)
						: percentPlan(incomeCents, plan.percentBp);
				})
		);
	}

	const total = (section: 'income' | 'expenses' | 'saving'): PlanTotal => ({
		monthlyCents: planned(section, null),
		annualCents: sum(Array.from({ length: 12 }, (_, i) => planned(section, i + 1)))
	});
	const [income, expenses, saving] = [total('income'), total('expenses'), total('saving')];
	return {
		income,
		expenses,
		saving,
		/** Income − expenses − money set aside. Negative when more is planned than comes in. */
		leftOver: {
			monthlyCents: income.monthlyCents - expenses.monthlyCents - saving.monthlyCents,
			annualCents: income.annualCents - expenses.annualCents - saving.annualCents
		}
	};
}
