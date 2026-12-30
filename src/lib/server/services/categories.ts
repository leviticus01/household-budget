import { and, asc, eq, isNotNull, max } from 'drizzle-orm';
import { canUsePercent } from '../../domain/budgets.ts';
import { canCount, CATEGORY_KINDS } from '../../domain/categories.ts';
import { sectionOf } from '../../domain/month.ts';
import type { CategoryKind } from '../../domain/types.ts';
import type { Db } from '../db/connection.ts';
import {
	budgetOverrides,
	budgets,
	categories,
	categoryPositions,
	expectedTransactions,
	transactions
} from '../db/schema.ts';
import type { DeleteResult } from './accounts.ts';
import { isExpectedToUse } from './expected-use.ts';
import { cleanText, nameProblem } from './names.ts';

/** Every category, archived ones included, in the order used until someone chooses their own. */
export function listCategories(db: Db) {
	return db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)).all();
}

/**
 * Every category, archived ones included, in the order this person chose. `sortOrder` is replaced by
 * that order, so sorting by it again keeps it. Categories added since they chose come last.
 */
export function listCategoriesFor(db: Db, userId: number) {
	const positions = new Map(
		db
			.select()
			.from(categoryPositions)
			.where(eq(categoryPositions.userId, userId))
			.all()
			.map((row) => [row.categoryId, row.position])
	);
	const all = listCategories(db);
	const place = (id: number) => positions.get(id) ?? Number.MAX_SAFE_INTEGER;
	return all
		.toSorted((a, b) => place(a.id) - place(b.id))
		.map((category, i) => ({ ...category, sortOrder: i + 1 }));
}

/**
 * Whether a category has transactions, real or expected. Its kind decides what their amounts and accounts mean, so
 * the kind is locked, and the category can only be archived, once this is true.
 */
export function isCategoryUsed(db: Db, categoryId: number): boolean {
	const used = db
		.select({ id: transactions.id })
		.from(transactions)
		.where(eq(transactions.categoryId, categoryId))
		.limit(1)
		.get();
	return used !== undefined || isExpectedToUse(db, { categoryId });
}

/** Every category in this person's order, with whether its kind is locked. */
export function listCategoriesForSettings(db: Db, userId: number) {
	const used = new Set(
		[
			...db.selectDistinct({ id: transactions.categoryId }).from(transactions).all(),
			...db.selectDistinct({ id: expectedTransactions.categoryId }).from(expectedTransactions).all()
		].map((row) => row.id)
	);
	return listCategoriesFor(db, userId).map((category) => ({
		...category,
		isUsed: used.has(category.id)
	}));
}

export type CategoryForSettings = ReturnType<typeof listCategoriesForSettings>[number];

export interface CategoryInput {
	name: string;
	kind: string;
	/** Ignored for kinds that never count. */
	countsTowardTotals: boolean;
}

export type CategoryErrors = Partial<Record<keyof CategoryInput, string>>;

export type SaveCategoryResult =
	| {
			ok: true;
			id: number;
			name: string;
			/** Whether the change removed budgets that the category can no longer have. */
			budgetsRemoved: boolean;
	  }
	| { ok: false; reason: 'invalid'; errors: CategoryErrors }
	| { ok: false; reason: 'not_found' };

type StoredCategory = typeof categories.$inferSelect;

function validate(db: Db, input: CategoryInput, stored?: StoredCategory) {
	const errors: CategoryErrors = {};
	const name = cleanText(input.name);
	const kind = input.kind as CategoryKind;
	const isKind = Object.hasOwn(CATEGORY_KINDS, kind);
	const countsTowardTotals = isKind && canCount(kind) && input.countsTowardTotals;

	const problem = nameProblem(name);
	if (problem) errors.name = problem;

	if (!isKind) {
		errors.kind = 'Choose a type.';
	} else if (stored && isCategoryUsed(db, stored.id)) {
		if (kind !== stored.kind) {
			errors.kind = `${stored.name} is in use, so its type can't change.`;
		} else if (countsTowardTotals !== stored.countsTowardTotals) {
			errors.countsTowardTotals = `${stored.name} is in use, so this would change its totals.`;
		}
	}

	if (!errors.name && !errors.kind) {
		const same = listCategories(db).find(
			(c) => c.id !== stored?.id && c.kind === kind && c.name.toLowerCase() === name.toLowerCase()
		);
		if (same) {
			errors.name = same.active
				? `There is already a category of this type called ${same.name}.`
				: `An archived category of this type is called ${same.name}. Restore it, or use another name.`;
		}
	}
	return { errors, values: { name, kind, countsTowardTotals } };
}

