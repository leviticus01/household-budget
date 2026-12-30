import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (file: string) => readFileSync(file, 'utf8');

it('has the same version in package.json, package-lock.json and the changelog', () => {
	const { version } = JSON.parse(read('package.json')) as { version: string };
	const lock = JSON.parse(read('package-lock.json')) as { version: string };
	const [, newest] = /^## (\S+)/m.exec(read('CHANGELOG.md')) ?? [];
	expect(version).toMatch(/^\d+\.\d+\.\d+$/);
	expect(lock.version).toBe(version);
	expect(newest).toBe(version);
});
