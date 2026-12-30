// Replaces the development data with a copy of a real backup. Run with: npm run dev:load
// It uses the newest in ~/Documents/BudgetWebappBackups, or the file named after `--`.
import { homedir } from 'node:os';
import path from 'node:path';
import { loadDevDatabase, newestBackup } from '../src/lib/server/db/load-dev.ts';
import { databaseFile } from '../src/lib/server/settings.ts';

// Fixed, like the folder in vite.config.ts, so this can never replace the real database
const DEV_FILE = databaseFile('./data/dev');

try {
	const backup = process.argv[2]
		? path.resolve(process.argv[2])
		: newestBackup(path.join(homedir(), 'Documents', 'BudgetWebappBackups'));
	const transactions = await loadDevDatabase(backup, DEV_FILE);
	console.log(`Loaded ${transactions} transactions from ${backup}`);
	console.log('Start with npm run dev, and sign in as you do on the server.');
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
