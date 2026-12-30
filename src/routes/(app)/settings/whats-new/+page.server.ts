import { redirect } from '@sveltejs/kit';
import { readReleases } from '#lib/release-notes.ts';
// Built in, so it describes the version that is running
import changelog from '../../../../../CHANGELOG.md?raw';
import type { PageServerLoad } from './$types';

const releases = readReleases(changelog);

export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, '/login');
	return { releases };
};
