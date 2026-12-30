// Fills the end-to-end tests' temporary database with the invented household, then starts the app on it.
// The app would otherwise add its own starter set.
import path from 'node:path';
import { setUpDatabase } from '../../src/lib/server/db/setup.ts';
import { TEST_HOUSEHOLD } from '../household.ts';

const { DATA_DIR, E2E_DATA_DIR } = process.env;
if (!DATA_DIR || DATA_DIR !== E2E_DATA_DIR) {
	throw new Error('Start this through Playwright, so that it uses a temporary database');
}
setUpDatabase(path.join(DATA_DIR, 'budget.db'), TEST_HOUSEHOLD).$client.close();
const app = '../../build/index.js';
await import(app);
