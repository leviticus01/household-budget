import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { readReleases } from './release-notes.ts';

it('reads each version with its groups, and leaves out what is for installing it', () => {
	const changelog = `# Changelog

What changed. **Changes the database** means: back up.

- **Major:** by hand.

## 1.1.0 (2027-01-05)

**Changes the database** (migration \`0020\`).

**To update from 1.x:** set something.

### Added

- Tap **More**, then see [the plan](plan.md).
- Another.

### Fixed

- A bug.

## 1.0.0 (2026-12-31)

The first one.
`;
	const plain = (text: string) => [{ text, isBold: false }];
	expect(readReleases(changelog)).toEqual([
		{
			version: '1.1.0',
			day: 'Tue, Jan 5, 2027',
			about: [],
			groups: [
				{
					title: 'Added',
					notes: [
						[
							{ text: 'Tap ', isBold: false },
							{ text: 'More', isBold: true },
							{ text: ', then see the plan.', isBold: false }
						],
						plain('Another.')
					]
				},
				{ title: 'Fixed', notes: [plain('A bug.')] }
			]
		},
		{ version: '1.0.0', day: 'Thu, Dec 31, 2026', about: [plain('The first one.')], groups: [] }
	]);
});

it('can read every version in the real changelog', () => {
	const changelog = readFileSync('CHANGELOG.md', 'utf8');
	const releases = readReleases(changelog);
	expect(releases).toHaveLength(changelog.match(/^## /gm)!.length);
	for (const { version, about, groups } of releases) {
		expect(about.length + groups.length, version).toBeGreaterThan(0);
		for (const { title, notes } of groups) {
			expect(notes, `${version} ${title}`).not.toHaveLength(0);
		}
	}
	expect(JSON.stringify(releases)).not.toMatch(/\*\*|\]\(|`/);
});

it('has servers follow this major version', () => {
	const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
	for (const file of ['install.sh', 'compose.yml', 'compose.caddy.yml']) {
		const followed = /\$\{BUDGET_VERSION:-(\d+)\}/.exec(readFileSync(`deploy/${file}`, 'utf8'));
		expect(followed?.[1], file).toBe(version.split('.')[0]);
	}
});
