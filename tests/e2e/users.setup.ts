import { expect, test as setup } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { alex, drew, jo, kim, lee, max, pat, robin, sam } from './users.ts';

function runScript(script: string, answers: string[] = []) {
	const dataDir = process.env.E2E_DATA_DIR;
	if (!dataDir) throw new Error('E2E_DATA_DIR is not set, so this would use the real database');
	return spawnSync('npm', ['run', script], {
		env: { ...process.env, DATA_DIR: dataDir },
		input: answers.map((answer) => `${answer}\n`).join(''),
		encoding: 'utf8'
	});
}

const runUserCreate = (answers: string[]) => runScript('user:create', answers);

for (const user of [alex, sam, kim, lee, robin, drew, jo, pat, max]) {
	setup(`user:create adds ${user.displayName}`, () => {
		const { username, displayName, password } = user;
		const result = runUserCreate([username, displayName, password, password]);
		expect(result.stderr).not.toContain('Error');
		expect(result.stdout).toContain(`Created ${displayName}`);
		expect(result.stdout).not.toContain(password);
		expect(result.status).toBe(0);
	});
}

setup('user:create refuses mismatched passwords and a taken username', () => {
	const result = runUserCreate(['nobody-else', 'Name', 'password-one', 'password-two']);
	expect(result.stderr).toContain("don't match");
	expect(result.status).toBe(1);

	const taken = runUserCreate([alex.username]);
	expect(taken.stderr).toContain('already taken');
	expect(taken.status).toBe(1);
});

setup('user:list and user:delete show and remove a user', () => {
	const username = 'short-lived';
	const password = 'a long password';
	expect(runUserCreate([username, 'Short Lived', password, password]).status).toBe(0);

	const listed = runScript('user:list');
	expect(listed.stdout).toContain(username);
	expect(listed.stdout).not.toContain('argon2');
	expect(listed.status).toBe(0);

	const kept = runScript('user:delete', [username, 'no']);
	expect(kept.stderr).toContain('No user was deleted');
	expect(kept.status).toBe(1);
	expect(runScript('user:list').stdout).toContain(username);

	const deleted = runScript('user:delete', [username, 'yes']);
	expect(deleted.stdout).toContain('Deleted Short Lived');
	expect(deleted.status).toBe(0);
	expect(runScript('user:list').stdout).not.toContain(username);

	const missing = runScript('user:delete', [username]);
	expect(missing.stderr).toContain('no user');
	expect(missing.status).toBe(1);
});
