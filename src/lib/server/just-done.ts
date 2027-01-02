import type { Cookies } from '@sveltejs/kit';
import { ORIGIN } from '$app/env/private';
import { undoLog, type Undoable } from './undo-log.ts';

// Adding a transaction on a phone opens another page, which should say so and offer to undo it. This
// cookie carries that over, and is read once, so reloading the page doesn't say it again.
const NAME = 'just_done';

export function rememberJustDone(cookies: Cookies, { undo }: Undoable): void {
	cookies.set(NAME, undo, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: ORIGIN.startsWith('https:'),
		maxAge: 60
	});
}

export function takeJustDone(cookies: Cookies, userId: number): Undoable | null {
	const id = cookies.get(NAME);
	if (!id) return null;
	cookies.delete(NAME, { path: '/' });
	return undoLog.describe(userId, id, new Date());
}