/** Adds a category, which goes last in everyone's lists. */
export function createCategory(db: Db, input: CategoryInput): SaveCategoryResult {
	return db.transaction(
		(tx) => {
			const { errors, values } = validate(db, input);
			if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
			const last = tx
				.select({ sortOrder: max(categories.sortOrder) })
				.from(categories)
				.get();
			const { id } = tx
				.insert(categories)
				.values({ ...values, sortOrder: (last?.sortOrder ?? 0) + 1 })
				.returning({ id: categories.id })
				.get();
			return { ok: true, id, name: values.name, budgetsRemoved: false };
		},
		{ behavior: 'immediate' }
	);
}

/**
 * Changes a category. Its kind, and whether it counts, are locked once it has been used. Changing
 * either before then removes the budgets it can no longer have: all of them if it stops counting,
 * and percentages if it becomes income.
 */
export function updateCategory(db: Db, id: number, input: CategoryInput): SaveCategoryResult {
	return db.transaction(
		(tx) => {
			const stored = tx.select().from(categories).where(eq(categories.id, id)).get();
			if (!stored) return { ok: false, reason: 'not_found' };
			const { errors, values } = validate(db, input, stored);
			if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };
			tx.update(categories).set(values).where(eq(categories.id, id)).run();

			let removed = 0;
			for (const table of [budgets, budgetOverrides]) {
				const impossible = !values.countsTowardTotals
					? eq(table.categoryId, id)
					: !canUsePercent(values.kind)
						? and(eq(table.categoryId, id), isNotNull(table.percentBp))
						: null;
				if (impossible) removed += tx.delete(table).where(impossible).run().changes;
			}
			return { ok: true, id, name: values.name, budgetsRemoved: removed > 0 };
		},
		{ behavior: 'immediate' }
	);
}

/** Archives or restores a category. One that expected transactions use can't be archived. */
export function setCategoryActive(db: Db, id: number, active: boolean): DeleteResult {
	return db.transaction(
		(tx) => {
			if (!active && isExpectedToUse(db, { categoryId: id })) return { ok: false, reason: 'used' };
			const changed = tx
				.update(categories)
				.set({ active })
				.where(eq(categories.id, id))
				.returning({ name: categories.name })
				.get();
			return changed ? { ok: true, name: changed.name } : { ok: false, reason: 'not_found' };
		},
		{ behavior: 'immediate' }
	);
}

/** Deletes a category that has never been used, along with its budgets. */
export function deleteCategory(db: Db, id: number): DeleteResult {
	return db.transaction(
		(tx) => {
			if (isCategoryUsed(db, id)) return { ok: false, reason: 'used' };
			const deleted = tx
				.delete(categories)
				.where(eq(categories.id, id))
				.returning({ name: categories.name })
				.get();
			return deleted ? { ok: true, name: deleted.name } : { ok: false, reason: 'not_found' };
		},
		{ behavior: 'immediate' }
	);
}

/**
 * Saves the order one person wants for some of the categories in one section of the month. The rest
 * stay where they are, such as archived ones the page didn't show. Returns false, changing nothing,
 * if the ids repeat, no longer exist or come from different sections.
 */
export function orderCategories(db: Db, userId: number, ids: readonly number[]): boolean {
	return db.transaction(
		(tx) => {
			const all = listCategoriesFor(db, userId);
			const byId = new Map(all.map((c) => [c.id, c]));
			const wanted = ids.flatMap((id) => byId.get(id) ?? []);
			const isComplete = wanted.length === ids.length && new Set(ids).size === ids.length;
			if (!isComplete || new Set(wanted.map(sectionOf)).size !== 1) return false;

			// The same places in the list, filled in the new order
			const next = wanted.values();
			const order = all.map((c) => (ids.includes(c.id) ? next.next().value! : c));
			tx.delete(categoryPositions).where(eq(categoryPositions.userId, userId)).run();
			tx.insert(categoryPositions)
				.values(order.map((c, i) => ({ userId, categoryId: c.id, position: i + 1 })))
				.run();
			return true;
		},
		{ behavior: 'immediate' }
	);
}
