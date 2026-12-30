import type { SubmitFunction } from '$app/forms';
import { tick } from 'svelte';

type Fields = Record<string, unknown> | undefined;

/**
 * Submits a form without losing what was typed when the save is refused or the connection drops.
 * Use it with `{@attach fromAction(enhance, () => save.submit)}`. Actions return refusals as `errors`.
 */
export class FormSave {
	submitting = $state(false);
	/** Shown when nobody knows whether the save went through. */
	problem = $state('');
	#lostMessage: string;
	#onSaved?: () => void;

	/** `onSaved` runs once the page shows the result, which SvelteKit does from the top of the page. */
	constructor(lostMessage: string, onSaved?: () => void) {
		this.#lostMessage = lostMessage;
		this.#onSaved = onSaved;
	}

	submit: SubmitFunction<Fields, Fields> = ({ cancel, formElement }) => {
		// A second tap must not save it twice
		if (this.submitting) return cancel();
		this.submitting = true;
		this.problem = '';
		return async ({ result, update }) => {
			if (result.type === 'error') {
				// Showing the error page would throw away what was typed
				this.problem = this.#lostMessage;
			} else if (result.type === 'failure' && result.data?.errors) {
				await update({ reset: false, navigate: false });
				await tick();
				formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
			} else {
				await update({ reset: false, refreshAll: true });
				this.#onSaved?.();
			}
			this.submitting = false;
		};
	};
}
