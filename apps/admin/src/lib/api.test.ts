import { describe, expect, it, vi } from 'vitest';
import { AdminApiError, createAdminApi } from './api';

const respond = (status: number, body: unknown, type = 'application/json') =>
  vi.fn(
    async () => new Response(status === 204 ? null : typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': type } }),
  );

const setup = (fetch: ReturnType<typeof respond>, token = 'jwt') => {
  const onExpired = vi.fn();
  return { api: createAdminApi({ baseUrl: 'https://api.test', fetch, token: () => token, onExpired }), onExpired };
};

describe('the admin API client', () => {
  it('sends the session token and reads the users list with its filter', async () => {
    const fetch = respond(200, { summary: { users: 2 }, users: [] });
    const { api } = setup(fetch);
    await api.users({ filter: 'locked', search: 'priya' });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.test/admin/users?filter=locked&search=priya');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer jwt');
  });

  it('sends a reason with every action on an account', async () => {
    const fetch = respond(204, '');
    const { api } = setup(fetch);
    await api.lockUser('u1', 'Asked by their manager');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.test/admin/users/u1/lock');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ reason: 'Asked by their manager' });
  });

  it('turns API errors into a readable message', async () => {
    const { api } = setup(respond(403, { message: 'Only the super admin can do that' }));
    await expect(api.admins()).rejects.toEqual(new AdminApiError(403, 'Only the super admin can do that'));
  });

  it('signs out when the session has expired', async () => {
    const { api, onExpired } = setup(respond(401, { message: 'Unauthorized' }));
    await expect(api.users({})).rejects.toBeInstanceOf(AdminApiError);
    expect(onExpired).toHaveBeenCalled();
  });

  it('downloads the audit log as CSV text', async () => {
    const { api } = setup(respond(200, '"time","who"\r\n', 'text/csv'));
    expect(await api.exportAudit({ category: 'emergency' })).toBe('"time","who"\r\n');
  });

  it('says so when the API cannot be reached', async () => {
    const fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const { api } = setup(fetch as never);
    await expect(api.users({})).rejects.toEqual(new AdminApiError(0, 'Can’t reach the Rahasya server. Check your connection.'));
  });
});
