import type { MyRecovery } from '@rahasya/api-client';
import { fromBase64, recoveryKeyFingerprint, sealForRecovery, toBase64 } from '@rahasya/crypto';
import { SettingsRow, SettingsSection } from '@rahasya/ui';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSession } from '@/features/session';
import { api } from '@/lib/api';

const OPEN = ['pending', 'confirmed'];

/**
 * Emergency recovery, the user's side. Turning it on gives the organisation a copy of the vault key that only its
 * offline key can open, so an admin can get the user back in if the master password is lost. An admin's request
 * shows here with its reason, and the user can cancel it at any point during the wait.
 * Before turning it on, the user sees a check code for the organisation's key and compares it with the one the
 * organisation gave them: the key arrives from the server, and a swapped key would let someone else open the vault.
 * TODO(spec): the spec lists no Settings row for this; it sits here because opting in and cancelling need a place.
 */
export function EmergencyRecovery() {
  const authorized = useSession((s) => s.authorized);
  const vaultKey = useSession((s) => s.vaultKey);
  const [optedIn, setOptedIn] = useState<boolean>();
  const [requests, setRequests] = useState<MyRecovery[]>([]);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  /** The organisation's key, fetched and waiting for the user to confirm its check code. */
  const [offered, setOffered] = useState<Uint8Array>();

  const load = useCallback(() => {
    authorized((token) => Promise.all([api.recoveryStatus(token), api.myRecoveries(token)])).then(
      ([status, mine]) => {
        setOptedIn(status.optedIn);
        setRequests(mine.filter((r) => OPEN.includes(r.status)));
      },
      (e: Error) => setError(e.message),
    );
  }, [authorized]);
  useEffect(load, [load]);

  async function run(action: (token: string) => Promise<unknown>) {
    setError(undefined);
    setBusy(true);
    try {
      await authorized(action);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const fetchKey = () => run(async (token) => setOffered(fromBase64((await api.recoveryPublicKey(token)).publicKey)));

  const turnOn = () =>
    run(async (token) => {
      // Sealed on this device: the server stores a copy it can't open itself.
      await api.optInRecovery(token, toBase64(sealForRecovery(vaultKey!, offered!)));
      setOffered(undefined);
    });

  return (
    <View className="gap-2">
      <SettingsSection title="Emergency recovery">
        <SettingsRow label="Recovery by your organisation" detail={optedIn === undefined ? '…' : optedIn ? 'On' : 'Off'}>
          <Text className="font-body text-caption text-muted">
            If you forget your master password, an admin can get you back in after a waiting period, which you can cancel. They still can’t read your vault.
          </Text>
          {offered && !optedIn && (
            <View className="gap-1 py-1">
              <Text className="font-body text-caption text-foreground">
                Check this code against the one your organisation gave you. Turn recovery on only if they match exactly.
              </Text>
              <Text selectable accessibilityLabel={`Check code ${recoveryKeyFingerprint(offered)}`} className="font-mono text-body text-foreground">
                {recoveryKeyFingerprint(offered)}
              </Text>
              <View className="flex-row gap-5">
                <Pressable accessibilityRole="button" accessibilityLabel="The code matches, turn on" disabled={busy} onPress={turnOn} className="py-1">
                  <Text className="font-heading text-label text-accent">It matches, turn on</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Cancel" disabled={busy} onPress={() => setOffered(undefined)} className="py-1">
                  <Text className="font-heading text-label text-muted">Cancel</Text>
                </Pressable>
              </View>
            </View>
          )}
          {optedIn !== undefined && !(offered && !optedIn) && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={optedIn ? 'Turn off emergency recovery' : 'Turn on emergency recovery'}
              disabled={busy}
              onPress={optedIn ? () => run((token) => api.optOutRecovery(token)) : fetchKey}
              className="self-start py-1"
            >
              <Text className={`font-heading text-label ${optedIn ? 'text-danger' : 'text-accent'}`}>{optedIn ? 'Turn off' : 'Turn on'}</Text>
            </Pressable>
          )}
        </SettingsRow>
        {requests.map((r) => (
          <SettingsRow key={r.id} label="Recovery requested">
            <Text className="font-body text-caption text-warning">
              An admin asked to recover your account: {r.reason}.
              {r.availableAt ? ` It can go ahead after ${new Date(r.availableAt).toLocaleString()}.` : ' It hasn’t been confirmed yet.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel this recovery"
              disabled={busy}
              onPress={() => run((token) => api.cancelMyRecovery(token, r.id))}
              className="self-start py-1"
            >
              <Text className="font-heading text-label text-danger">Cancel it</Text>
            </Pressable>
          </SettingsRow>
        ))}
      </SettingsSection>
      {error && (
        <Text accessibilityLiveRegion="polite" className="px-1.5 font-body text-label text-danger">
          {error}
        </Text>
      )}
    </View>
  );
}
