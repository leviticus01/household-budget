import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DRAFT_HOURS, forgetDraft, readDraft, saveDraft } from './audit-draft.ts';
import { EMPTY_AUDIT, type AuditFormValues } from './audit-form.ts';

const VALUES: AuditFormValues = {
	balances: { 1: { amount: '12.5', isReversed: true }, 2: { amount: '', isReversed: false } },
	pending: ['4:1'],
	manual: [{ amount: 'x', type: 'credit_back' }],
	decision: 'accept'
};

let stored: Map<string, string>;
beforeEach(() => {
	stored = new Map();
	vi.stubGlobal('sessionStorage', {
		getItem: (key: string) => stored.get(key) ?? null,
		setItem: (key: string, value: string) => stored.set(key, value),
		removeItem: (key: string) => stored.delete(key)
	});
});
afterEach(() => vi.unstubAllGlobals());

it('gives back an audit as it was typed, until it expires', () => {
	saveDraft(VALUES, 'seen', 1000);
	const expires = 1000 + DRAFT_HOURS * 3_600_000;
	expect(readDraft(expires - 1)).toEqual({ values: VALUES, seen: 'seen' });
	expect(readDraft(expires)).toBeNull();
	expect(stored.size).toBe(0);
});

it('forgets one that is emptied, saved or discarded', () => {
	saveDraft(VALUES, '');
	forgetDraft();
	expect(readDraft()).toBeNull();
	saveDraft(VALUES, '');
	saveDraft({ ...EMPTY_AUDIT, balances: { 1: { amount: '', isReversed: false } } }, '');
	expect(readDraft()).toBeNull();
});

it.each(['{', '5', '{"values":5}', '{"values":{},"savedAt":"x"}'])(
	'ignores damage: %s',
	(saved) => {
		stored.set('audit-draft', saved);
		expect(readDraft(0)).toBeNull();
	}
);

it('works without storage', () => {
	vi.stubGlobal('sessionStorage', undefined);
	saveDraft(VALUES, '');
	forgetDraft();
	expect(readDraft()).toBeNull();
});
