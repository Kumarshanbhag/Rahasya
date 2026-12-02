import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ADMIN_CONFIRM_WINDOW_MS, ADMIN_SESSION_MS } from '@rahasya/config';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma.service';
import { AdminJwt, type AdminContext, type RequestMeta } from './admin.guard';
import { GoogleIdentity } from './google-identity.service';

export const adminActor = (admin: { id: string; name: string }) => ({ type: 'admin' as const, id: admin.id, label: admin.name });
const CONSOLE = { label: 'Admin console' };

/**
 * Admin sign-in with Google. An admin is someone invited by email; their first Google sign-in with that address
 * accepts the invite. There are no admin passwords or security keys.
 * TODO(spec): the spec asks for a password and a hardware security key; the owner chose Google sign-in alone.
 */
@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: AdminJwt,
    private readonly google: GoogleIdentity,
    private readonly audit: AuditService,
  ) {}

  /** Returns a 15-minute session. */
  async signIn(idToken: string, meta: RequestMeta) {
    const { email } = await this.google.verify(idToken);
    const admin = await this.prisma.admin.findUnique({ where: { email }, include: { role: true } });
    if (!admin) {
      await this.audit.record({
        actor: { type: 'user', label: email },
        action: 'admin.signin',
        category: 'signin',
        target: CONSOLE,
        ...meta,
        result: 'blocked',
      });
      throw new UnauthorizedException('This Google account isn’t an admin of this console');
    }
    const invited = admin.status === 'INVITED';
    if (invited && (!admin.inviteExpiresAt || admin.inviteExpiresAt < new Date())) throw new ForbiddenException('Your invite has expired. Ask for a new one.');
    if (!invited && admin.status !== 'ACTIVE') {
      await this.audit.record({ actor: adminActor(admin), action: 'admin.signin', category: 'signin', target: CONSOLE, ...meta, result: 'blocked' });
      throw new ForbiddenException('This admin account is not active');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.admin.update({ where: { id: admin.id }, data: { lastLoginAt: new Date(), ...(invited && { status: 'ACTIVE', inviteExpiresAt: null }) } });
      if (invited)
        await this.audit.record(
          { actor: adminActor(admin), action: 'admin.invite_accepted', category: 'admin', target: CONSOLE, ...meta, result: 'success' },
          tx,
        );
      await this.audit.record({ actor: adminActor(admin), action: 'admin.signin', category: 'signin', target: CONSOLE, ...meta, result: 'success' }, tx);
    });
    return {
      accessToken: await this.jwt.signAsync({ sub: admin.id }),
      expiresIn: ADMIN_SESSION_MS / 1000,
      admin: { id: admin.id, email: admin.email, name: admin.name, isSuper: admin.isSuper, role: admin.role.name },
    };
  }

  /**
   * For privileged actions (confirming a recovery, handing over the super admin role): a Google sign-in by this same
   * admin in the last two minutes, so an unattended open session alone can't do them.
   */
  async confirmFresh(admin: AdminContext, idToken: string) {
    const { email, issuedAt } = await this.google.verify(idToken);
    if (email !== admin.email) throw new UnauthorizedException('Confirm with your own Google account');
    if (Date.now() - issuedAt.getTime() > ADMIN_CONFIRM_WINDOW_MS) throw new UnauthorizedException('Sign in with Google again to confirm');
  }
}
