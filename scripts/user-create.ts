// Creates a user who can sign in. Run with: npm run user:create
import { passwordProblem } from '../src/lib/server/auth/passwords.ts';
import {
	createUser,
	findUser,
	normalizeUsername,
	usernameProblem
} from '../src/lib/server/auth/users.ts';
import { setUpDatabase } from '../src/lib/server/db/setup.ts';
import { databaseFile, readDataDir } from '../src/lib/server/settings.ts';
import { openPrompts } from './prompts.ts';

const file = databaseFile(readDataDir(process.env.DATA_DIR));
const db = setUpDatabase(file);
const { ask, close } = openPrompts('Cancelled. No user was created.');

try {
	console.log(`Adding a user to ${file}`);

	const username = normalizeUsername(await ask('Username: '));
	const problem = usernameProblem(username);
	if (problem) throw new Error(problem);
	if (findUser(db, username)) throw new Error(`The username "${username}" is already taken.`);

	const displayName = (await ask('Display name: ')).trim();
	if (!displayName) throw new Error('The display name is required.');

	const password = await ask('Password (hidden): ', { hide: true });
	const weakness = passwordProblem(password);
	if (weakness) throw new Error(weakness);
	if ((await ask('Password again: ', { hide: true })) !== password) {
		throw new Error("The passwords don't match. No user was created.");
	}

	await createUser(db, { username, displayName, password });
	console.log(`Created ${displayName}, who signs in as "${username}".`);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
} finally {
	close();
	db.$client.close();
}
