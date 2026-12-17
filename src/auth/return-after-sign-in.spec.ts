import { returnAfterSignIn } from './return-after-sign-in';

describe('the address to go to once signed in', () => {
    it('is a path of the app, with its query and how a file is open', () => {
        expect(returnAfterSignIn('/files/personal/docs/a%20b.txt#view')).toBe('/files/personal/docs/a%20b.txt#view');
        expect(returnAfterSignIn('/content/pages?tab=2')).toBe('/content/pages?tab=2');
    });

    it('is never one that could lead elsewhere, nor the sign-in page, nor nothing', () => {
        for (const asked of [null, undefined, '', 'files', 'https://example.com/', '//example.com/x',
            '/\\example.com', '/\texample',
            '/javascript:alert(1)', '/login', '/login?return=%2Fx', '/', '/' + 'a'.repeat(2001)]) {
            expect(returnAfterSignIn(asked), String(asked)).toBeNull();
        }
    });
});
