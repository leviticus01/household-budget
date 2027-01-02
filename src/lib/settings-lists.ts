// Accounts and categories are listed on a page each, and side by side on desktop

/** Where a list's links and forms go, all resolved by the page. */
export interface ListPlace {
	href: string;
	addHref: string;
	editHref: (id: number) => string;
	/** What goes before the name of an action, such as "?/". */
	action: string;
}

export interface ListResult<Values> {
	message?: string;
	problem?: string;
	/** The form that was refused. Its id is null when it was adding one. */
	failed?: { id: number | null; values: Values };
	errors?: Partial<Record<keyof Values, string>>;
}
