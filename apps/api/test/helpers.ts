import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { CRYPTO } from '@rahasya/config';
import { randomBytes, randomUUID } from 'node:crypto';
import request from 'supertest';
import { AdminsService } from '../src/admin/admins.service';
import { AppModule } from '../src/app.module';
import { setup } from '../src/main';
import { PrismaService } from '../src/prisma.service';
import { GoogleIdentity } from '../src/admin/google-identity.service';

/**
 * Google's half of sign-in, for tests: a test token carries the claims Google would vouch for. Everything after
 * Google's signature check (verified email, domain, freshness, who is an admin) runs as in production.
 */
class TestGoogleIdentity extends GoogleIdentity {
  protected override async payload(idToken: string) {
    if (!idToken.startsWith('test.')) throw new Error('Not a test token');
    return JSON.parse(Buffer.from(idToken.slice(5), 'base64url').toString());
  }
}

/** A Google ID token for tests, issued now unless told otherwise. Each one is unique, like Google's. */
export function googleToken(email: string, claims: { email_verified?: boolean; hd?: string; iat?: number } = {}) {
  const payload = { email, email_verified: true, iat: Math.floor(Date.now() / 1000), jti: randomUUID(), ...claims };
  return `test.${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
}

export async function createApp({ throttle = false } = {}) {
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GoogleIdentity)
    .useClass(TestGoogleIdentity);
  if (!throttle) builder = builder.overrideGuard(ThrottlerGuard).useValue({ canActivate: () => true });
  const app = (await builder.compile()).createNestApplication<NestExpressApplication>();
  await setup(app).listen(0); // bound once, so parallel supertest calls share one server
  return app;
}

export const b64 = (length: number) => randomBytes(length).toString('base64');

/** Shaped like packages/crypto output (version · algorithm · nonce · ciphertext · tag); the API can't tell the difference. */
export const fakeBlob = (plainBytes = 64) =>
  Buffer.concat([Buffer.from([CRYPTO.version, CRYPTO.algXChaCha20Poly1305]), randomBytes(CRYPTO.nonceBytes + plainBytes + CRYPTO.tagBytes)]).toString('base64');

export function newAccount() {
  return {
    email: `user-${randomUUID()}@example.com`,
    authKey: b64(CRYPTO.keyBytes),
    kdfSalt: b64(CRYPTO.saltBytes),
    kdfParams: { ...CRYPTO.argon2 },
    wrappedVaultKey: fakeBlob(CRYPTO.keyBytes),
    device: { name: 'Pixel 8', platform: 'android' },
  };
}

export type Session = Awaited<ReturnType<typeof signUp>>;

export async function signUp(app: NestExpressApplication, email?: string) {
  const account = { ...newAccount(), ...(email && { email }) };
  const res = await request(app.getHttpServer()).post('/auth/register').send(account).expect(201);
  return { account, session: res.body, bearer: `Bearer ${res.body.accessToken}` };
}

export type AdminSession = Awaited<ReturnType<typeof adminSignIn>>;

/** Signs an admin in with Google; an invited admin's first sign-in accepts the invite. */
export async function adminSignIn(app: NestExpressApplication, email: string) {
  const res = await request(app.getHttpServer())
    .post('/admin/auth/google')
    .send({ idToken: googleToken(email) })
    .expect(200);
  return { id: res.body.admin.id as string, email, bearer: `Bearer ${res.body.accessToken}` };
}

/** The one super admin: created on the first run, unfrozen and signed in on later runs (the test database is never wiped). */
export async function superAdmin(app: NestExpressApplication) {
  const admins = app.get(AdminsService);
  const existing = await app.get(PrismaService).admin.findFirst({ where: { isSuper: true } });
  if (existing) await app.get(PrismaService).admin.update({ where: { id: existing.id }, data: { status: 'ACTIVE' } });
  const email = existing?.email ?? (await admins.createSuperAdmin(`super-${randomUUID()}@rahasya.test`, 'Arjun Mehta')).email;
  return adminSignIn(app, email);
}

/** A fresh Google sign-in by this admin, which privileged actions ask for. */
export const confirmWithGoogle = (admin: AdminSession) => ({ idToken: googleToken(admin.email) });
