// Små stedfortrædere for telefonens egne funktioner.
import { View } from 'react-native';
export const StatusBar = () => null;
export const SafeAreaProvider = ({ children }) => children;
export function SafeAreaView({ edges = ['top', 'bottom'], style, children }) {
  const s = Object.assign({}, ...[style].flat());
  const pad = (side) => { const own = s[`padding${side}`] ?? s.paddingVertical ?? s.padding ?? 0; return edges.includes(side.toLowerCase()) ? `calc(${own}px + env(safe-area-inset-${side.toLowerCase()}))` : own; };
  const x = s.paddingHorizontal ?? s.padding ?? 0;
  return <View style={{ ...s, padding: undefined, paddingLeft: x, paddingRight: x, paddingTop: pad('Top'), paddingBottom: pad('Bottom') }}>{children}</View>;
}
export const ImpactFeedbackStyle = { Light: 12, Soft: 25 };
export const NotificationFeedbackType = { Success: [15, 60, 30] };
const buzz = async (p) => void navigator.vibrate?.(p);
export const impactAsync = buzz, notificationAsync = buzz;
let lock = null;
export default { start() {}, stop() {}, setForceSpeakerphoneOn() {}, async setKeepScreenOn(on) { try { if (on) lock = await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch { /* Ikke alle browsere kan det. */ } } };
