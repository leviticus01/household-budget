/** The vertical axis of a bar chart, in cents. Always includes $0. */
export type BarScale = { low: number; high: number; ticks: number[] };

const EMPTY_HIGH = 1_000_00;
const SMALLEST_STEP = 1_00;
const WANTED_STEPS = 4;

/** An axis with about four round steps that fits every amount. */
export function barScale(amounts: readonly number[]): BarScale {
	const smallest = Math.min(0, ...amounts);
	const largest = Math.max(0, ...amounts);
	// Something to draw when there is nothing to show
	const range = largest - smallest || EMPTY_HIGH;
	const wanted = Math.max(SMALLEST_STEP, range / WANTED_STEPS);
	const power = 10 ** Math.floor(Math.log10(wanted));
	const step = [1, 2, 5, 10].map((n) => n * power).find((size) => size >= wanted) ?? wanted;

	const first = Math.floor(smallest / step);
	const last = Math.ceil((smallest + range) / step);
	const ticks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * step);
	return { low: ticks[0], high: ticks[ticks.length - 1], ticks };
}

/** How far up the axis an amount is, from 0 to 100. */
export function heightOn({ low, high }: BarScale, cents: number): number {
	return ((cents - low) / (high - low)) * 100;
}

const compactDollars = new Intl.NumberFormat('en-US', {
	style: 'currency',
	currency: 'USD',
	notation: 'compact',
	maximumFractionDigits: 1
});
const fullDollars = new Intl.NumberFormat('en-US', {
	style: 'currency',
	currency: 'USD',
	maximumFractionDigits: 0
});

/** "$2,000", or "$20K" on an axis that reaches $10,000 either way. */
export function formatTick({ low, high }: BarScale, cents: number): string {
	const isLarge = Math.max(high, -low) >= 10_000_00;
	return (isLarge ? compactDollars : fullDollars).format(cents / 100);
}
