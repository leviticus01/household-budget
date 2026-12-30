import { formatDay } from './domain/dates.ts';

/** Text with some of it in bold. */
export type Phrase = { text: string; isBold: boolean }[];

export interface Release {
	version: string;
	/** "Wed, Dec 23, 2026" */
	day: string;
	/** Paragraphs before the first heading. */
	about: Phrase[];
	/** Such as Added, with what is listed under it. */
	groups: { title: string; notes: Phrase[] }[];
}

/** Splits on `**`, and leaves only the words of links and code. */
function readPhrase(markdown: string): Phrase {
	return markdown
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		.replaceAll('`', '')
		.split('**')
		.map((text, i) => ({ text, isBold: i % 2 === 1 }))
		.filter(({ text }) => text !== '');
}

/**
 * Reads the versions in CHANGELOG.md, newest first. It leaves out the introduction, and the line
 * about database changes, which is for whoever installs the version.
 */
export function readReleases(changelog: string): Release[] {
	const releases: Release[] = [];
	for (const line of changelog.split('\n').map((text) => text.trim())) {
		const heading = /^## (\S+) \((\d{4}-\d{2}-\d{2})\)$/.exec(line);
		const release = releases.at(-1);
		if (heading) {
			releases.push({ version: heading[1], day: formatDay(heading[2]), about: [], groups: [] });
		} else if (!release || !line || line.startsWith('**Changes the database**')) {
			continue;
		} else if (line.startsWith('### ')) {
			release.groups.push({ title: line.slice(4), notes: [] });
		} else if (line.startsWith('- ') && release.groups.length > 0) {
			release.groups.at(-1)!.notes.push(readPhrase(line.slice(2)));
		} else {
			release.about.push(readPhrase(line));
		}
	}
	return releases;
}
