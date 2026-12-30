import { and, asc, desc, eq, gte, lte, or } from 'drizzle-orm';
import {
	comparisonSeen,
	needsDecision,
	readAudit,
	type AuditErrors,
	type AuditFormValues
} from '../../audit-form.ts';
import { auditFigures, MANUAL_TYPES, pendingSides } from '../../domain/audit.ts';
import { addMonths, formatDay, monthBounds, monthText, parseDate } from '../../domain/dates.ts';
import type { Db } from '../db/connection.ts';
import { auditItems, audits, categories, transactions, users } from '../db/schema.ts';
import { listAccounts } from './accounts.ts';
import { getRunningTotalParts, saveMonthStart } from './running-total.ts';

/** Everything a new audit needs: the accounts to look up, and what might be pending in them. */
export function getAuditSources(db: Db, today: string) {
	const period = parseDate(today);
	const accounts = listAccounts(db)
		.filter((account) => account.active && account.type !== 'external')
		.map(({ id, name, type }) => ({ id, name, type, isCredit: type === 'credit' }));

	// Later months aren't in this month's running total, so nothing in them can explain a difference
	const rows = db
		.select({ transaction: transactions, kind: categories.kind })
		.from(transactions)
		.innerJoin(categories, eq(categories.id, transactions.categoryId))
		.where(
			and(
				lte(transactions.date, monthBounds(period).last),
				or(
					eq(transactions.pending, true),
					gte(transactions.date, monthBounds(addMonths(period, -1)).first)
				)
			)
		)
		.orderBy(desc(transactions.date), desc(transactions.id))
		.all();
	const candidates = rows.flatMap(({ transaction, kind }) =>
		pendingSides(transaction, kind, accounts).map(({ account, isCredit, cents }) => ({
			/** A move between two accounts is listed for each, because only one may be waiting. */
			key: `${transaction.id}:${account.id}`,
			description: transaction.description,
			detail: `${formatDay(transaction.date)} · ${account.name}`,
			isCredit,
			cents,
			/** Marked pending, or dated after today, so the bank can't have it yet. */
			isExpected: transaction.pending || transaction.date > today
		}))
	);
	return {
		month: monthText(period),
		accounts,
		candidates,
		runningTotal: getRunningTotalParts(db, period)
	};
}

export type SaveAuditResult =
	| { ok: true; id: number; newStartCents: number | null }
	| { ok: false; reason: 'invalid'; errors: AuditErrors }
	/** The figures are no longer the ones that were shown. */
	| { ok: false; reason: 'changed' };

/** Keeps a finished audit and, if it was accepted, changes the month's starting balance with it. */
export function saveAudit(
	db: Db,
	values: AuditFormValues,
	seen: string,
	today: string,
	userId: number
): SaveAuditResult {
	return db.transaction(
		(tx): SaveAuditResult => {
			const sources = getAuditSources(db, today);
			const { month, runningTotal } = sources;
			const { balances, added, manual, errors, figures } = readAudit(values, sources);
			if (!figures) return { ok: false, reason: 'invalid', errors };

			const isAccepted = values.decision === 'accept';
			if (needsDecision(figures) && !isAccepted && values.decision !== 'decline') {
				return { ok: false, reason: 'invalid', errors: { decision: 'Choose one of these.' } };
			}
			if (seen !== comparisonSeen(month, runningTotal, figures)) {
				return { ok: false, reason: 'changed' };
			}

			const newStartCents =
				isAccepted && needsDecision(figures) ? figures.suggestedStartCents : null;
			if (newStartCents !== null) {
				const saved = saveMonthStart(
					db,
					{
						month: parseDate(today),
						sizeCents: Math.abs(newStartCents),
						isBelowZero: newStartCents < 0
					},
					userId,
					today
				);
				// Nothing has been written yet, so nothing needs undoing
				if (!saved.ok) {
					const decision = 'That starting balance is too large to save.';
					return { ok: false, reason: 'invalid', errors: { decision } };
				}
			}

			const { id } = tx
				.insert(audits)
				.values({ date: today, ...runningTotal, newStartCents, createdBy: userId })
				.returning({ id: audits.id })
				.get();
			const names = new Map(sources.accounts.map((account) => [account.id, account.name]));
			const items = [
				...balances.map(({ accountId, isCredit, cents }) => ({
					type: 'balance' as const,
					isCredit,
					label: names.get(accountId)!,
					detail: null,
					amountCents: cents
				})),
				...added.map(({ description, detail, isCredit, cents }) => ({
					type: 'pending' as const,
					isCredit,
					label: description,
					detail,
					amountCents: cents
				})),
				...manual.map(({ type, isCredit, cents }) => ({
					type: 'pending' as const,
					isCredit,
					label: MANUAL_TYPES[type].label,
					detail: null,
					amountCents: cents
				}))
			];
			if (items.length > 0) {
				tx.insert(auditItems)
					.values(items.map((item, position) => ({ ...item, auditId: id, position })))
					.run();
			}
			return { ok: true, id, newStartCents };
		},
		{ behavior: 'immediate' }
	);
}

/** Every saved audit, newest first, with its figures worked out again from what it kept. */
export function listAudits(db: Db) {
	const items = Map.groupBy(
		db.select().from(auditItems).orderBy(asc(auditItems.position)).all(),
		(item) => item.auditId
	);
	return db
		.select({
			id: audits.id,
			date: audits.date,
			startCents: audits.startCents,
			addedCents: audits.addedCents,
			newStartCents: audits.newStartCents,
			createdBy: users.displayName
		})
		.from(audits)
		.innerJoin(users, eq(users.id, audits.createdBy))
		.orderBy(desc(audits.id))
		.all()
		.map((audit) => {
			const own = (items.get(audit.id) ?? []).map(
				({ position, type, isCredit, label, detail, amountCents }) => ({
					position,
					type,
					isCredit,
					label,
					detail,
					cents: amountCents
				})
			);
			const balances = own.filter((item) => item.type === 'balance');
			const pending = own.filter((item) => item.type === 'pending');
			return { ...audit, balances, pending, figures: auditFigures(balances, pending, audit) };
		});
}

/** Deletes a saved audit and returns its date, or null if it was already gone. */
export function deleteAudit(db: Db, id: number): string | null {
	const deleted = db.delete(audits).where(eq(audits.id, id)).returning({ date: audits.date }).get();
	return deleted?.date ?? null;
}
