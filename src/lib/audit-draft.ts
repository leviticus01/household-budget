import type { AuditFormValues } from './audit-form.ts';

// An unfinished audit, so that leaving the page doesn't lose it. The browser forgets it when the app
// is closed, and it expires because balances looked up long ago no longer say anything.

const KEY = 'audit-draft';
export const DRAFT_HOURS = 24;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export function isEmptyAudit({ balances, pending, manual }: AuditFormValues): boolean {
	return (
		pending.length === 0 &&
		manual.length === 0 &&
		Object.values(balances).every(({ amount, isReversed }) => !amount && !isReversed)
	);
}

/** Keeps what is filled in, or forgets it once nothing is. `seen` is the comparison it showed. */
export function saveDraft(values: AuditFormValues, seen: string, now = Date.now()): void {
	try {
		if (isEmptyAudit(values)) sessionStorage.removeItem(KEY);
		else sessionStorage.setItem(KEY, JSON.stringify({ values, seen, savedAt: now }));
	} catch {
		// Blocked storage only means that leaving the page loses it
	}
}

export function readDraft(now = Date.now()): { values: AuditFormValues; seen: string } | null {
	try {
		const saved: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
		if (!isRecord(saved) || !isRecord(saved.values)) return null;
		const { savedAt, seen, values } = saved;
		if (typeof savedAt !== 'number' || now - savedAt >= DRAFT_HOURS * 3_600_000) {
			forgetDraft();
			return null;
		}
		const balances = isRecord(values.balances) ? values.balances : {};
		return {
			seen: text(seen),
			values: {
				balances: Object.fromEntries(
					Object.entries(balances)
						.filter((entry): entry is [string, Record<string, unknown>] => isRecord(entry[1]))
						.map(([id, { amount, isReversed }]) => [
							id,
							{ amount: text(amount), isReversed: isReversed === true }
						])
				),
				pending: list(values.pending).map(text).filter(Boolean),
				manual: list(values.manual)
					.filter(isRecord)
					.map(({ amount, type }) => ({ amount: text(amount), type: text(type) })),
				decision: text(values.decision)
			}
		};
	} catch {
		return null;
	}
}

/** After saving, discarding or signing out. */
export function forgetDraft(): void {
	try {
		sessionStorage.removeItem(KEY);
	} catch {
		// Nothing could have been saved either
	}
}
