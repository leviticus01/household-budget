export const APP_NAME = 'Household Budget';

/** Browser tab title: the page name, when there is one, followed by the app name. */
export function pageTitle(page?: string): string {
	return page ? `${page} · ${APP_NAME}` : APP_NAME;
}
