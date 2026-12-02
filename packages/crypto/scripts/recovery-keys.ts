import { createRecoveryKeys, ready, recoveryKeyFingerprint, toBase64 } from '../src/index';

/**
 * Prints a new emergency recovery key pair for an organisation. Run it on a computer that is offline. The public key
 * goes into the API's RECOVERY_PUBLIC_KEY; its check code goes to the users, who compare it in the app; the private key is printed once and must be kept offline (on paper, or an
 * encrypted drive): it is the only thing that can open a user's vault in an emergency.
 */
ready().then(() => {
  const { publicKey, privateKey } = createRecoveryKeys();
  console.log(`RECOVERY_PUBLIC_KEY=${toBase64(publicKey)}`);
  console.log(`Check code (give it to your users; the app shows it before they turn recovery on): ${recoveryKeyFingerprint(publicKey)}`);
  console.log(`Private key (keep offline, never on the server): ${toBase64(privateKey)}`);
});
