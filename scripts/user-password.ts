// Sets a new password for someone who forgot theirs. Run with: npm run user:password
import { resetPassword } from '../src/lib/server/auth/change-password.ts';
import { passwordProblem } from '../src/lib/server/auth/passwords.ts';
import { findUser, normalizeUsername } from '../src/lib/server/auth/users.ts';
import { openExistingDatabase } from '../src/lib/server/db/setup.ts';
import { databaseFile, readDataDir } from '../src/lib/server/settings.ts';
import { command } from './command.ts';
import { openPrompts } from './prompts.ts';

try {
	const file = databaseFile(readDataDir(process.env.DATA_DIR));
	const db = openExistingDatabase(file);
	const { ask, close } = openPrompts('Cancelled. No password was changed.');
	try {
		console.log(`Changing a password in ${file}`);

		const username = normalizeUsername(await ask('Username: '));
		const missing = `There is no user "${username}". See them all with: ${command('user:list')}`;
		if (!findUser(db, username)) throw new Error(missing);

		const password = await ask('New password (hidden): ', { hide: true });
		const weakness = passwordProblem(password);
		if (weakness) throw new Error(weakness);
		if ((await ask('New password again: ', { hide: true })) !== password) {
			throw new Error("The passwords don't match. No password was changed.");
		}

		const displayName = await resetPassword(db, username, password);
		if (displayName === null) throw new Error(missing);
		console.log(`Changed the password for ${displayName}, and signed them out everywhere.`);
	} finally {
		close();
		db.$client.close();
	}
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
