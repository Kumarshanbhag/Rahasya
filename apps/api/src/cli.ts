import './env';
import { NestFactory } from '@nestjs/core';
import { AdminsService } from './admin/admins.service';
import { AppModule } from './app.module';

const USAGE = `Server commands (run on the API host): pnpm --filter @rahasya/api admin <command>
  setup-super-admin <email> <name>        create the one super admin, who then signs in with that Google account
  break-glass <email> freeze|unfreeze     lock out, or let back in, a super admin whose Google account was lost or taken`;

async function main([command, email, arg]: string[]) {
  const breakGlass = arg === 'freeze' || arg === 'unfreeze';
  if (!email || !arg || (command !== 'setup-super-admin' && !(command === 'break-glass' && breakGlass))) {
    console.log(USAGE);
    return;
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const admins = app.get(AdminsService);
    console.log(command === 'setup-super-admin' ? await admins.createSuperAdmin(email, arg) : await admins.breakGlass(email, arg as 'freeze' | 'unfreeze'));
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void main(process.argv.slice(2));
