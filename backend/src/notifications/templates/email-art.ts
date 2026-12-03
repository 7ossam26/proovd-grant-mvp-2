/**
 * The absolute URL invitation emails need for the Proovd wordmark, in one module so a second copy can't disagree the
 * next time the file is renamed. (The envelope art the invites once carried was removed on 2026-12-03, the owner:
 * neither compact invite template drew it any more.)
 */

/** Served from `backend/public`, which is where the Dockerfile puts `frontend/dist`. */
export const PROOVD_LOGO_PATH = '/assets/proovd-logo.png';

/**
 * PNG rather than SVG so Outlook and other conservative clients render it. Absolute, because a mail client has no
 * origin to resolve a root-relative path against. `appBaseUrl` is `APP_BASE_URL`, which `env.ts` validates as a URL.
 */
export function proovdLogoUrl(appBaseUrl: string): string {
  return `${appBaseUrl}${PROOVD_LOGO_PATH}`;
}
