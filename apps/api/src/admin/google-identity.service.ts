import { Injectable, UnauthorizedException } from '@nestjs/common';
import { OAuth2Client, type TokenPayload } from 'google-auth-library';
import { createHash } from 'node:crypto';
import { env } from '../env';

export type GoogleUser = { email: string; issuedAt: Date };

/**
 * Admin sign-in with Google. Google's ID token is checked against Google's public keys and this console's client
 * id; then our own rules: a verified email and, when ADMIN_GOOGLE_DOMAIN is set, an account in that Workspace domain.
 */
@Injectable()
export class GoogleIdentity {
  private readonly client = new OAuth2Client();
  /**
   * Tokens already accepted, until they expire: each Google sign-in works once, so a leaked token can't be replayed
   * and the sign-in token can't double as the fresh confirmation a privileged action asks for.
   * ponytail: this process's memory; with several API instances, move it to the database.
   */
  private readonly used = new Map<string, number>();

  /** The token's contents once Google's signature, expiry and audience are checked. Tests replace only this. */
  protected async payload(idToken: string, audience: string): Promise<TokenPayload | undefined> {
    const ticket = await this.client.verifyIdToken({ idToken, audience });
    return ticket.getPayload();
  }

  async verify(idToken: string): Promise<GoogleUser> {
    // Read first: a missing setting is the server's fault, not a failed sign-in.
    const audience = env('GOOGLE_CLIENT_ID');
    let p: TokenPayload | undefined;
    try {
      p = await this.payload(idToken, audience);
    } catch {
      throw new UnauthorizedException('Google sign-in didn’t go through. Try again.');
    }
    if (!p?.email || !p.email_verified) throw new UnauthorizedException('Use a Google account with a verified email');
    const domain = process.env.ADMIN_GOOGLE_DOMAIN;
    if (domain && p.hd !== domain) throw new UnauthorizedException(`Sign in with your ${domain} Google account`);
    const now = Date.now();
    for (const [key, expires] of this.used) if (expires <= now) this.used.delete(key);
    const key = createHash('sha256').update(idToken).digest('hex');
    if (this.used.has(key)) throw new UnauthorizedException('This Google sign-in was already used. Sign in with Google again.');
    this.used.set(key, (p.exp ?? p.iat + 3600) * 1000);
    return { email: p.email.toLowerCase(), issuedAt: new Date(p.iat * 1000) };
  }
}
