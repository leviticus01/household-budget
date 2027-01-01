// Runs the end-to-end tests faster, with: npm run test:e2e
// It builds the app once, then runs each group at the same time as the others, on its own server
// and its own temporary database. `npx playwright test` runs the same tests one group after another.
import { spawn } from 'node:child_process';

const GROUPS = [
	{ name: 'phone', port: 4181, workers: 4 },
	{ name: 'settings', port: 4182, workers: 2 },
	{ name: 'audits', port: 4183, workers: 1 },
	{ name: 'expected', port: 4184, workers: 1 },
	{ name: 'desktop', port: 4185, workers: 2 }
];

function run(command: string, args: string[], env: NodeJS.ProcessEnv = {}) {
	return new Promise<{ ok: boolean; output: string }>((resolve) => {
		// Each group makes its own database, so none may be handed one to share
		const child = spawn(command, args, {
			env: { ...process.env, E2E_DATA_DIR: undefined, ...env }
		});
		let output = '';
		child.stdout.on('data', (data) => (output += data));
		child.stderr.on('data', (data) => (output += data));
		child.on('error', (error) => resolve({ ok: false, output: String(error) }));
		child.on('close', (code) => resolve({ ok: code === 0, output }));
	});
}

const build = await run('npm', ['run', 'build']);
if (!build.ok) {
	console.error(build.output);
	process.exit(1);
}

const results = await Promise.all(
	GROUPS.map(async ({ name, port, workers }) => {
		const { ok, output } = await run('npx', ['playwright', 'test', `--workers=${workers}`], {
			E2E_GROUP: name,
			E2E_PORT: String(port)
		});
		// Printed when the group ends, so that the groups don't mix
		console.log(`\n=== ${name}: ${ok ? 'passed' : 'FAILED'} ===\n${output}`);
		return ok;
	})
);
process.exit(results.every(Boolean) ? 0 : 1);
