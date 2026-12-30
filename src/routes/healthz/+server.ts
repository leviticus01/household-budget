/** Lets Docker check that the app is running. Needs no sign-in, so it must not reveal anything. */
export const GET = () => new Response('ok');
