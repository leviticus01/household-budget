export const MAX_NAME_LENGTH = 60;

/** Spaces at the ends or doubled up can't be seen, so they never make two names different. */
export function cleanText(text: string): string {
	return text.trim().replace(/\s+/g, ' ');
}

/** Returns what is wrong with a cleaned name, or null if it is acceptable. */
export function nameProblem(name: string): string | null {
	if (!name) return 'Enter a name.';
	return lengthProblem(name, 'name');
}

export function lengthProblem(text: string, what: string): string | null {
	return text.length > MAX_NAME_LENGTH
		? `Keep the ${what} under ${MAX_NAME_LENGTH + 1} characters.`
		: null;
}
