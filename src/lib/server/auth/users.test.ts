import { eq, getTableName } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
	accounts,
	audits,
	categories,
	categoryPositions,
	pageSections,
	runningTotalStarts,
	startingBalances,
	transactions,
	userPreferences,
	users,
	yearSections
} from '../db/schema.ts';
import { LoginLimit } from './login-limit.ts';
import { verifyPassword } from './passwords.ts';
import { useTestDatabase } from '../test-db.ts';
import { createSession, renewSession } from './sessions.ts';
import { signIn } from './sign-in.ts';
import {
	createUser,
	deleteUser,
	findUser,
	listDeletedUsers,
	listUsers,
	PERSONAL_TABLES
} from './users.ts';

const context = useTestDatabase();
const sam = { username: 'sam', displayName: 'Sam', password: 'correct horse' };

describe('createUser', () => {
	it('stores a hash instead of the password', async () => {
		const id = await createUser(context.db, sam);
		const user = findUser(context.db, 'sam');
		expect(user).toMatchObject({ id, username: 'sam', displayName: 'Sam' });
		expect(JSON.stringify(user)).not.toContain(sam.password);
		expect(await verifyPassword(user!.passwordHash, sam.password)).toBe(true);
	});

	it('ignores case and surrounding spaces in usernames', async () => {
		await createUser(context.db, { ...sam, username: ' Sam ' });
		expect(findUser(context.db, 'SAM')?.username).toBe('sam');
		await expect(createUser(context.db, { ...sam, username: 'SAM' })).rejects.toThrow('taken');
	});

	it.each([
		['an empty username', { username: ' ' }, 'username is required'],
		['a username with a space', { username: 'sam t' }, 'spaces'],
		['a very long username', { username: 'x'.repeat(51) }, 'longer than 50'],
		['an empty display name', { displayName: ' ' }, 'display name is required'],
		['a short password', { password: '1234567' }, 'at least 8']
	])('refuses %s', async (_, change, message) => {
		await expect(createUser(context.db, { ...sam, ...change })).rejects.toThrow(message);
		expect(context.db.select().from(users).all()).toEqual([]);
	});
});

function addTransaction(createdBy: number) {
	const category = context.db.select().from(categories).limit(1).get()!;
	const account = context.db.select().from(accounts).limit(1).get()!;
	context.db
		.insert(transactions)
		.values({
			date: '2027-01-05',
			amountCents: 100,
			description: 'Test',
			categoryId: category.id,
			accountId: account.id,
			createdBy
		})
		.run();
}

function addMonthStart(updatedBy: number) {
	context.db
		.insert(runningTotalStarts)
		.values({ year: 2027, month: 1, balanceCents: 100, updatedBy })
		.run();
}

function addAudit(createdBy: number) {
	context.db.insert(audits).values({ date: '2027-01-05', addedCents: 0, createdBy }).run();
}

function addStartingBalance(updatedBy: number) {
	const account = context.db.select().from(accounts).limit(1).get()!;
	context.db
		.insert(startingBalances)
		.values({ accountId: account.id, year: 2027, month: 1, balanceCents: 100, updatedBy })
		.run();
}

describe('listUsers', () => {
	it('lists users with what they have entered, and no password hash', async () => {
		expect(listUsers(context.db)).toEqual([]);
		const samId = await createUser(context.db, sam);
		const kimId = await createUser(context.db, { ...sam, username: 'kim', displayName: 'Kim' });
		addTransaction(samId);
		addTransaction(samId);
		addStartingBalance(kimId);

		const createdAt = expect.any(Date) as Date;
		expect(listUsers(context.db)).toEqual([
			{
				id: samId,
				username: 'sam',
				displayName: 'Sam',
				createdAt,
				transactions: 2,
				startingBalances: 0,
				audits: 0
			},
			{
				id: kimId,
				username: 'kim',
				displayName: 'Kim',
				createdAt,
				transactions: 0,
				startingBalances: 1,
				audits: 0
			}
		]);
	});
});

