// Deletes a user. Their name stays on shared records they entered. Run with: npm run user:delete
import {
	deleteUser,
	hasRecords,
	listUsers,
	normalizeUsername
} from '../src/lib/server/auth/users.ts';
import { openExistingDatabase } from '../src/lib/server/db/setup.ts';
import { databaseFile, readDataDir } from '../src/lib/server/settings.ts';
import { command } from './command.ts';
import { openPrompts } from './prompts.ts';

const CANCELLED = 'Cancelled. No user was deleted.';
const LAST_USER = `This is the only person who can sign in. Add someone else first, with: ${command('user:create')}`;

try {
	const file = databaseFile(readDataDir(process.env.DATA_DIR));
	const db = openExistingDatabase(file);
	const { ask, close } = openPrompts(CANCELLED);
	try {
		console.log(`Deleting a user from ${file}`);

		const username = normalizeUsername(await ask('Username: '));
		const missing = `There is no user "${username}". See them all with: ${command('user:list')}`;
		const users = listUsers(db);
		const user = users.find((user) => user.username === username);
		if (!user) throw new Error(missing);
		if (users.length === 1) throw new Error(LAST_USER);

		console.log(`This signs ${user.displayName} out and deletes their preferences for good.`);
		if (hasRecords(user)) {
			console.log(
				`Everything they entered stays, under their name (transactions: ${user.transactions}, ` +
					`starting balances: ${user.startingBalances}, audits: ${user.audits}).`
			);
			console.log('There is no undo. If you have no recent backup, stop and make one first.');
			const answer = await ask(`Type the username again to delete "${username}": `);
			if (normalizeUsername(answer) !== username) throw new Error(CANCELLED);
		} else {
			const answer = await ask(`Type "yes" to delete "${username}": `);
			if (answer.trim().toLowerCase() !== 'yes') throw new Error(CANCELLED);
		}

		// Checks again, because something may have changed in the meantime
		const result = await deleteUser(db, username);
		if (!result.ok) throw new Error(result.reason === 'last_user' ? LAST_USER : missing);
		console.log(`Deleted ${result.displayName}, who signed in as "${username}".`);
	} finally {
		close();
		db.$client.close();
	}
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
