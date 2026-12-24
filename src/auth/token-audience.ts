/**
 * Whether a request to `url` may carry the access token: only one to the page's own origin, or to the origin the
 * manifest's `apiBase` names. The address is read as the browser reads it, against the page's base, so an address with
 * no scheme that names a host (`//host`, `/\host`) is that host's. One that cannot be read gets no token.
 *
 * `apiBase` is asked for only when the page's own origin did not settle it.
 */
export function mayCarryTheToken(url: string, baseUri: string, apiBase: () => string | null | undefined): boolean {
    const target = originOf(url, baseUri);
    if (target === null) {
        return false;
    }
    if (target === originOf(baseUri, baseUri)) {
        return true;
    }
    const api = apiBase();

    return !!api && target === originOf(api, baseUri);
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
