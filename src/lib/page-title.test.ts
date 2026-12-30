import { describe, expect, it } from 'vitest';
import { pageTitle } from './page-title.ts';

describe('pageTitle', () => {
	it('uses the app name alone when no page is given', () => {
		expect(pageTitle()).toBe('Household Budget');
	});

	it('puts the page name first', () => {
		expect(pageTitle('Transactions')).toBe('Transactions · Household Budget');
	});
});
