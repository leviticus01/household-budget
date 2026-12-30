/** Divides whole numbers, rounding to the nearest whole number. Halves round away from zero. */
export function divideRounded(numerator: number, denominator: number): number {
	if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator <= 0) {
		throw new RangeError(`Cannot divide ${numerator} by ${denominator}`);
	}
	const size = Math.abs(numerator);
	const remainder = size % denominator;
	const rounded = (size - remainder) / denominator + (remainder * 2 >= denominator ? 1 : 0);
	return numerator < 0 && rounded !== 0 ? -rounded : rounded;
}

/** A percentage of an amount, to the nearest cent. 1000 basis points is 10%. */
export function percentOf(cents: number, basisPoints: number): number {
	return divideRounded(cents * basisPoints, 10_000);
}

export function sum(amounts: Iterable<number>): number {
	let total = 0;
	for (const amount of amounts) total += amount;
	return total;
}

const wholeDollars = new Intl.NumberFormat('en-US', {
	style: 'currency',
	currency: 'USD',
	maximumFractionDigits: 0
});
const dollarsAndCents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** "$1,250", or "$1,250.50" when there are cents. */
export function formatCents(cents: number): string {
	return (cents % 100 === 0 ? wholeDollars : dollarsAndCents).format(cents / 100);
}

/**
 * Reads a typed amount such as "12", "12.50" or "$1,234.56" as cents. Returns null for anything else,
 * including minus signs: the form has a switch for money back.
 */
export function parseDollars(text: string): number | null {
	const match = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d*)(?:\.(\d{0,2}))?$/.exec(text.trim());
	if (!match) return null;
	const [, dollars, cents = ''] = match;
	if (!dollars && !cents) return null;
	const total = Number(dollars.replaceAll(',', '')) * 100 + Number(cents.padEnd(2, '0'));
	return Number.isSafeInteger(total) ? total : null;
}

/** An amount as it would be typed into a form, without its sign: "1250.50". */
export function toDollarsInput(cents: number): string {
	const size = Math.abs(cents);
	return `${Math.floor(size / 100)}.${String(size % 100).padStart(2, '0')}`;
}
