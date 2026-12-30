/** Text as it was typed, or an amount in cents. */
export type CsvCell = string | { cents: number };

/** "-1250.50": plain digits, which a spreadsheet reads as a number. */
function amountText(cents: number): string {
	const size = Math.abs(cents);
	const digits = `${Math.floor(size / 100)}.${String(size % 100).padStart(2, '0')}`;
	return cents < 0 ? `-${digits}` : digits;
}

function cellText(cell: CsvCell): string {
	if (typeof cell !== 'string') return amountText(cell.cents);
	// A spreadsheet would run text that starts like this as a formula. The apostrophe stops it.
	const text = /^\s*[=+\-@]/.test(cell) ? `'${cell}` : cell;
	return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** A CSV file. The mark at the start tells Excel that it is UTF-8, so accents and dashes survive. */
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
	return '\uFEFF' + rows.map((row) => `${row.map(cellText).join(',')}\r\n`).join('');
}
