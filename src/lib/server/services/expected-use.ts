import { eq, or } from 'drizzle-orm';
import type { Db } from '../db/connection.ts';
import { expectedTransactions } from '../db/schema.ts';

// Apart from expected.ts, which needs the accounts and categories services that use this

/** Whether anything on the list uses a category, or an account in either column. */
export function isExpectedToUse(
	db: Db,
	{ categoryId, accountId }: { categoryId?: number; accountId?: number }
): boolean {
	const { categoryId: category, accountId: from, toAccountId: to } = expectedTransactions;
	const uses =
		categoryId !== undefined
			? eq(category, categoryId)
			: or(eq(from, accountId ?? 0), eq(to, accountId ?? 0));
	return db.select().from(expectedTransactions).where(uses).limit(1).get() !== undefined;
}
