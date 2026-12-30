/** A text field from a submitted form. Missing fields and files count as empty. */
export function textField(form: FormData, name: string): string {
	const value = form.get(name);
	return typeof value === 'string' ? value : '';
}

/** Reads a row id from a form or the address. Null when it is missing or isn't one. */
export function readId(text: string | null): number | null {
	return text && /^[1-9]\d{0,14}$/.test(text) ? Number(text) : null;
}
