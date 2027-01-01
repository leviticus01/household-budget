import { sql, type SQL } from 'drizzle-orm';
import {
	check,
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	unique,
	uniqueIndex,
	type AnySQLiteColumn
} from 'drizzle-orm/sqlite-core';
import type { Frequency } from '../../domain/expected.ts';
import { PAGE_SECTIONS, YEAR_SECTIONS } from '../../domain/page-sections.ts';
import type { ExpenseFigure, HomeScreen, Theme } from '../../domain/preferences.ts';

// Money is integer cents, percentages are integer basis points, and dates are YYYY-MM-DD text.
// SQLite would otherwise store 12.5 in an integer column, so every number has a type check.

const now = sql`(cast(unixepoch('subsec') * 1000 as integer))`;

const isInteger = (column: AnySQLiteColumn): SQL => sql`typeof(${column}) = 'integer'`;
const isBoolean = (column: AnySQLiteColumn): SQL => sql`${column} in (0, 1)`;
const isYear = (column: AnySQLiteColumn): SQL =>
	sql`typeof(${column}) = 'integer' and ${column} between 2000 and 9999`;
const isMonth = (column: AnySQLiteColumn): SQL =>
	sql`typeof(${column}) = 'integer' and ${column} between 1 and 12`;

export const users = sqliteTable('users', {
	id: integer('id').primaryKey(),
	username: text('username').notNull().unique(),
	displayName: text('display_name').notNull(),
	passwordHash: text('password_hash').notNull(),
	createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now),
	/** When they were deleted. The row stays only because shared records name it. */
	deletedAt: integer('deleted_at', { mode: 'timestamp_ms' })
});

export const sessions = sqliteTable(
	'sessions',
	{
		tokenHash: text('token_hash').primaryKey().notNull(),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull()
	},
	(t) => [index('sessions_user_id_idx').on(t.userId)]
);

export const accounts = sqliteTable(
	'accounts',
	{
		/** Never reused, as for transactions. Old forms for balances and transactions send it too. */
		id: integer('id').primaryKey({ autoIncrement: true }),
		name: text('name').notNull(),
		provider: text('provider'),
		/** External accounts are only the other end of a move, and never have a balance. */
		type: text('type', { enum: ['checking', 'savings', 'credit', 'external'] }).notNull(),
		ownerLabel: text('owner_label'),
		active: integer('active', { mode: 'boolean' }).notNull().default(true),
		sortOrder: integer('sort_order').notNull().default(0)
	},
	(t) => [
		check('accounts_type_check', sql`${t.type} in ('checking', 'savings', 'credit', 'external')`),
		check('accounts_active_check', isBoolean(t.active))
	]
);

