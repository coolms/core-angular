/**
 * Whether a request to `url` may carry the access token: only one to the page's own origin, or to the origin the
 * manifest's `apiBase` names. The address is read as the browser reads it, against the page's base, so an address with
 * no scheme that names a host (`//host`, `/\host`) is that host's. One that cannot be read gets no token.
 *
 * The base only says where an address leads. A `<base>` that names another host makes that host neither the page's own
 * nor the API's: the target is held against `pageOrigin`, and an `apiBase` that names no host stands for the page's.
 *
 * `apiBase` is asked for only when the page's own origin did not settle it.
 */
export function mayCarryTheToken(
    url: string,
    baseUri: string,
    pageOrigin: string,
    apiBase: () => string | null | undefined,
): boolean {
    const target = originOf(url, baseUri);
    if (target === null) {
        return false;
    }
    if (target === pageOrigin) {
        return true;
    }
    const api = apiBase();

    return !!api && target === originOf(api, pageOrigin);
}

/** The origin of an address; null where it cannot be read or belongs to no host (`data:`, a sandboxed page). */
function originOf(url: string, baseUri: string): string | null {
    try {
        const origin = new URL(url, baseUri).origin;

        return origin === 'null' ? null : origin;
    } catch {
        return null;
    }
}
