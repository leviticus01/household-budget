import { redirect } from '@sveltejs/kit';
import { TZ } from '$app/env/private';
import { todayIn } from '#lib/domain/dates.ts';
import { countsReimbursable } from '#lib/domain/preferences.ts';
import { db } from '#lib/server/db/index.ts';
import { transactionsCsv } from '#lib/server/export/transactions.ts';
import { getPreferences } from '#lib/server/services/preferences.ts';
import { readSearch } from '#lib/server/transaction-filters.ts';
import type { RequestHandler } from './$types';

/** Downloads what Search finds with the same address. */
export const GET: RequestHandler = ({ url, locals }) => {
	if (!locals.user) redirect(303, '/login');
	const { filters } = readSearch(url.searchParams);
	const csv = transactionsCsv(db, filters, countsReimbursable(getPreferences(db, locals.user.id)));
	return new Response(csv, {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="transactions-${todayIn(TZ)}.csv"`
		}
	});
};
