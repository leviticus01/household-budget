import { expect, it } from 'vitest';
import { matchDescriptions } from './suggestions.ts';

const used = ['Loaf and coffee', 'Fun', 'Spotify', 'Fun bonus'];

it('offers everything, in order, before anything is typed', () => {
	expect(matchDescriptions(used, '')).toEqual(used);
	expect(matchDescriptions(used, ' ')).toEqual(used);
});

it('puts what starts with the text before what only contains it', () => {
	expect(matchDescriptions(used, 'f')).toEqual(['Fun', 'Fun bonus', 'Loaf and coffee', 'Spotify']);
	expect(matchDescriptions(used, 'COFFEE ')).toEqual(['Loaf and coffee']);
	expect(matchDescriptions(used, 'x')).toEqual([]);
});

it('leaves out one that is already complete, but offers its usual spelling', () => {
	expect(matchDescriptions(used, 'Fun')).toEqual(['Fun bonus']);
	expect(matchDescriptions(used, 'fun')).toEqual(['Fun', 'Fun bonus']);
});

it('offers no more than 50', () => {
	const many = Array.from({ length: 60 }, (_, i) => `Shop ${i}`);
	expect(matchDescriptions(many, 'shop')).toEqual(many.slice(0, 50));
});
