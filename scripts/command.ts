/** How to run another script on the same database, for messages: `dev:` commands suggest `dev:` ones. */
export function command(name: string): string {
	const prefix = process.env.npm_lifecycle_event?.startsWith('dev:') ? 'dev:' : '';
	return `npm run ${prefix}${name}`;
}
