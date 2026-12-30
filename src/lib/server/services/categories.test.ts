import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import {
	accounts,
	budgetOverrides,
	budgets,
	categories,
	transactions,
	users
} from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import { saveBudget, saveMonthBudget } from './budgets.ts';
import {
	createCategory,
	deleteCategory,
	listCategories,
	listCategoriesFor,
	listCategoriesForSettings,
	orderCategories,
	setCategoryActive,
	updateCategory,
	type CategoryInput
} from './categories.ts';

const context = useTestDatabase();
let alex: number;
let sam: number;

beforeEach(() => {
	[alex, sam] = ['alex', 'sam'].map(
		(username) =>
			context.db
				.insert(users)
				.values({ username, displayName: username, passwordHash: 'unused' })
				.returning({ id: users.id })
				.get().id
	);
});

const names = (userId = alex) => listCategoriesFor(context.db, userId).map((c) => c.name);
const id = (name: string) => listCategories(context.db).find((c) => c.name === name)!.id;
const order = (...wanted: string[]) => orderCategories(context.db, alex, wanted.map(id));

describe('orderCategories', () => {
	it("changes one person's order and nobody else's", () => {
		const start = names();
		expect(order('Misc', 'Salary', 'Freelance')).toBe(true);
		expect(names().filter((n) => ['Salary', 'Freelance', 'Misc'].includes(n))).toEqual([
			'Misc',
			'Salary',
			'Freelance'
		]);
		expect(names(sam)).toEqual(start);
		expect(listCategories(context.db).map((c) => c.name)).toEqual(start);
	});

	it('leaves categories that were not mentioned in place', () => {
		const start = names();
		// As when an archived category sits between two that are shown
		order('Loans', 'Rent & Utilities');
		expect(names()).toEqual(['Loans', 'Charity', 'Rent & Utilities', ...start.slice(3)]);
	});

	it('gives the same result when repeated', () => {
		order('Misc', 'Salary', 'Freelance');
		const once = names();
		order('Misc', 'Salary', 'Freelance');
		expect(names()).toEqual(once);
	});

	it('refuses categories from different sections, repeats, unknown ones and an empty list', () => {
		const start = names();
		expect(order('Grocery', 'Salary')).toBe(false);
		// Both are expenses by kind, but Reimbursable is never counted
		expect(order('Reimbursable', 'Grocery')).toBe(false);
		expect(order('Savings', 'Transfers')).toBe(false);
		expect(order('Car', 'Car')).toBe(false);
		expect(orderCategories(context.db, alex, [id('Car'), 9999])).toBe(false);
		expect(order()).toBe(false);
		expect(names()).toEqual(start);
	});
});

it('puts a category added later last, and copes with deleted ones', () => {
	order('Misc', 'Salary', 'Freelance');
	context.db.delete(categories).where(eq(categories.name, 'Car')).run();
	context.db
		.insert(categories)
		.values({ name: 'Pets', kind: 'expense', countsTowardTotals: true, sortOrder: 0 })
		.run();
	expect(names().at(-1)).toBe('Pets');
	expect(names()).not.toContain('Car');
});

const input = (changes: Partial<CategoryInput> = {}): CategoryInput => ({
	name: 'Pets',
	kind: 'expense',
	countsTowardTotals: true,
	...changes
});
const stored = (name: string) => listCategories(context.db).find((c) => c.name === name);
const budgetsOf = (name: string) =>
	[budgets, budgetOverrides].flatMap((table) =>
		context.db
			.select({ percentBp: table.percentBp })
			.from(table)
			.where(eq(table.categoryId, id(name)))
			.all()
	);

function use(name: string) {
	context.db
		.insert(transactions)
		.values({
			date: '2027-01-05',
			amountCents: 100,
			description: 'Test',
			categoryId: id(name),
			accountId: context.db.select().from(accounts).get()!.id,
			createdBy: alex
		})
		.run();
}

describe('createCategory', () => {
	it("goes last in everyone's lists, whether or not they chose an order", () => {
		order('Misc', 'Salary', 'Freelance');
		expect(createCategory(context.db, input({ name: ' Pets ' }))).toMatchObject({
			ok: true,
			name: 'Pets'
		});
		expect(names().at(-1)).toBe('Pets');
		expect(names(sam).at(-1)).toBe('Pets');
	});

	it('never counts a transfer or card payment', () => {
		for (const kind of ['transfer', 'card_payment']) {
			expect(createCategory(context.db, input({ name: kind, kind }))).toMatchObject({ ok: true });
			expect(stored(kind)).toMatchObject({ countsTowardTotals: false });
		}
	});

	it('allows a name that only another type has', () => {
		expect(createCategory(context.db, input({ name: 'Grocery', kind: 'income' }))).toMatchObject({
			ok: true
		});
	});

	it('refuses a name its type already has, whatever the case', () => {
		expect(createCategory(context.db, input({ name: 'grocery' }))).toEqual({
			ok: false,
			reason: 'invalid',
			errors: { name: 'There is already a category of this type called Grocery.' }
		});
		setCategoryActive(context.db, id('Grocery'), false);
		expect(createCategory(context.db, input({ name: 'Grocery' }))).toHaveProperty(
			'errors.name',
			'An archived category of this type is called Grocery. Restore it, or use another name.'
		);
	});

	it.each([
		[{ name: ' ' }, 'name'],
		[{ name: 'x'.repeat(61) }, 'name'],
		[{ kind: '' }, 'kind'],
		[{ kind: 'constructor' }, 'kind']
	])('refuses %j', (changes, field) => {
		const result = createCategory(context.db, input(changes));
		expect(result).toHaveProperty(['errors', field]);
		expect(names()).not.toContain('Pets');
	});
});

