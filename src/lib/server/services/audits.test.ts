import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { comparisonSeen, readAudit, type AuditFormValues } from '../../audit-form.ts';
import { readAuditForm } from '../audit-form.ts';
import {
	accounts,
	auditItems,
	audits,
	categories,
	runningTotalStarts,
	transactions,
	users
} from '../db/schema.ts';
import { useTestDatabase } from '../test-db.ts';
import { setAccountActive } from './accounts.ts';
import { deleteAudit, getAuditSources, listAudits, saveAudit } from './audits.ts';
import { getMonthStart, getRunningTotalParts, saveMonthStart } from './running-total.ts';

const context = useTestDatabase();
const TODAY = '2027-02-10';
const FEBRUARY = { year: 2027, month: 2 };
let alex: number;

beforeEach(() => {
	alex = context.db
		.insert(users)
		.values({ username: 'alex', displayName: 'Alex', passwordHash: 'unused' })
		.returning({ id: users.id })
		.get().id;
	saveMonthStart(context.db, { month: FEBRUARY, sizeCents: 1_000_00, isBelowZero: false }, alex);
});

const accountId = (name: string) =>
	context.db.select().from(accounts).where(eq(accounts.name, name)).get()!.id;

function add(
	date: string,
	category: string,
	amountCents: number,
	{
		from = 'Northbank',
		to,
		pending = false
	}: { from?: string; to?: string; pending?: boolean } = {}
) {
	return context.db
		.insert(transactions)
		.values({
			date,
			amountCents,
			pending,
			description: `${category} ${date}`,
			categoryId: context.db.select().from(categories).where(eq(categories.name, category)).get()!
				.id,
			accountId: accountId(from),
			toAccountId: to ? accountId(to) : null,
			createdBy: alex
		})
		.returning({ id: transactions.id })
		.get().id;
}

const sources = () => getAuditSources(context.db, TODAY);
const balance = (cents: number) =>
	context.db.select().from(runningTotalStarts).all()[0]?.balanceCents === cents;

/** Nothing owed on any card, and this much in checking. */
function typed(checking: string, changes: Partial<AuditFormValues> = {}): AuditFormValues {
	return {
		balances: Object.fromEntries(
			sources().accounts.map(({ id, isCredit }) => [
				id,
				{ amount: isCredit ? '0' : checking, isReversed: false }
			])
		),
		pending: [],
		manual: [],
		decision: '',
		...changes
	};
}

function seenFor(values: AuditFormValues) {
	const now = sources();
	return comparisonSeen(now.month, now.runningTotal, readAudit(values, now).figures);
}
const save = (values: AuditFormValues, seen = seenFor(values)) =>
	saveAudit(context.db, values, seen, TODAY, alex);

describe('getAuditSources', () => {
	it('asks for every account in use except external ones', () => {
		setAccountActive(context.db, accountId('Voyager'), false);
		expect(sources().accounts.map(({ name, isCredit }) => [name, isCredit])).toEqual([
			['Northbank', false],
			['Bluebird', true],
			['Maple', true],
			['Skyline', true],
			['Cashback', true]
		]);
	});

	it('offers recent transactions and older pending ones, but none from later months', () => {
		add('2026-06-01', 'Grocery', 1);
		add('2026-06-02', 'Grocery', 2, { pending: true });
		add('2026-12-31', 'Grocery', 3);
		add('2027-01-01', 'Grocery', 4);
		add(TODAY, 'Grocery', 5);
		add('2027-02-28', 'Grocery', 6);
		add('2027-03-01', 'Grocery', 7, { pending: true });
		expect(sources().candidates.map(({ cents, isExpected }) => [cents, isExpected])).toEqual([
			[-6, true],
			[-5, false],
			[-4, false],
			[-2, true]
		]);
	});

	it('lists each side of a card payment', () => {
		const id = add('2027-02-03', 'CC payments', 80_00, { to: 'Maple' });
		expect(sources().candidates).toMatchObject([
			{ key: `${id}:${accountId('Northbank')}`, cents: -80_00, isCredit: false },
			{ key: `${id}:${accountId('Maple')}`, cents: 80_00, isCredit: true }
		]);
	});
});

