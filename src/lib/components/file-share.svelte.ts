const LOST = 'The file could not be fetched. Check your connection, then try again.';
const FAILED = 'The file could not be saved. Try again.';

/**
 * Whether a file has to go through the share sheet. In an app on an iPhone's home screen, a download
 * replaces the app with iOS's own view of the file, and the only way back is to close the app. Only
 * Apple's devices have `standalone`; an installed app elsewhere downloads files like any browser.
 */
function needsShareSheet(example: File): boolean {
	const isHomeScreenApp = 'standalone' in navigator && navigator.standalone === true;
	return isHomeScreenApp && !!navigator.canShare?.({ files: [example] });
}

/** Saves an export through the share sheet where a download would leave the app. */
export class FileShare {
	fetching = $state(false);
	problem = $state('');
	/** Fetched, but iOS wants another tap before it opens the share sheet. */
	#waiting = $state.raw<{ file: File; address: string } | null>(null);

	/** Whether the file from this address only needs another tap. */
	isWaiting(address: string): boolean {
		return this.#waiting?.address === address;
	}

	/**
	 * Call it when a link is followed or a form sent. Does nothing where the browser can download the
	 * file by itself. `name` and `type` are what the server gives the file.
	 */
	take(
		event: Event,
		address: string,
		{ name, type }: { name: string; type: string },
		body?: FormData
	) {
		if (!needsShareSheet(new File([' '], name, { type }))) return;
		event.preventDefault();
		if (!this.fetching) void this.#fetchAndShare(address, name, type, body);
	}

	async #fetchAndShare(address: string, name: string, type: string, body?: FormData) {
		this.fetching = true;
		this.problem = '';
		this.#waiting = null;
		let file: File;
		try {
			const response = await fetch(address, { method: body ? 'POST' : 'GET', body });
			const disposition = response.headers.get('content-disposition');
			if (response.ok && response.redirected && !disposition) {
				// Sent to sign in, or back to the form with a problem to show
				location.assign(response.url);
				return;
			}
			if (!response.ok || !disposition) {
				this.problem = FAILED;
				return;
			}
			const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? name;
			file = new File([await response.blob()], fileName, { type });
		} catch {
			this.problem = LOST;
			return;
		} finally {
			this.fetching = false;
		}
		await this.#share(file, address);
	}

	/** Opens the share sheet for the file that is waiting. */
	async shareWaiting() {
		if (this.#waiting) await this.#share(this.#waiting.file, this.#waiting.address);
	}

	async #share(file: File, address: string) {
		this.problem = '';
		try {
			await navigator.share({ files: [file] });
			this.#waiting = null;
		} catch (error) {
			const reason = error instanceof DOMException ? error.name : '';
			// Too long since the tap: keep the file, and the page offers it again
			this.#waiting = reason === 'NotAllowedError' ? { file, address } : null;
			// Closing the share sheet is an answer, not a problem
			if (reason !== 'NotAllowedError' && reason !== 'AbortError') this.problem = FAILED;
		}
	}
}
