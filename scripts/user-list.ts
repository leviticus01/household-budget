// Lists the users who can sign in. Run with: npm run user:list
import { listDeletedUsers, listUsers } from '../src/lib/server/auth/users.ts';
import { openExistingDatabase } from '../src/lib/server/db/setup.ts';
import { databaseFile, readDataDir, readTimeZone } from '../src/lib/server/settings.ts';
import { command } from './command.ts';

try {
	const file = databaseFile(readDataDir(process.env.DATA_DIR));
	const day = new Intl.DateTimeFormat('en-CA', {
		timeZone: readTimeZone(process.env.TZ),
		dateStyle: 'short'
	});
	const db = openExistingDatabase(file);
	try {
		const users = listUsers(db);
		console.log(`Users in ${file}`);
		if (users.length === 0) {
			console.log(`None yet. Add one with: ${command('user:create')}`);
		} else {
			const rows = [
				['Username', 'Display name', 'Created', 'Transactions', 'Starting balances', 'Audits'],
				...users.map((user) => [
					user.username,
					user.displayName,
					day.format(user.createdAt),
					String(user.transactions),
					String(user.startingBalances),
					String(user.audits)
				])
			];
			const widths = rows[0].map((_, i) => Math.max(...rows.map((row) => row[i].length)));
			for (const row of rows) {
				console.log(
					row
						.map((cell, i) => cell.padEnd(widths[i]))
						.join('  ')
						.trimEnd()
				);
			}
		}
		const deleted = listDeletedUsers(db);
		if (deleted.length > 0) {
			const people = deleted.map((user) => `${user.displayName} (${day.format(user.deletedAt)})`);
			console.log(`Deleted, but still named by what they entered: ${people.join(', ')}`);
		}
	} finally {
		db.$client.close();
	}
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
