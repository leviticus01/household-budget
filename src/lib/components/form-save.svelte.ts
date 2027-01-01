import type { ActionResult, SubmitFunction } from '$app/forms';
import { tick } from 'svelte';

type Fields = Record<string, unknown> | undefined;

/** For a form in the desktop's side panel, which may belong to another page than the one shown. */
export interface InPlace {
	/** `submitter` is the value of the button that was pressed. */
	saved: (data: Record<string, unknown>, submitter: string) => void | Promise<void>;
	refused: (data: Record<string, unknown>) => void | Promise<void>;
}

/** Hands what the action returned to the panel, instead of changing the page. */
async function settleInPlace(
	result: ActionResult<Fields, Fields>,
	submitter: string,
	inPlace: InPlace
) {
	if (result.type === 'redirect') location.assign(result.location);
	else if (result.type === 'success') await inPlace.saved(result.data ?? {}, submitter);
	else if (result.type === 'failure') await inPlace.refused(result.data ?? {});
}

/** For small forms in the panel, such as a single button. */
export function submitInPlace(inPlace: InPlace): SubmitFunction<Fields, Fields> {
	let submitting = false;
	return ({ cancel }) => {
		if (submitting) return cancel();
		submitting = true;
		return async ({ result }) => {
			submitting = false;
			if (result.type === 'error') {
				await inPlace.refused({
					problem: 'This may not have worked. Check your connection, then try again.'
				});
			} else await settleInPlace(result, '', inPlace);
		};
	};
}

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
	#inPlace?: InPlace;

	/** `onSaved` runs once the page shows the result, which SvelteKit does from the top of the page. */
	constructor(lostMessage: string, onSaved?: () => void, inPlace?: InPlace) {
		this.#lostMessage = lostMessage;
		this.#onSaved = onSaved;
		this.#inPlace = inPlace;
	}

	submit: SubmitFunction<Fields, Fields> = ({ cancel, formElement, submitter }) => {
		// A second tap must not save it twice
		if (this.submitting) return cancel();
		this.submitting = true;
		this.problem = '';
		return async ({ result, update }) => {
			if (result.type === 'error') {
				// Showing the error page would throw away what was typed
				this.problem = this.#lostMessage;
			} else if (this.#inPlace) {
				const pressed = submitter instanceof HTMLButtonElement ? submitter.value : '';
				await settleInPlace(result, pressed, this.#inPlace);
				await tick();
				if (result.type === 'failure') {
					formElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
				}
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
