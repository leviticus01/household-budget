import { describe, expect, it } from 'vitest';
import {
	divideRounded,
	formatCents,
	parseDollars,
	percentOf,
	sum,
	toDollarsInput
} from './money.ts';

describe('divideRounded', () => {
	it.each([
		[10, 4, 3],
		[9, 4, 2],
		[11, 4, 3],
		[-10, 4, -3],
		[-9, 4, -2],
		[0, 31, 0]
	])('%i ÷ %i rounds to %i', (numerator, denominator, expected) => {
		expect(divideRounded(numerator, denominator)).toBe(expected);
	});

	it('never returns negative zero', () => {
		expect(Object.is(divideRounded(-1, 4), 0)).toBe(true);
	});

	it('rejects fractions, unsafe sizes and dividing by zero', () => {
		expect(() => divideRounded(1.5, 2)).toThrow(RangeError);
		expect(() => divideRounded(2 ** 53, 2)).toThrow(RangeError);
		expect(() => divideRounded(1, 0)).toThrow(RangeError);
	});
});

describe('percentOf', () => {
	it.each([
		[7_500_00, 1000, 750_00],
		[1_234_54, 1000, 123_45],
		[1_234_55, 1000, 123_46],
		[1_234_56, 1000, 123_46],
		[100_00, 1, 1],
		[100_00, 0, 0]
	])('of %i cents at %i basis points is %i', (cents, basisPoints, expected) => {
		expect(percentOf(cents, basisPoints)).toBe(expected);
	});
});

it('adds amounts, and nothing is zero', () => {
	expect(sum([1, 2, -5])).toBe(-2);
	expect(sum([])).toBe(0);
});

it('formats cents as dollars, showing cents only when there are some', () => {
	expect(formatCents(320_00)).toBe('$320');
	expect(formatCents(1_234_50)).toBe('$1,234.50');
	expect(formatCents(5)).toBe('$0.05');
	expect(formatCents(0)).toBe('$0');
});

describe('parseDollars', () => {
	it.each([
		['12', 12_00],
		['12.', 12_00],
		['12.5', 12_50],
		['12.05', 12_05],
		['.99', 99],
		['0', 0],
		[' $1,234.56 ', 1_234_56],
		['1,234,567', 1_234_567_00],
		// 0.29 * 100 is 28.999… in floating point
		['0.29', 29]
	])('reads %j', (text, cents) => {
		expect(parseDollars(text)).toBe(cents);
	});

	it.each([
		'',
		'.',
		'$',
		'abc',
		'-5',
		'+5',
		'12.345',
		'12,50',
		'1,23',
		'1e3',
		'1 2',
		'9'.repeat(20)
	])('returns null for %j', (text) => {
		expect(parseDollars(text)).toBeNull();
	});
});

it('writes amounts the way they are typed, without a sign', () => {
	expect(toDollarsInput(1_250_50)).toBe('1250.50');
	expect(toDollarsInput(-5)).toBe('0.05');
	expect(parseDollars(toDollarsInput(-1_234_07))).toBe(1_234_07);
});
