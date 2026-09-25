import { describe, expect, it } from 'vitest';
import { redirectTo } from '@/lib/http/redirect';

describe('same-site redirects', () => {
  it('sends a relative Location, so a proxy cannot leak the container address', () => {
    const response = redirectTo('/pricing?interval=MONTH');
    expect(response.status).toBe(303);
    // Not https://0.0.0.0:8080/... — which is what request.url resolves to
    // behind Railway, and what sent buyers to a dead address.
    expect(response.headers.get('location')).toBe('/pricing?interval=MONTH');
  });

  it('keeps the 302 status when asked', () => {
    expect(redirectTo('/guides', 302).status).toBe(302);
  });

  it('refuses anything that is not a same-site path', () => {
    for (const bad of ['https://evil.example/x', '//evil.example', 'javascript:alert(1)', 'pricing']) {
      expect(redirectTo(bad).headers.get('location')).toBe('/');
    }
  });
});
