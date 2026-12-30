import { building, dev } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';
import { readDataDir, readOrigin, readSessionSecret, readTimeZone } from './lib/server/settings.ts';

export const variables = defineEnvVars({
	DATA_DIR: {
		description: 'Folder that holds budget.db',
		schema: readDataDir
	},
	SESSION_SECRET: {
		description: 'Key for the session token hashes. Changing it signs everyone out',
		// The build doesn't have it and doesn't use it
		schema: (value) => (building ? '' : readSessionSecret(value))
	},
	ORIGIN: {
		description: 'Exact address people type in the browser',
		// The development server ignores ORIGIN and always uses HTTP
		schema: (value) => (building || dev ? 'http://localhost' : readOrigin(value))
	},
	TZ: {
		description: 'Time zone that decides what "today" is',
		schema: readTimeZone
	}
});
