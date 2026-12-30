export const MAX_FAILURES = 5;
export const WINDOW_MS = 15 * 60 * 1000;

interface Entry {
	failures: number[];
	blockedUntil: number | null;
}

/**
 * Limits failed sign-ins for each pair of username and client address: 5 failures within
 * 15 minutes block that pair until 15 minutes after the 5th. Kept in memory, so restarting
 * the app clears it.
 */
export class LoginLimit {
	#entries = new Map<string, Entry>();

	/**
	 * Call before checking a password. Returns when to try again if the pair is blocked, or null
	 * if the attempt may go ahead. The attempt counts as a failure until `succeeded` is called,
	 * so sending many guesses at the same moment can't get around the limit.
	 */
	start(username: string, address: string, now: Date): Date | null {
		this.#forgetOld(now.getTime());
		const blocked = this.blockedUntil(username, address, now);
		if (blocked) return blocked;

		const key = keyFor(username, address);
		const entry = this.#entries.get(key) ?? { failures: [], blockedUntil: null };
		entry.failures.push(now.getTime());
		if (entry.failures.length >= MAX_FAILURES) entry.blockedUntil = now.getTime() + WINDOW_MS;
		this.#entries.set(key, entry);
		return null;
	}

	succeeded(username: string, address: string): void {
		this.#entries.delete(keyFor(username, address));
	}

	blockedUntil(username: string, address: string, now: Date): Date | null {
		const until = this.#entries.get(keyFor(username, address))?.blockedUntil;
		return until && until > now.getTime() ? new Date(until) : null;
	}

	#forgetOld(now: number): void {
		for (const [key, entry] of this.#entries) {
			if (entry.blockedUntil !== null) {
				if (entry.blockedUntil <= now) this.#entries.delete(key);
				continue;
			}
			entry.failures = entry.failures.filter((time) => time > now - WINDOW_MS);
			if (entry.failures.length === 0) this.#entries.delete(key);
		}
	}
}

const keyFor = (username: string, address: string) => JSON.stringify([username, address]);