describe('deleteUser', () => {
	const kim = { ...sam, username: 'kim', displayName: 'Kim' };
	const none = { transactions: 0, startingBalances: 0, audits: 0 };

	/** One row in every table that belongs to a single person. */
	function addPersonalRows(userId: number) {
		const category = context.db.select().from(categories).limit(1).get()!;
		createSession(context.db, 'secret', userId, new Date());
		context.db
			.insert(userPreferences)
			.values({ userId, theme: 'dark', homeScreen: 'year', showExtraStats: true })
			.run();
		context.db
			.insert(categoryPositions)
			.values({ userId, categoryId: category.id, position: 1 })
			.run();
		context.db.insert(pageSections).values({ userId, section: 'other', position: 1 }).run();
		context.db.insert(yearSections).values({ userId, section: 'chart', position: 1 }).run();
	}
	const owners = () =>
		PERSONAL_TABLES.map((table) =>
			context.db
				.select({ userId: table.userId })
				.from(table)
				.all()
				.map((row) => row.userId)
		);
	const onlyFrom = (userId: number) => PERSONAL_TABLES.map(() => [userId]);

	it('knows every table that belongs to a single person', () => {
		const personal = context.db.$client
			.prepare(
				`select m.name from sqlite_master m, pragma_foreign_key_list(m.name) f
				where m.type = 'table' and f."table" = 'users' and f.on_delete = 'CASCADE' order by 1`
			)
			.pluck()
			.all();
		expect(PERSONAL_TABLES.map((table) => getTableName(table)).sort()).toEqual(personal);
	});

	it('removes someone no record names completely', async () => {
		const samId = await createUser(context.db, sam);
		const kimId = await createUser(context.db, kim);
		addPersonalRows(samId);
		addPersonalRows(kimId);

		expect(await deleteUser(context.db, ' SAM ')).toEqual({
			ok: true,
			displayName: 'Sam',
			...none
		});
		const left = context.db.select({ id: users.id }).from(users).all();
		expect(left).toEqual([{ id: kimId }]);
		expect(listDeletedUsers(context.db)).toEqual([]);
		expect(owners()).toEqual(onlyFrom(kimId));
	});

	it.each([
		['a transaction', addTransaction, { ...none, transactions: 1 }],
		['a starting balance', addMonthStart, { ...none, startingBalances: 1 }],
		['an old account balance', addStartingBalance, { ...none, startingBalances: 1 }],
		['an audit', addAudit, { ...none, audits: 1 }]
	])('keeps the name of someone who entered %s, and the record', async (_, addRecord, records) => {
		const samId = await createUser(context.db, sam);
		const kimId = await createUser(context.db, kim);
		addPersonalRows(samId);
		addPersonalRows(kimId);
		addRecord(samId);
		const shared = () =>
			[transactions, runningTotalStarts, startingBalances, audits].map((table) =>
				context.db.select().from(table).all()
			);
		const before = shared();
		const kimBefore = findUser(context.db, 'kim');
		const now = new Date('2027-02-01T12:00:00Z');

		expect(await deleteUser(context.db, 'sam', now)).toEqual({
			ok: true,
			displayName: 'Sam',
			...records
		});

		expect(shared()).toEqual(before);
		expect(owners()).toEqual(onlyFrom(kimId));
		expect(findUser(context.db, 'kim')).toEqual(kimBefore);
		expect(listUsers(context.db).map((user) => user.id)).toEqual([kimId]);
		expect(listDeletedUsers(context.db)).toEqual([{ displayName: 'Sam', deletedAt: now }]);
	});

	it('leaves no way to sign in, even for a session started at that moment', async () => {
		const samId = await createUser(context.db, sam);
		await createUser(context.db, kim);
		addTransaction(samId);
		await deleteUser(context.db, 'sam');

		const signInAs = (username: string) =>
			signIn(
				{ db: context.db, limit: new LoginLimit(), secret: 'secret' },
				{ username, password: sam.password, address: '192.168.1.20' }
			);
		for (const username of ['sam', `deleted user ${samId}`]) {
			expect(await signInAs(username)).toEqual({ ok: false, blockedUntil: null });
			expect(findUser(context.db, username)).toBeUndefined();
			expect(await deleteUser(context.db, username)).toMatchObject({ reason: 'not_found' });
		}
		const { passwordHash } = context.db.select().from(users).where(eq(users.id, samId)).get()!;
		expect(await verifyPassword(passwordHash, sam.password)).toBe(false);

		const now = new Date();
		const { token } = createSession(context.db, 'secret', samId, now);
		expect(renewSession(context.db, 'secret', token, now)).toBeNull();
	});

	it('frees the username for a new person, who starts with nothing', async () => {
		const samId = await createUser(context.db, sam);
		await createUser(context.db, kim);
		addPersonalRows(samId);
		addTransaction(samId);
		await deleteUser(context.db, 'sam');

		const newId = await createUser(context.db, { ...sam, displayName: 'New Sam' });
		expect(newId).not.toBe(samId);
		expect(listUsers(context.db).find((user) => user.id === newId)).toMatchObject({
			displayName: 'New Sam',
			...none
		});
		expect(owners().flat()).not.toContain(newId);
	});

	it('refuses the last person who can sign in', async () => {
		addTransaction(await createUser(context.db, sam));
		await createUser(context.db, kim);
		await deleteUser(context.db, 'sam');
		expect(await deleteUser(context.db, 'kim')).toEqual({ ok: false, reason: 'last_user' });
		expect(findUser(context.db, 'kim')).toBeDefined();
	});

	it('reports an unknown username', async () => {
		expect(await deleteUser(context.db, 'nobody')).toEqual({ ok: false, reason: 'not_found' });
	});
});