describe('updateCategory', () => {
	const change = (name: string, changes: Partial<CategoryInput>) =>
		updateCategory(context.db, id(name), input({ name, ...changes }));

	it('renames a used category, including to a different case', () => {
		use('Grocery');
		expect(change('Grocery', { name: 'grocery' })).toMatchObject({ ok: true });
		expect(change('grocery', { name: 'Groceries' })).toMatchObject({ ok: true });
		expect(stored('Groceries')).toBeDefined();
	});

	it("locks a used category's type and whether it counts", () => {
		use('Grocery');
		expect(change('Grocery', { kind: 'income' })).toHaveProperty('errors.kind');
		expect(change('Grocery', { countsTowardTotals: false })).toHaveProperty(
			'errors.countsTowardTotals'
		);
		expect(stored('Grocery')).toMatchObject({ kind: 'expense', countsTowardTotals: true });
		expect(listCategoriesForSettings(context.db, alex).filter((c) => c.isUsed)).toMatchObject([
			{ name: 'Grocery' }
		]);
	});

	it('refuses to take another category’s name', () => {
		expect(change('Grocery', { name: 'Car' })).toHaveProperty('errors.name');
		// Free as an expense, but taken as income
		expect(change('Grocery', { name: 'Misc' })).toMatchObject({ ok: true });
		expect(
			updateCategory(context.db, id('Charity'), input({ name: 'Salary', kind: 'income' }))
		).toHaveProperty('errors.name');
	});

	it('removes only the budgets an unused category can no longer have', () => {
		context.db
			.insert(budgetOverrides)
			.values({ year: 2027, month: 3, categoryId: id('Charity'), amountCents: 100 })
			.run();
		expect(change('Charity', { kind: 'income' })).toMatchObject({ budgetsRemoved: true });
		expect(budgetsOf('Charity')).toEqual([{ percentBp: null }]);
		expect(change('Car', { kind: 'saving' })).toMatchObject({ budgetsRemoved: false });
		expect(budgetsOf('Car')).toHaveLength(1);
		expect(change('Car', { countsTowardTotals: false })).toMatchObject({ budgetsRemoved: true });
		expect(budgetsOf('Car')).toEqual([]);
	});

	it('says when the category no longer exists', () => {
		expect(updateCategory(context.db, 9999, input())).toEqual({ ok: false, reason: 'not_found' });
	});
});

it('archives and restores a category', () => {
	expect(setCategoryActive(context.db, id('Car'), false)).toEqual({ ok: true, name: 'Car' });
	expect(stored('Car')?.active).toBe(false);
	expect(setCategoryActive(context.db, id('Car'), true)).toEqual({ ok: true, name: 'Car' });
	expect(stored('Car')?.active).toBe(true);
	expect(setCategoryActive(context.db, 9999, true)).toEqual({ ok: false, reason: 'not_found' });
});

it('deletes only a category that was never used', () => {
	use('Grocery');
	expect(deleteCategory(context.db, id('Grocery'))).toEqual({ ok: false, reason: 'used' });
	expect(deleteCategory(context.db, id('Car'))).toEqual({ ok: true, name: 'Car' });
	expect(deleteCategory(context.db, 9999)).toEqual({ ok: false, reason: 'not_found' });
	expect(names()).toContain('Grocery');
	expect(names()).not.toContain('Car');
});

it("never gives a deleted category's id to a later one, so an old form can't change that one", () => {
	const values = { name: 'Deleted', kind: 'expense', countsTowardTotals: true };
	const add = (name: string) => {
		const result = createCategory(context.db, { ...values, name });
		if (!result.ok) throw new Error(JSON.stringify(result));
		return result.id;
	};
	const deleted = add('Deleted');
	deleteCategory(context.db, deleted);
	const later = add('Later');
	expect(later).toBeGreaterThan(deleted);

	const before = [listCategories(context.db), context.db.select().from(budgets).all()];
	const notFound = { ok: false, reason: 'not_found' };
	expect(updateCategory(context.db, deleted, { ...values, name: 'Stale' })).toEqual(notFound);
	expect(setCategoryActive(context.db, deleted, false)).toEqual({ ok: false, reason: 'not_found' });
	expect(deleteCategory(context.db, deleted)).toEqual(notFound);
	expect(orderCategories(context.db, alex, [deleted])).toBe(false);
	const plan = { categoryId: deleted, year: 2027, rule: 'fixed', size: 100 };
	expect(saveBudget(context.db, plan, 1)).toHaveProperty('errors.categoryId');
	expect(saveMonthBudget(context.db, plan, 1)).toHaveProperty('errors.categoryId');
	expect([listCategories(context.db), context.db.select().from(budgets).all()]).toEqual(before);
	expect(context.db.select().from(budgetOverrides).all()).toEqual([]);
});
