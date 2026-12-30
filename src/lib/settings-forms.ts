// The settings forms' fields as typed

export interface AccountFormValues {
	name: string;
	type: string;
	provider: string;
	ownerLabel: string;
}

export interface CategoryFormValues {
	name: string;
	kind: string;
	countsTowardTotals: boolean;
}

export interface PlanFormValues {
	/** `fixed` or `percent_of_income`. */
	rule: string;
	/** The amount or the percentage. */
	size: string;
	/** 1 to 12. */
	month: string;
}

export interface ExpectedFormValues {
	amount: string;
	description: string;
	categoryId: string;
	accountId: string;
	toAccountId: string;
	frequency: string;
	nextDate: string;
	/** 1 to 31. */
	otherDay: string;
	endDate: string;
}
