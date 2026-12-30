import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';
import { startingBalance } from '../../domain/running-total.ts';
import { accounts, categories, runningTotalStarts, transactions, users } from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import {
	getMonthStart,
	removeMonthStart,
	saveMonthStart,
	type StartInput
} from './running-total.ts';

const context = useTestDatabase();
const JANUARY = { year: 2027, month: 1 };
const FEBRUARY = { year: 2027, month: 2 };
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

const enter = (changes: Partial<StartInput> = {}, user = alex) =>
	saveMonthStart(
		context.db,
		{ month: JANUARY, sizeCents: 500_00, isBelowZero: false, ...changes },
		user
	);
const stored = () => context.db.select().from(runningTotalStarts).all();
const starts = (period = JANUARY) => startingBalance(getMonthStart(context.db, period), true);

function spend(date: string, amountCents: number) {
	const find = (name: string) =>
		context.db.select().from(categories).where(eq(categories.name, name)).get()!.id;
	context.db
		.insert(transactions)
		.values({
			date,
			categoryId: find('Grocery'),
			amountCents,
			description: 'Test',
			accountId: context.db.select().from(accounts).limit(1).get()!.id,
			createdBy: alex
		})
		.run();
}

it('stores a balance, and replaces it with who changed it', () => {
	expect(enter()).toEqual({ ok: true, month: JANUARY, balanceCents: 500_00 });
	enter({ month: FEBRUARY, sizeCents: 0 });
	expect(enter({ isBelowZero: true }, sam)).toMatchObject({ balanceCents: -500_00 });
	expect(stored()).toHaveLength(2);
	expect(stored()).toContainEqual(
		expect.objectContaining({ ...JANUARY, balanceCents: -500_00, updatedBy: sam })
	);
});

it.each([null, 12.5, -5, Number.NaN, 10_000_000_01])('refuses an amount of %s', (sizeCents) => {
	expect(enter({ sizeCents })).toHaveProperty('errors.sizeCents');
	expect(stored()).toEqual([]);
});

it.each([null, { year: 2027, month: 13 }, { year: 1999, month: 1 }])(
	'refuses the month %j',
	(month) => {
		expect(enter({ month })).toEqual({ ok: false, errors: { month: 'Choose a month.' } });
		expect(stored()).toEqual([]);
	}
);

it('carries forward every transaction since, and none before or after', () => {
	expect(starts()).toBeNull();
	enter({ sizeCents: 1_000_00 });
	spend('2026-12-31', 999_00);
	spend('2027-01-01', 100_00);
	spend('2027-12-31', 50_00);
	spend('2028-01-01', 999_00);
	expect(starts()).toMatchObject({ cents: 1_000_00, isEntered: true });
	expect(starts(FEBRUARY)).toMatchObject({ cents: 900_00, isEntered: false });
	expect(starts({ year: 2028, month: 1 })).toMatchObject({ cents: 850_00, isEntered: false });
});

it('goes back to the carried balance when one is removed, leaving other months alone', () => {
	enter();
	enter({ month: FEBRUARY, sizeCents: 1 });
	expect(removeMonthStart(context.db, FEBRUARY)).toBe(1);
	expect(starts(FEBRUARY)).toMatchObject({ cents: 500_00, isEntered: false });
	expect(removeMonthStart(context.db, FEBRUARY)).toBeNull();
	expect(removeMonthStart(context.db, JANUARY)).toBe(500_00);
	expect(starts(FEBRUARY)).toBeNull();
});

it("includes the month's own transfers, with or without an earlier balance", () => {
	const account = (name: string) =>
		context.db.select().from(accounts).where(eq(accounts.name, name)).get()!.id;
	context.db
		.insert(transactions)
		.values({
			date: '2027-02-28',
			categoryId: context.db.select().from(categories).where(eq(categories.kind, 'transfer')).get()!
				.id,
			amountCents: 300_00,
			description: 'Test',
			accountId: account('Northbank'),
			toAccountId: account('Harbor HSA'),
			createdBy: alex
		})
		.run();
	expect(getMonthStart(context.db, FEBRUARY).transferredCents).toBe(-300_00);
	enter({ sizeCents: 1_000_00 });
	expect(getMonthStart(context.db, FEBRUARY).transferredCents).toBe(-300_00);
	expect(starts({ year: 2027, month: 3 })?.cents).toBe(700_00);
});
