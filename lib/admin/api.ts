/**
 * The admin dashboard uses the web app's one shared session (`lib/account/session`). An account
 * without the admin role can sign in, but the admin shell shows it no data.
 */
export { api, ApiError, API_URL, restoreSession, sessionStore, signIn, signOut } from "@/lib/account/session";
