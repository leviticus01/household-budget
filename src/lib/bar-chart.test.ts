import { describe, expect, it } from 'vitest';
import { barScale, formatTick, heightOn } from './bar-chart.ts';

describe('barScale', () => {
	it.each([
		[
			[7_000_00, 4_120_00],
			[0, 2_000_00, 4_000_00, 6_000_00, 8_000_00]
		],
		[[8_000_00], [0, 2_000_00, 4_000_00, 6_000_00, 8_000_00]],
		[[12_500_00], [0, 5_000_00, 10_000_00, 15_000_00]],
		[[0.5], [0, 1_00]],
		// More money back than spent
		[
			[300_00, -90_00],
			[-100_00, 0, 100_00, 200_00, 300_00]
		],
		[
			[-40_00, 0],
			[-40_00, -30_00, -20_00, -10_00, 0]
		]
	])('fits %j', (amounts, ticks) => {
		expect(barScale(amounts).ticks).toEqual(ticks);
	});

	it('still has an axis when there is nothing to show', () => {
		expect(barScale([0, 0])).toEqual({
			low: 0,
			high: 1_000_00,
			ticks: [0, 500_00, 1_000_00]
		});
	});
});

it('places amounts along the axis', () => {
	const scale = barScale([300_00, -90_00]);
	expect([-100_00, 0, 100_00, 300_00].map((cents) => heightOn(scale, cents))).toEqual([
		0, 25, 50, 100
	]);
});

it('shortens the labels of a tall axis', () => {
	expect(formatTick(barScale([8_000_00]), 2_000_00)).toBe('$2,000');
	expect(formatTick(barScale([12_500_00]), 5_000_00)).toBe('$5K');
});
