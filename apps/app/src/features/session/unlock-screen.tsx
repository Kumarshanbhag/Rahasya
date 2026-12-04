import { CipherText, leave, OrbStage, type OrbPhase, take, tapTwiceFailure, tickSuccess } from '@rahasya/motion';
import { MOTION } from '@rahasya/config';
import { Button, GlassOrb, Screen, TextField, useTheme } from '@rahasya/ui';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Text, View } from 'react-native';
import { session, useSession } from '@/features/session';
import type { FingerprintState } from './session';
import { triesLeftMessage, waitMessage } from './messages';
import { UnlockFailed } from './unlock-failed';

/** Why the master password is asked for instead of a fingerprint. */
const PASSWORD_REASON: Partial<Record<FingerprintState | 'changed', string>> = {
  restarted: 'Your phone restarted, so enter your master password this time.',
  expired: 'It’s been a week since you typed your master password. Enter it to keep fingerprint unlock on.',
  'too-many': 'Too many fingerprint attempts. Enter your master password.',
  changed: 'Fingerprint unlock was reset on this phone. Enter your master password, then turn it on again in Settings.',
};

/**
 * Opening the vault on this phone, with a fingerprint or the master password; nothing goes online. The fingerprint
 * prompt opens by itself when it is allowed. After too many wrong passwords the button waits out a countdown that
 * doubles each time.
 */
export function UnlockScreen() {
  const unlock = useSession((s) => s.unlock);
  const unlockWithFingerprint = useSession((s) => s.unlockWithFingerprint);
  const fingerprint = useSession((s) => s.fingerprint);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [note, setNote] = useState(PASSWORD_REASON[fingerprint]);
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

  const opened = () => {
    tickSuccess();
    if (orbCentre.current) leave('unlockedFrom', orbCentre.current);
    router.replace('/');
  };

  async function tryFingerprint() {
    setError(undefined);
    orbRef.current?.measureInWindow((x, y, w, h) => (orbCentre.current = { x: x + w / 2, y: y + h / 2 }));
    const result = await unlockWithFingerprint();
    if (result === 'unlocked') return opened();
    if (result === 'failed') setError('Fingerprint not recognised. Try again, or enter your master password.');
    if (result === 'changed' || result === 'password') setNote(PASSWORD_REASON[result === 'changed' ? 'changed' : session.getState().fingerprint]);
  }

  // The prompt opens by itself once, when the screen appears and a fingerprint is allowed. The vault usually locks
  // as the app is left, so this screen often appears behind other apps: then it waits until the app is back in front.
  const prompted = useRef(false);
  useEffect(() => {
    if (prompted.current || fingerprint !== 'ready') return;
    const prompt = () => {
      prompted.current = true;
      tryFingerprint();
    };
    if (AppState.currentState === 'active') return prompt();
    const back = AppState.addEventListener('change', (state) => state === 'active' && !prompted.current && prompt());
    return () => back.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, [fingerprint]);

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
      opened();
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
        <Text className="font-heading text-title text-foreground">Your vault</Text>
        {note && <Text className="mt-2 text-center font-body text-label text-muted">{note}</Text>}
      </View>
      <View className="gap-4">
        <TextField label="Master password" value={password} onChangeText={setPassword} secret autoComplete="current-password" onSubmitEditing={submit} />
        {(error || waitMs > 0) && (
          <Text accessibilityLiveRegion="polite" className="font-body text-label text-danger">
            {waitMs > 0 ? waitMessage(waitMs) : error}
          </Text>
        )}
        <Button title="Unlock" onPress={submit} loading={working} disabled={waitMs > 0 || !password} />
        {fingerprint === 'ready' && <Button title="Use fingerprint" variant="secondary" onPress={tryFingerprint} />}
      </View>
    </Screen>
  );
}
