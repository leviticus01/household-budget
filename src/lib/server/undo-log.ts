import { randomUUID } from 'node:crypto';
import type { Change } from './services/undo.ts';

/** Longer than the banner stays, for pages without scripts, where it doesn't go away by itself. */
export const KEEP_MS = 15 * 60 * 1000;
/** For each person. Far more than can be on the screen at once. */
export const MAX_KEPT = 50;

interface Entry {
	id: string;
	userId: number;
	message: string;
	change: Change;
	until: number;
}

/** What to tell someone about what they just did, and the key to undo it with. */
export interface Undoable {
	done: string;
	undo: string;
}

/**
 * What each person did last, so that it can be undone. Kept in memory, because it matters only for a
 * moment: restarting the app clears it.
 */
export class UndoLog {
	#entries: Entry[] = [];

	add(userId: number, message: string, change: Change, now: Date): Undoable {
		const own = this.#entries.filter((e) => e.userId === userId && e.until > now.getTime());
		const others = this.#entries.filter((e) => e.userId !== userId && e.until > now.getTime());
		const entry = { id: randomUUID(), userId, message, change, until: now.getTime() + KEEP_MS };
		this.#entries = [...others, ...own.slice(1 - MAX_KEPT), entry];
		return { done: message, undo: entry.id };
	}

	#find(userId: number, id: string, now: Date) {
		return this.#entries.find((e) => e.id === id && e.userId === userId && e.until > now.getTime());
	}

	/** What to show for something done a moment ago, on the page that opened after it. */
	describe(userId: number, id: string, now: Date): Undoable | null {
		const entry = this.#find(userId, id, now);
		return entry ? { done: entry.message, undo: entry.id } : null;
	}

	/** Each can be undone once, and only by the person who did it. */
	take(userId: number, id: string, now: Date): Change | null {
		const entry = this.#find(userId, id, now);
		this.#entries = this.#entries.filter((e) => e !== entry);
		return entry?.change ?? null;
	}
}

export const undoLog = new UndoLog();
