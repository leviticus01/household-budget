import { expect, it } from 'vitest';
import { toCsv } from './csv.ts';

const line = (...cells: Parameters<typeof toCsv>[0][number]) =>
	toCsv([cells]).replace('\uFEFF', '').replace(/\r\n$/, '');

it('starts with a UTF-8 mark and ends every row', () => {
	expect(toCsv([['a', 'b'], ['c']])).toBe('\uFEFFa,b\r\nc\r\n');
});

it('quotes commas, quotes and line breaks', () => {
	expect(line('a, b', 'say "hi"', 'one\ntwo', 'plain')).toBe(
		'"a, b","say ""hi""","one\ntwo",plain'
	);
});

it('writes amounts as plain numbers', () => {
	expect(line({ cents: 1234_50 }, { cents: -5 }, { cents: 0 }, { cents: -0 })).toBe(
		'1234.50,-0.05,0.00,0.00'
	);
});

it.each(['=1+1', '+1 ticket', '-20% sale', '@home', '\t=1', ' =1'])(
	'keeps a spreadsheet from running %j',
	(text) => {
		expect(line(text)).toBe(`'${text}`);
	}
);
