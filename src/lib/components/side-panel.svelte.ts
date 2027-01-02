import { goto, preloadData, refreshAll } from '$app/navigation';
import { createContext, tick } from 'svelte';
import type { Banner, Done } from './banner.svelte.ts';
import type { Account, Category } from '#lib/domain/types.ts';
import type { ExpectedFormValues } from '#lib/settings-forms.ts';
import type { TransactionFormValues } from '#lib/transaction-form.ts';

/** Whether a click on a link should act here, rather than open a new tab or window. */
export const isPlainClick = (event: MouseEvent): boolean =>
	!(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) && event.button === 0;

/** Shift+N, unless it is being typed into a field or something has to be answered first. */
export function isAddShortcut(event: KeyboardEvent): boolean {
	const { key, shiftKey, metaKey, ctrlKey, altKey, repeat, isComposing } = event;
	if (key.toLowerCase() !== 'n' || !shiftKey || metaKey || ctrlKey || altKey) return false;
	if (repeat || isComposing || event.defaultPrevented) return false;
	// A list jumps to what is typed, so it counts as a field. A checkbox doesn't.
	const field = 'textarea, select, [contenteditable], input:not([type="checkbox"])';
	const isTyping = event.target instanceof Element && event.target.closest(field) !== null;
	return !isTyping && document.querySelector('dialog[open]') === null;
}

/** What the form's lists offer. */
interface Choices {
	accounts: (Account & { name: string; active: boolean })[];
	categories: Category[];
}

/** A transaction's form. */
export type TransactionPanelForm = Choices & {
	suggestions: { description: string; categoryId: number }[];
	initial: TransactionFormValues;
} & ({ kind: 'add'; action: string } | { kind: 'edit'; id: number; about: string });

/** An expected transaction's form. */
export type ExpectedPanelForm = Choices & {
	kind: 'expected';
	/** Null when adding one. */
	id: number | null;
	initial: ExpectedFormValues;
	/** Dates that can be put back. */
	discarded: string[];
};

export type PanelForm = TransactionPanelForm | ExpectedPanelForm;

/** What to ask about a transaction just added. */
export interface PanelQuestion {
	match: {
		expectedId: number;
		transactionId: number;
		description: string;
		amountCents: number;
		date: string;
		day: string;
	} | null;
	repaid: { id: number; description: string; amountCents: number; day: string }[];
}

const ADD = '/transactions/new';

/**
 * The panel on the right of the desktop layout, where transactions and expected ones are added and
 * edited. It belongs
 * to the layout rather than a page, so it stays open, with what was typed, while pages change.
 */
export class SidePanel {
	form = $state.raw<PanelForm | null>(null);
	question = $state.raw<PanelQuestion | null>(null);
	/** Changes whenever the form should start again with new values. */
	formKey = $state(0);
	/** Whether the form holds something that isn't saved. */
	isDirty = $state(false);
	/** What to do once the person agrees to drop their changes. */
	afterDropping = $state.raw<(() => void) | null>(null);
	/** The transaction saved last, to mark it in the list. */
	savedId = $state<number | null>(null);

	#opener: HTMLElement | null = null;
	#banner: Banner;

	constructor(banner: Banner) {
		this.#banner = banner;
	}

	get isOpen() {
		return this.form !== null || this.question !== null;
	}

	/** Never throws away what was typed without asking. */
	#unlessDirty(action: () => void) {
		if (this.isDirty) this.afterDropping = action;
		else action();
	}

	drop() {
		const action = this.afterDropping;
		this.afterDropping = null;
		this.isDirty = false;
		action?.();
	}

	show(form: PanelForm) {
		if (!this.isOpen && document.activeElement instanceof HTMLElement) {
			this.#opener = document.activeElement;
		}
		this.form = form;
		this.question = null;
		this.isDirty = false;
		this.formKey++;
	}

	edit(form: Exclude<PanelForm, { kind: 'add' }>) {
		// Choosing the same one again must not undo what was typed
		if (this.form?.kind === form.kind && this.form.id === form.id) return;
		this.#unlessDirty(() => this.show(form));
	}

	/** `href` is the page that adds a transaction, which may say which expected one to start from. */
	async add(href: string = ADD) {
		// Already adding one: asking again must not ask to drop it
		if (href === ADD && this.form?.kind === 'add' && this.form.action === ADD) {
			document.querySelector<HTMLElement>('aside [name="amount"]')?.focus();
			return;
		}
		const result = await preloadData(href).catch(() => null);
		if (result?.type !== 'loaded' || result.status !== 200) {
			// The page itself can say what is wrong, such as having been signed out
			// eslint-disable-next-line svelte/no-navigation-without-resolve -- the caller resolves it
			await goto(href);
			return;
		}
		const data = result.data as unknown as TransactionPanelForm;
		const { initial, accounts, categories, suggestions } = data;
		this.#unlessDirty(() =>
			this.show({ kind: 'add', action: href, initial, accounts, categories, suggestions })
		);
	}

	close() {
		this.#unlessDirty(() => void this.#close());
	}

	async #close() {
		this.form = null;
		this.question = null;
		await tick();
		// Back to where the keyboard was, if that is still there
		if (this.#opener?.isConnected) this.#opener.focus({ preventScroll: true });
		this.#opener = null;
	}

	/** After a save: says so, shows what comes next or closes, and refreshes the page's figures. */
	async saved(
		done: Done,
		id: number | null,
		next: { form?: PanelForm | null; question?: PanelQuestion | null } = {}
	) {
		this.isDirty = false;
		this.savedId = id;
		this.#banner.show(done);
		const { form = null, question = null } = next;
		if (form) this.show(form);
		else this.form = null;
		this.question = question;
		if (!this.isOpen) await this.#close();
		await refreshAll();
	}

	async answered(done: Done) {
		this.question = null;
		this.#banner.show(done);
		if (!this.form) await this.#close();
		await refreshAll();
	}

	/** After undoing something about a transaction: nothing open may go on about how it was. */
	async undone(id: number | null) {
		const { form, question } = this;
		if (form?.kind === 'edit' && form.id === id && !this.isDirty) this.form = null;
		if (question) this.question = null;
		this.savedId = id;
		if ((form || question) && !this.isOpen) await this.#close();
	}
}

export const [useSidePanel, provideSidePanel] = createContext<SidePanel>();
