/**
 * Grants or revokes the admin role:
 *   npm run admin:grant -- you@example.com
 *   npm run admin:grant -- you@example.com --revoke
 *
 * Admin access is only ever granted here, by someone with access to the server. It is never tied
 * to an email at sign-up, because emails are not verified and anyone could register that address.
 */
import { User } from '../users/user.entity.js';
import { openDataSource, run } from './cli.js';

run(async () => {
  const args = process.argv.slice(2);
  const revoke = args.includes('--revoke');
  const email = args.find((arg) => !arg.startsWith('--'))?.trim().toLowerCase();
  if (!email) throw new Error('Usage: npm run admin:grant -- <email> [--revoke]');

  const { ds } = await openDataSource();
  try {
    const users = ds.getRepository(User);
    const user = await users.findOneBy({ email });
    if (!user) throw new Error(`No account for ${email}. Sign up first, then run this again.`);
    const role = revoke ? 'user' : 'admin';
    if (user.role === role) {
      console.log(`${email} already has the ${role} role.`);
      return;
    }
    await users.update({ id: user.id }, { role });
    console.log(`${email} is now ${role === 'admin' ? 'an admin' : 'a regular user'}.`);
    console.log('Sign out and back in (or wait up to 15 minutes) for the new role to reach the access token.');
  } finally {
    await ds.destroy();
  }
});
