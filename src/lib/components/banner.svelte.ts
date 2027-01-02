import { createContext } from 'svelte';

/** What was just done, and the key to undo it with, if it can be. */
export interface Done {
	done: string;
	undo?: string | null;
}

/** How long it stays. */
const BANNER_MS = 10_000;

/**
 * The short message at the bottom that says what was just done. It belongs to the layout rather
 * than a page, so it stays while pages change.
 */
export class Banner {
	current = $state.raw<Done | null>(null);
	/** Why undoing didn't work, in place of the message. */
	problem = $state('');
	/** Whether someone is reaching for it. It waits for them. */
	isHeld: () => boolean = () => false;
	#timer: ReturnType<typeof setTimeout> | undefined;

	/** `initial` is part of the page the server sends. Without scripts, it stays there. */
	constructor(initial: Done | null) {
		this.current = initial;
	}

	show(done: Done) {
		this.current = done;
		this.problem = '';
		this.#hideAfter(BANNER_MS);
	}

	fail(problem: string, canRetry: boolean) {
		this.problem = problem;
		if (!canRetry) this.current = { done: problem };
		this.#hideAfter(BANNER_MS);
	}

	#hideAfter(ms: number) {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => {
			if (this.isHeld()) this.#hideAfter(1000);
			else this.current = null;
		}, ms);
	}
}

export const [useBanner, provideBanner] = createContext<Banner>();
