// Classes shared by several pages

// Text below 16px makes iPhones zoom in when a field is tapped
export const inputClass =
	'min-h-11 w-full min-w-0 rounded-lg border border-stone-400 bg-white px-3 text-base aria-invalid:border-red-700 dark:border-stone-600 dark:bg-stone-950 dark:aria-invalid:border-red-400';

export const primaryButtonClass =
	'inline-flex min-h-11 items-center justify-center rounded-lg bg-emerald-800 px-4 font-medium text-white hover:bg-emerald-900 disabled:opacity-60';

export const secondaryButtonClass =
	'inline-flex min-h-11 items-center justify-center rounded-lg border border-stone-400 px-4 font-medium hover:bg-stone-100 dark:border-stone-600 dark:hover:bg-stone-800';

export const cardClass =
	'rounded-xl border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900';

export const alertClass =
	'rounded-lg bg-red-50 px-3 py-2 text-red-800 dark:bg-red-950 dark:text-red-200';

export const subheadingClass =
	'bg-stone-100 px-4 py-2 text-sm font-medium text-stone-700 dark:bg-stone-800 dark:text-stone-300';

// Lower on desktop, for the settings pages

export const settingsInputClass = `${inputClass} lg:min-h-9 lg:text-sm`;

export const settingsButtonClass = `${primaryButtonClass} lg:min-h-9 lg:text-sm`;

// Smaller ones, for the desktop layout's tables. Nobody taps these on a phone.

export const compactInputClass =
	'min-h-8 w-full min-w-0 rounded-md border border-stone-400 bg-white px-2 text-sm aria-invalid:border-red-700 dark:border-stone-600 dark:bg-stone-950 dark:aria-invalid:border-red-400';

export const compactButtonClass =
	'inline-flex min-h-8 items-center justify-center rounded-md border border-stone-400 px-3 text-sm font-medium hover:bg-stone-100 dark:border-stone-600 dark:hover:bg-stone-800';
