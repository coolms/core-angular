/** The query parameter of the sign-in page that names the address asked for before it. */
export const RETURN_PARAM = 'return';

/**
 * The address to go to once signed in, or null: a path of this app's own as the router writes it
 * (`/files/x#view`), never one that could lead elsewhere (`//host`, a backslash, a scheme, a control
 * character) and never the sign-in page itself.
 */
export function returnAfterSignIn(asked: string | null | undefined): string | null {
    if (typeof asked !== 'string' || asked.length > 2000 || !asked.startsWith('/')) return null;
    if (asked.startsWith('//') || /^\/[a-z][a-z0-9+.-]*:/i.test(asked)) return null;
    // eslint-disable-next-line no-control-regex
    if (/[\\\u0000-\u001f\u007f]/.test(asked)) return null;
    const path = asked.split(/[?#]/, 1)[0] ?? '';
    return path === '/' || path === '/login' || path.startsWith('/login/') ? null : asked;
}