describe('saveAudit', () => {
	it('keeps a matching audit without a decision, and changes nothing', () => {
		const id = add('2027-02-03', 'Grocery', 50_00, { pending: true });
		const result = save(typed('1000', { pending: [`${id}:${accountId('Northbank')}`] }));
		expect(result).toMatchObject({ ok: true, newStartCents: null });
		expect(listAudits(context.db)).toMatchObject([
			{
				date: TODAY,
				createdBy: 'Alex',
				newStartCents: null,
				figures: { actualCents: 950_00, runningTotalCents: 950_00, differenceCents: 0 }
			}
		]);
		expect(balance(1_000_00)).toBe(true);
	});

	it('changes the starting balance when accepted, so that the running total matches', () => {
		add('2027-02-03', 'Grocery', 50_00);
		const values = typed('900', {
			manual: [
				{ amount: '25.50', type: 'checking_in' },
				{ amount: '', type: 'credit_charge' },
				{ amount: '10', type: 'credit_charge' }
			],
			decision: 'accept'
		});
		expect(save(values)).toMatchObject({ ok: true, newStartCents: 965_50 });
		const { startCents, addedCents } = getRunningTotalParts(context.db, FEBRUARY);
		expect(startCents! + addedCents).toBe(915_50);
		expect(getMonthStart(context.db, FEBRUARY).auditDate).toBe(TODAY);
		// Entering one by hand replaces it
		saveMonthStart(context.db, { month: FEBRUARY, sizeCents: 5, isBelowZero: false }, alex);
		expect(getMonthStart(context.db, FEBRUARY).auditDate).toBeNull();
		const [audit] = listAudits(context.db);
		// What it said at the time, not what is true since
		expect(audit).toMatchObject({ startCents: 1_000_00, figures: { differenceCents: -34_50 } });
		expect(audit.balances).toHaveLength(6);
		expect(audit.pending.map(({ label, cents }) => [label, cents])).toEqual([
			['Checking: money in', 25_50],
			['Credit card: charge', -10_00]
		]);
	});

	it('leaves the starting balance alone when declined', () => {
		expect(save(typed('900', { decision: 'decline' }))).toMatchObject({
			ok: true,
			newStartCents: null
		});
		expect(balance(1_000_00)).toBe(true);
	});

	it('can set the first starting balance, below zero too', () => {
		context.db.delete(runningTotalStarts).run();
		const values = typed('30', { decision: 'accept' });
		values.balances[accountId('Maple')] = { amount: '100', isReversed: false };
		expect(save(values)).toMatchObject({ ok: true, newStartCents: -70_00 });
		expect(balance(-70_00)).toBe(true);
		expect(listAudits(context.db)[0].figures.differenceCents).toBeNull();
	});

	it('refuses missing or unreadable amounts, and a difference without a decision', () => {
		const northbank = accountId('Northbank');
		for (const amount of ['', '-5', 'lots', '10000000.01']) {
			expect(save(typed(amount))).toHaveProperty(`errors.balances.${northbank}`);
		}
		const manual = [
			{ amount: '5', type: 'checking_in' },
			{ amount: 'x', type: 'checking_in' },
			{ amount: '5', type: 'constructor' }
		];
		const refused = save(typed('1000', { manual }));
		expect(refused).toHaveProperty('errors.manual.1');
		expect(refused).toHaveProperty('errors.manual.2');
		expect(save(typed('900'))).toHaveProperty('errors.decision');
		expect(context.db.select().from(audits).all()).toEqual([]);
		expect(balance(1_000_00)).toBe(true);
	});

	it('refuses to save figures that changed after they were shown', () => {
		const values = typed('900', { decision: 'accept' });
		const seen = seenFor(values);
		add(TODAY, 'Grocery', 5_00);
		expect(save(values, seen)).toEqual({ ok: false, reason: 'changed' });
		expect(context.db.select().from(audits).all()).toEqual([]);
		expect(balance(1_000_00)).toBe(true);
		expect(save(values)).toMatchObject({ ok: true, newStartCents: 905_00 });
	});

	it('refuses when an added transaction has been deleted, even if the running total is the same', () => {
		const id = add('2027-02-03', 'CC payments', 80_00, { to: 'Maple', pending: true });
		const values = typed('1080', { pending: [`${id}:${accountId('Northbank')}`] });
		const seen = seenFor(values);
		context.db.delete(transactions).where(eq(transactions.id, id)).run();
		expect(save({ ...values, decision: 'accept' }, seen)).toEqual({ ok: false, reason: 'changed' });
	});
});

it('deletes an audit with its items, and leaves the starting balance it set', () => {
	const result = save(typed('900', { decision: 'accept' }));
	const id = result.ok ? result.id : 0;
	expect(deleteAudit(context.db, id)).toBe(TODAY);
	expect(deleteAudit(context.db, id)).toBeNull();
	expect(context.db.select().from(auditItems).all()).toEqual([]);
	expect(balance(900_00)).toBe(true);
	expect(save(typed('900'))).toMatchObject({ ok: true, id: id + 1 });
});

it('reads a submitted form as it was typed', () => {
	const form = new FormData();
	for (const [name, value] of [
		['account', '1'],
		['balance-1', ' 12.50'],
		['account', '2'],
		['balance-2', '-3'],
		['reversed-2', 'on'],
		['pending', '4:1'],
		['pending', '5:2'],
		['manualAmount', '7'],
		['manualType', 'credit_back'],
		['manualAmount', '8'],
		['decision', 'accept'],
		['seen', 'x']
	]) {
		form.append(name, value);
	}
	expect(readAuditForm(form)).toEqual({
		values: {
			balances: {
				1: { amount: ' 12.50', isReversed: false },
				2: { amount: '-3', isReversed: true }
			},
			pending: ['4:1', '5:2'],
			manual: [
				{ amount: '7', type: 'credit_back' },
				{ amount: '8', type: '' }
			],
			decision: 'accept'
		},
		seen: 'x'
	});
});
