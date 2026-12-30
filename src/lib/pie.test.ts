import { expect, it } from 'vitest';
import { slicePath } from './pie.ts';

it('draws a slice clockwise from the top', () => {
	expect(slicePath(0, 25)).toBe('M0 0L0 -1A1 1 0 0 1 1 0Z');
});

it('goes the long way round for more than half', () => {
	expect(slicePath(0, 75)).toContain('A1 1 0 1 1 -1 0Z');
});

it('draws a whole circle for the only slice', () => {
	expect(slicePath(0, 100)).toBe('M0 -1A1 1 0 0 1 0 1A1 1 0 0 1 0 -1Z');
});