export const categories = sqliteTable(
	'categories',
	{
		/** Never reused, as for transactions. Old forms for budgets and transactions send it too. */
		id: integer('id').primaryKey({ autoIncrement: true }),
		name: text('name').notNull(),
		/** Decides how its transactions behave; see domain/transactions.ts. */
		kind: text('kind', {
			enum: ['expense', 'income', 'transfer', 'card_payment', 'saving']
		}).notNull(),
		countsTowardTotals: integer('counts_toward_totals', { mode: 'boolean' }).notNull(),
		sortOrder: integer('sort_order').notNull().default(0),
		active: integer('active', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => [
		// The same name can be used once in each kind
		unique('categories_kind_name_unique').on(t.kind, t.name),
		check(
			'categories_kind_check',
			sql`${t.kind} in ('expense', 'income', 'transfer', 'card_payment', 'saving')`
		),
		check('categories_active_check', isBoolean(t.active)),
		check('categories_counts_check', isBoolean(t.countsTowardTotals)),
		check(
			'categories_transfer_never_counts_check',
			sql`${t.kind} not in ('transfer', 'card_payment') or ${t.countsTowardTotals} = 0`
		)
	]
);

/**
 * Where each person keeps each category in their lists. Someone who has never rearranged them has no
 * rows and sees the order in `categories.sort_order`.
 */
export const categoryPositions = sqliteTable(
	'category_positions',
	{
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		categoryId: integer('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'cascade' }),
		position: integer('position').notNull()
	},
	(t) => [
		primaryKey({ columns: [t.userId, t.categoryId] }),
		index('category_positions_category_id_idx').on(t.categoryId),
		check('category_positions_position_check', isInteger(t.position))
	]
);

/**
 * Where each person keeps each card on the month page, and whether it starts open. No rows means the
 * usual order with every card open.
 */
export const pageSections = sqliteTable(
	'page_sections',
	{
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		section: text('section', { enum: PAGE_SECTIONS }).notNull(),
		position: integer('position').notNull(),
		startsOpen: integer('starts_open', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => [
		primaryKey({ columns: [t.userId, t.section] }),
		check('page_sections_position_check', isInteger(t.position)),
		check('page_sections_starts_open_check', isBoolean(t.startsOpen))
	]
);

/**
 * Where each person keeps each card on the year page, and whether it starts open. No rows means the
 * usual order with every card open.
 */
export const yearSections = sqliteTable(
	'year_sections',
	{
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		section: text('section', { enum: YEAR_SECTIONS }).notNull(),
		position: integer('position').notNull(),
		startsOpen: integer('starts_open', { mode: 'boolean' }).notNull().default(true)
	},
	(t) => [
		primaryKey({ columns: [t.userId, t.section] }),
		check('year_sections_position_check', isInteger(t.position)),
		check('year_sections_starts_open_check', isBoolean(t.startsOpen))
	]
);

/** How each person wants the app to look and open. No row means the usual settings. */
export const userPreferences = sqliteTable(
	'user_preferences',
	{
		userId: integer('user_id')
			.primaryKey()
			.references(() => users.id, { onDelete: 'cascade' }),
		// The service checks these three. A check here would mean rebuilding the table for each new choice.
		theme: text('theme').$type<Theme>().notNull(),
		homeScreen: text('home_screen').$type<HomeScreen>().notNull(),
		expenseFigure: text('expense_figure').$type<ExpenseFigure>().notNull().default('left'),
		showCharts: integer('show_charts', { mode: 'boolean' }).notNull().default(true),
		// Was all of advanced mode before 1.3.0
		showExtraStats: integer('show_advanced_stats', { mode: 'boolean' }).notNull(),
		showRearrange: integer('show_rearrange', { mode: 'boolean' }).notNull().default(true),
		showReimbursableSwitch: integer('show_reimbursable_switch', { mode: 'boolean' })
			.notNull()
			.default(true),
		showAddedBy: integer('show_added_by', { mode: 'boolean' }).notNull().default(true),
		countReimbursable: integer('count_reimbursable', { mode: 'boolean' }).notNull().default(true),
		showExpected: integer('show_expected', { mode: 'boolean' }).notNull().default(false)
	},
	(t) => [
		check('user_preferences_charts_check', isBoolean(t.showCharts)),
		check('user_preferences_stats_check', isBoolean(t.showExtraStats)),
		check('user_preferences_rearrange_check', isBoolean(t.showRearrange)),
		check('user_preferences_reimbursable_switch_check', isBoolean(t.showReimbursableSwitch)),
		check('user_preferences_added_by_check', isBoolean(t.showAddedBy)),
		check('user_preferences_reimbursable_check', isBoolean(t.countReimbursable)),
		check('user_preferences_expected_check', isBoolean(t.showExpected))
	]
);

export const budgets = sqliteTable(
	'budgets',
	{
		id: integer('id').primaryKey(),
		year: integer('year').notNull(),
		categoryId: integer('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'cascade' }),
		rule: text('rule', { enum: ['fixed', 'percent_of_income'] }).notNull(),
		amountCents: integer('amount_cents'),
		percentBp: integer('percent_bp')
	},
	(t) => [
		unique('budgets_year_category_unique').on(t.year, t.categoryId),
		index('budgets_category_id_idx').on(t.categoryId),
		check('budgets_year_check', isYear(t.year)),
		// Each rule uses its own field and leaves the other empty
		check(
			'budgets_rule_check',
			sql`(${t.rule} = 'fixed' and ${t.percentBp} is null and typeof(${t.amountCents}) = 'integer' and ${t.amountCents} >= 0) or (${t.rule} = 'percent_of_income' and ${t.amountCents} is null and typeof(${t.percentBp}) = 'integer' and ${t.percentBp} between 0 and 10000)`
		)
	]
);

/** One month's own budget, used instead of the year's. */
export const budgetOverrides = sqliteTable(
	'budget_overrides',
	{
		year: integer('year').notNull(),
		month: integer('month').notNull(),
		categoryId: integer('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'cascade' }),
		amountCents: integer('amount_cents'),
		percentBp: integer('percent_bp')
	},
	(t) => [
		primaryKey({ columns: [t.year, t.month, t.categoryId] }),
		index('budget_overrides_category_id_idx').on(t.categoryId),
		check('budget_overrides_year_check', isYear(t.year)),
		check('budget_overrides_month_check', isMonth(t.month)),
		// Either a set amount or a percent of income, never both
		check(
			'budget_overrides_plan_check',
			sql`(${t.percentBp} is null and typeof(${t.amountCents}) = 'integer' and ${t.amountCents} >= 0) or (${t.amountCents} is null and typeof(${t.percentBp}) = 'integer' and ${t.percentBp} between 0 and 10000)`
		)
	]
);

export const transactions = sqliteTable(
	'transactions',
	{
		/** Never reused: a form left open on a deleted transaction must not save over a later one. */
		id: integer('id').primaryKey({ autoIncrement: true }),
		date: text('date').notNull(),
		/** Positive in the category's normal direction; negative means money back. */
		amountCents: integer('amount_cents').notNull(),
		description: text('description').notNull(),
		categoryId: integer('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'restrict' }),
		accountId: integer('account_id')
			.notNull()
			.references(() => accounts.id, { onDelete: 'restrict' }),
		/** Set only for transfers and card payments, which are one row and never a pair. */
		toAccountId: integer('to_account_id').references(() => accounts.id, { onDelete: 'restrict' }),
		notes: text('notes'),
		reimbursed: integer('reimbursed', { mode: 'boolean' }).notNull().default(false),
		/** A reminder that it hasn't cleared yet. It changes no figure. */
		pending: integer('pending', { mode: 'boolean' }).notNull().default(false),
		createdBy: integer('created_by')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(now)
			.$onUpdate(() => new Date()),
		externalId: text('external_id'),
		source: text('source', { enum: ['manual', 'csv', 'sync'] })
			.notNull()
			.default('manual')
	},
	(t) => [
		index('transactions_date_idx').on(t.date),
		index('transactions_category_date_idx').on(t.categoryId, t.date),
		index('transactions_account_date_idx').on(t.accountId, t.date),
		index('transactions_to_account_date_idx').on(t.toAccountId, t.date),
		uniqueIndex('transactions_account_external_id_unique')
			.on(t.accountId, t.externalId)
			.where(sql`${t.externalId} is not null`),
		// date() turns 2027-02-30 into 2027-03-02, so only real, zero-padded dates match themselves
		check('transactions_date_check', sql`${t.date} is date(${t.date})`),
		check('transactions_amount_check', isInteger(t.amountCents)),
		check(
			'transactions_transfer_check',
			sql`${t.toAccountId} is null or (${t.toAccountId} <> ${t.accountId} and ${t.amountCents} > 0)`
		),
		check('transactions_reimbursed_check', isBoolean(t.reimbursed)),
		check('transactions_pending_check', isBoolean(t.pending)),
		check('transactions_source_check', sql`${t.source} in ('manual', 'csv', 'sync')`)
	]
);

/** Transactions that repeat, shared by the household. See domain/expected.ts for their dates. */
export const expectedTransactions = sqliteTable(
	'expected_transactions',
	{
		/** Never reused, as for transactions: To-Do and the settings form both send it. */
		id: integer('id').primaryKey({ autoIncrement: true }),
		description: text('description').notNull(),
		amountCents: integer('amount_cents').notNull(),
		categoryId: integer('category_id')
			.notNull()
			.references(() => categories.id, { onDelete: 'restrict' }),
		accountId: integer('account_id')
			.notNull()
			.references(() => accounts.id, { onDelete: 'restrict' }),
		toAccountId: integer('to_account_id').references(() => accounts.id, { onDelete: 'restrict' }),
		// The service checks it. A check here would mean rebuilding the table for each new choice.
		frequency: text('frequency').$type<Frequency>().notNull(),
		firstDate: text('first_date').notNull(),
		secondDay: integer('second_day'),
		endDate: text('end_date'),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(now)
			.$onUpdate(() => new Date())
	},
	(t) => [
		index('expected_transactions_category_id_idx').on(t.categoryId),
		index('expected_transactions_account_id_idx').on(t.accountId),
		index('expected_transactions_to_account_id_idx').on(t.toAccountId),
		check(
			'expected_transactions_amount_check',
			sql`${isInteger(t.amountCents)} and ${t.amountCents} > 0`
		),
		check('expected_transactions_first_date_check', sql`${t.firstDate} is date(${t.firstDate})`),
		check('expected_transactions_end_date_check', sql`${t.endDate} is date(${t.endDate})`),
		check(
			'expected_transactions_second_day_check',
			sql`(${t.frequency} = 'twice_monthly') = (${t.secondDay} is not null) and (${t.secondDay} is null or (${isInteger(t.secondDay)} and ${t.secondDay} between 1 and 31))`
		),
		check(
			'expected_transactions_accounts_check',
			sql`${t.toAccountId} is null or ${t.toAccountId} <> ${t.accountId}`
		)
	]
);

/**
 * The dates of an expected transaction that have been dealt with. Deleting the transaction it was
 * entered as removes the row, which opens the date again.
 */
export const expectedOutcomes = sqliteTable(
	'expected_outcomes',
	{
		expectedId: integer('expected_id')
			.notNull()
			.references(() => expectedTransactions.id, { onDelete: 'cascade' }),
		date: text('date').notNull(),
		/** What it was entered as, or null when it was discarded. */
		transactionId: integer('transaction_id')
			.unique()
			.references(() => transactions.id, { onDelete: 'cascade' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now)
	},
	(t) => [
		primaryKey({ columns: [t.expectedId, t.date] }),
		check('expected_outcomes_date_check', sql`${t.date} is date(${t.date})`)
	]
);

/**
 * What the running total starts from in a month. Shared by the household. A month without a row
 * starts from the previous month's running total.
 */
export const runningTotalStarts = sqliteTable(
	'running_total_starts',
	{
		year: integer('year').notNull(),
		month: integer('month').notNull(),
		balanceCents: integer('balance_cents').notNull(),
		/** The day an audit set it, or null when it was entered by hand. */
		auditDate: text('audit_date'),
		updatedBy: integer('updated_by')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(now)
			.$onUpdate(() => new Date())
	},
	(t) => [
		primaryKey({ columns: [t.year, t.month] }),
		check('running_total_starts_year_check', isYear(t.year)),
		check('running_total_starts_month_check', isMonth(t.month)),
		check('running_total_starts_balance_check', isInteger(t.balanceCents)),
		check('running_total_starts_audit_date_check', sql`${t.auditDate} is date(${t.auditDate})`)
	]
);

/**
 * A finished check of the running total against the real accounts. It holds copies of everything it
 * compared, so later changes to transactions and accounts never alter it.
 */
export const audits = sqliteTable(
	'audits',
	{
		/** Never reused: a page left open on a deleted audit must not delete a later one. */
		id: integer('id').primaryKey({ autoIncrement: true }),
		/** The day it was done. Its month is the one whose running total was checked. */
		date: text('date').notNull(),
		/** The month's starting balance at the time, or null when none had been entered. */
		startCents: integer('start_cents'),
		/** What the month had added to it by then. */
		addedCents: integer('added_cents').notNull(),
		/** The starting balance it was changed to, or null when it was left alone. */
		newStartCents: integer('new_start_cents'),
		createdBy: integer('created_by')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		createdAt: integer('created_at', { mode: 'timestamp_ms' }).notNull().default(now)
	},
	(t) => [
		check('audits_date_check', sql`${t.date} is date(${t.date})`),
		check('audits_start_check', sql`${t.startCents} is null or ${isInteger(t.startCents)}`),
		check('audits_added_check', isInteger(t.addedCents)),
		check(
			'audits_new_start_check',
			sql`${t.newStartCents} is null or ${isInteger(t.newStartCents)}`
		)
	]
);

/** The account balances and pending amounts an audit added up, in the order they were shown. */
export const auditItems = sqliteTable(
	'audit_items',
	{
		auditId: integer('audit_id')
			.notNull()
			.references(() => audits.id, { onDelete: 'cascade' }),
		position: integer('position').notNull(),
		type: text('type', { enum: ['balance', 'pending'] }).notNull(),
		isCredit: integer('is_credit', { mode: 'boolean' }).notNull(),
		/** The account's name, or the transaction's description. */
		label: text('label').notNull(),
		/** The transaction's date and account. Null for balances and typed amounts. */
		detail: text('detail'),
		/** What it adds to the money available, so card debt is negative. */
		amountCents: integer('amount_cents').notNull()
	},
	(t) => [
		primaryKey({ columns: [t.auditId, t.position] }),
		check('audit_items_position_check', isInteger(t.position)),
		check('audit_items_type_check', sql`${t.type} in ('balance', 'pending')`),
		check('audit_items_credit_check', isBoolean(t.isCredit)),
		check('audit_items_amount_check', isInteger(t.amountCents))
	]
);

/**
 * Balances once entered for each account. Nothing shows or changes them any more; they are kept in
 * case they are wanted again.
 */
export const startingBalances = sqliteTable(
	'starting_balances',
	{
		accountId: integer('account_id')
			.notNull()
			.references(() => accounts.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		month: integer('month').notNull(),
		/** Credit card debt is negative. */
		balanceCents: integer('balance_cents').notNull(),
		note: text('note'),
		updatedBy: integer('updated_by')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.notNull()
			.default(now)
			.$onUpdate(() => new Date())
	},
	(t) => [
		primaryKey({ columns: [t.accountId, t.year, t.month] }),
		check('starting_balances_year_check', isYear(t.year)),
		check('starting_balances_month_check', isMonth(t.month)),
		check('starting_balances_balance_check', isInteger(t.balanceCents))
	]
);
