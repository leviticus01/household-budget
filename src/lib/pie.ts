// Points on a circle of radius 1 around 0,0, starting at the top and going clockwise
function point(percentage: number): string {
	const angle = (percentage / 100) * 2 * Math.PI;
	const round = (n: number) => Math.round(n * 10_000) / 10_000 + 0;
	return `${round(Math.sin(angle))} ${round(0 - Math.cos(angle))}`;
}

/** The SVG path of a pie slice between two percentages of the way round. */
export function slicePath(from: number, to: number): string {
	// An arc can't end where it starts, so a whole circle is two halves
	if (to - from >= 99.99) return 'M0 -1A1 1 0 0 1 0 1A1 1 0 0 1 0 -1Z';
	return `M0 0L${point(from)}A1 1 0 ${to - from > 50 ? 1 : 0} 1 ${point(to)}Z`;
}
