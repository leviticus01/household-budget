import { fail } from '@sveltejs/kit';
import { readId, textField } from './form-data.ts';
import type { DeleteResult } from './services/accounts.ts';

// Accounts and categories are archived, restored and deleted in the same way

type SetActive = (id: number, active: boolean) => DeleteResult;

export function archiveOrRestore(form: FormData, active: boolean, setActive: SetActive) {
	const id = readId(textField(form, 'id'));
	const result = id ? setActive(id, active) : null;
	if (result?.ok) return { message: `${active ? 'Restored' : 'Archived'} ${result.name}.` };
	if (result?.reason === 'used') {
		return fail(400, {
			problem:
				"Expected transactions use it, so it can't be archived. Change or delete those in Settings first."
		});
	}
	return fail(404, { problem: 'That has already been deleted.' });
}

export function deleteUnused(form: FormData, remove: (id: number) => DeleteResult) {
	const id = readId(textField(form, 'id'));
	const result = id ? remove(id) : null;
	if (result?.ok) return { message: `Deleted ${result.name}.` };
	if (result?.reason === 'used') {
		return fail(400, {
			problem: "It has transactions or expected ones, so it can't be deleted."
		});
	}
	return fail(404, { problem: 'That has already been deleted.' });
}
