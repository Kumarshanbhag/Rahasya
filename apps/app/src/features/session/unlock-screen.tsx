import { CipherText, leave, OrbStage, type OrbPhase, take, tapTwiceFailure, tickSuccess } from '@rahasya/motion';
import { MOTION } from '@rahasya/config';
import { Button, GlassOrb, Screen, TextField, useTheme } from '@rahasya/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useSession } from '@/features/session';
import { triesLeftMessage, waitMessage } from './messages';
import { UnlockFailed } from './unlock-failed';

/**
 * Opening a vault that is already on this device. Works offline: the master password opens the saved, wrapped
 * vault key locally. After too many wrong tries the button waits out a countdown.
 */
export function UnlockScreen() {
  const email = useSession((s) => s.email);
  const unlock = useSession((s) => s.unlock);
  const signOut = useSession((s) => s.signOut);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [waitUntil, setWaitUntil] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [working, setWorking] = useState(false);
  const { color } = useTheme();
  // Arriving from the vault's Lock button: the orb appears and the rings close around it, then "Locked".
  const [arrivedLocked, setArrivedLocked] = useState(() => take('locked') === true);
  const [phase, setPhase] = useState<OrbPhase>(arrivedLocked ? 'locked' : 'idle');
  const failure = useRef<UnlockFailed | null>(null);
  const orbRef = useRef<View>(null);
  const orbCentre = useRef<{ x: number; y: number }>(null);
  const waitMs = Math.max(0, waitUntil - now);

  useEffect(() => {
    if (waitUntil <= Date.now()) return;
    const tick = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= waitUntil) clearInterval(tick);
    }, 1000);
    return () => clearInterval(tick);
  }, [waitUntil]);

  // While the keys are derived the rings draw and turn; a wrong password strains them, and the message follows.
  async function submit() {
    setError(undefined);
    setArrivedLocked(false);
    setWorking(true);
    setPhase('working');
    // Where the vault will open from; measured now, while this screen is certainly still here.
    orbRef.current?.measureInWindow((x, y, w, h) => (orbCentre.current = { x: x + w / 2, y: y + h / 2 }));
    try {
      await unlock(password);
      tickSuccess();
      if (orbCentre.current) leave('unlockedFrom', orbCentre.current);
      router.replace('/');
    } catch (e) {
      setPassword('');
      if (!(e instanceof UnlockFailed)) {
        setPhase('idle');
        setError((e as Error).message);
      } else {
        tapTwiceFailure();
        failure.current = e;
        setPhase('failure');
      }
    } finally {
      setWorking(false);
    }
  }

  function showFailure() {
    const e = failure.current;
    setPhase('idle');
    if (!e) return;
    if (e.retryAfterMs) {
      setNow(Date.now());
      setWaitUntil(Date.now() + e.retryAfterMs);
    } else {
      setError(triesLeftMessage(e.triesLeft));
    }
  }

  async function useAnotherAccount() {
    await signOut();
    router.replace('/welcome');
  }

  return (
    <Screen>
      <View className="flex-1 items-center justify-center gap-2">
        <View ref={orbRef}>
          <OrbStage phase={phase} orb={<GlassOrb />} colors={color.accentGradient} failureColor={color.danger} onFailureDone={showFailure} />
        </View>
        {arrivedLocked ? (
          <CipherText
            text="Locked"
            mode="decrypt"
            startMs={MOTION.timeline.lock.locked - MOTION.timeline.lock.orb}
            className="mt-4 font-body text-body text-muted"
          />
        ) : (
          <Text className="mt-4 font-body text-body text-muted">Welcome back</Text>
        )}
        <Text className="font-heading text-title text-foreground">{email}</Text>
      </View>
      <View className="gap-4">
        <TextField label="Master password" value={password} onChangeText={setPassword} secret autoComplete="current-password" onSubmitEditing={submit} />
        {(error || waitMs > 0) && (
          <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
            {waitMs > 0 ? waitMessage(waitMs) : error}
          </Text>
        )}
        <Button title="Unlock" onPress={submit} loading={working} disabled={waitMs > 0 || !password} />
        <Button title="Sign out of this device" variant="link" onPress={useAnotherAccount} />
      </View>
    </Screen>
  );
}
