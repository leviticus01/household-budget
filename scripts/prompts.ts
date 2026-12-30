// Asks questions in the terminal, for the scripts that need answers.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

/** `cancelled` is the error when the input ends before a question is answered. */
export function openPrompts(cancelled: string) {
	let hidden = false;

	// The terminal shows typed characters through this stream, so dropping them hides the password.
	const output = new Writable({
		write(chunk: Buffer, _encoding, done) {
			if (!hidden) process.stdout.write(chunk);
			done();
		}
	});

	const prompts = createInterface({
		input: process.stdin,
		output,
		terminal: process.stdin.isTTY,
		historySize: 0
	});
	const lines = prompts[Symbol.asyncIterator]();

	async function ask(question: string, options: { hide?: boolean } = {}): Promise<string> {
		prompts.setPrompt(question);
		prompts.prompt();
		hidden = options.hide ?? false;
		const line = await lines.next();
		if (hidden) process.stdout.write('\n');
		hidden = false;
		if (line.done) throw new Error(cancelled);
		return line.value;
	}

	return { ask, close: () => prompts.close() };
}
