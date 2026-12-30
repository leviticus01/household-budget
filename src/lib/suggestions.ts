/** Enough to look through. Typing more finds the rest. */
const MAX_SHOWN = 50;

/**
 * The descriptions that contain what was typed, whatever its case, in the order given. Those that
 * start with it come first, because only a few fit above a phone's keyboard. Nothing typed matches
 * them all, and a description that is already complete isn't offered again.
 */
export function matchDescriptions(descriptions: string[], typed: string): string[] {
	const text = typed.trim().toLowerCase();
	const starting: string[] = [];
	const containing: string[] = [];
	for (const description of descriptions) {
		const position = description.toLowerCase().indexOf(text);
		if (description === typed || position < 0) continue;
		(position === 0 ? starting : containing).push(description);
	}
	return [...starting, ...containing].slice(0, MAX_SHOWN);
}
