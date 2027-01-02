import { beforeEach, expect, it } from 'vitest';
import type { Change } from './services/undo.ts';
import { KEEP_MS, MAX_KEPT, UndoLog } from './undo-log.ts';

const NOW = new Date('2027-01-02T12:00:00Z');
const later = (ms: number) => new Date(NOW.getTime() + ms);
const change = (description: string): Change => ({
	kind: 'discard',
	expectedId: 1,
	date: '2027-01-01',
	description
});

let log: UndoLog;
beforeEach(() => (log = new UndoLog()));

it('gives back what was done, once', () => {
	const { done, undo } = log.add(1, 'Done.', change('a'), NOW);
	expect(done).toBe('Done.');
	expect(log.describe(1, undo, NOW)).toEqual({ done: 'Done.', undo });
	expect(log.take(1, undo, NOW)).toEqual(change('a'));
	expect(log.take(1, undo, NOW)).toBeNull();
	expect(log.describe(1, undo, NOW)).toBeNull();
});

it('gives it only to the person who did it', () => {
	const { undo } = log.add(1, 'Done.', change('a'), NOW);
	expect(log.describe(2, undo, NOW)).toBeNull();
	expect(log.take(2, undo, NOW)).toBeNull();
	expect(log.take(1, undo, NOW)).not.toBeNull();
});

it('forgets it after a while', () => {
	const { undo } = log.add(1, 'Done.', change('a'), NOW);
	expect(log.describe(1, undo, later(KEEP_MS - 1))).not.toBeNull();
	expect(log.take(1, undo, later(KEEP_MS))).toBeNull();
});

it('keeps a limited number for each person, the newest', () => {
	const other = log.add(2, 'Theirs.', change('b'), NOW).undo;
	const own = Array.from(
		{ length: MAX_KEPT + 1 },
		() => log.add(1, 'Done.', change('a'), NOW).undo
	);
	expect(log.take(1, own[0], NOW)).toBeNull();
	expect(log.take(1, own[1], NOW)).not.toBeNull();
	expect(log.take(1, own.at(-1)!, NOW)).not.toBeNull();
	expect(log.take(2, other, NOW)).not.toBeNull();
});
