import path from 'node:path';

// Checks for the values in .env. Kept apart from src/env.ts so that scripts and tests can use them.

const MIN_SECRET_LENGTH = 32;

export function readDataDir(value: string | undefined): string {
	return value || './data';
}

export function databaseFile(dataDir: string): string {
	return path.resolve(dataDir, 'budget.db');
}

export function readBackupDir(value: string | undefined): string {
	return path.resolve(value || './backups');
}

export function readSessionSecret(value: string | undefined): string {
	if (!value || value.startsWith('replace-with') || value.length < MIN_SECRET_LENGTH) {
		throw new Error(
			`SESSION_SECRET must be a random string of at least ${MIN_SECRET_LENGTH} characters. ` +
				'Generate one with: openssl rand -hex 32'
		);
	}
	return value;
}

/** Plain HTTP would send passwords and session cookies unencrypted, so only localhost may use it. */
export function readOrigin(value: string | undefined): string {
	const url = URL.parse(value?.trim() ?? '');
	const allowed =
		url?.protocol === 'https:' || (url?.protocol === 'http:' && url.hostname === 'localhost');
	if (!url || !allowed) {
		throw new Error(
			'ORIGIN must be the https:// address of the app. Only localhost can use http://.'
		);
	}
	return url.origin;
}

/** The time zone that decides what "today" is. */
export function readTimeZone(value: string | undefined): string {
	const timeZone = value?.trim() || 'America/Chicago';
	try {
		new Intl.DateTimeFormat('en-US', { timeZone });
	} catch {
		throw new Error(`TZ must be a time zone name such as America/Chicago, not "${timeZone}".`);
	}
	return timeZone;
}
