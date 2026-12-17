import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';

export const C = { sky: '#b9d8ec', pale: '#e6f1f8', sea: '#21436f', ink: '#152a47', sun: '#ffd257', berry: '#c62a4b', soft: '#4f637d', line: '#cbdbe7', white: '#ffffff' };

export function Button({ title, onPress, kind = 'main', disabled, chosen, style }: { title: string; onPress(): void; kind?: 'main' | 'soft' | 'sun' | 'white'; disabled?: boolean; chosen?: boolean; style?: object }) {
  const bg = { main: C.berry, soft: C.pale, sun: C.sun, white: C.white }[kind];
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.button, { backgroundColor: disabled && !chosen ? '#dbe5ed' : bg, transform: [{ scale: pressed ? 0.97 : 1 }] }, style]}>
      <Text style={[s.buttonText, { color: disabled && !chosen ? '#586b80' : kind === 'main' ? C.white : C.ink }]}>{title}</Text>
    </Pressable>
  );
}

export function Back({ title, onPress }: { title: string; onPress(): void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.back}>
      <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M14.5 5l-7 7 7 7" stroke={C.ink} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
      <Text style={s.backText}>{title}</Text>
    </Pressable>
  );
}

export const H1 = ({ children, light }: { children: ReactNode; light?: boolean }) => <Text accessibilityRole="header" style={[s.h1, light && { color: C.white }]}>{children}</Text>;
export const P = ({ children, light, soft }: { children: ReactNode; light?: boolean; soft?: boolean }) => <Text style={[s.p, light && { color: C.white }, soft && { color: C.soft }]}>{children}</Text>;

/** Rundt billede med forbogstav. Rigtige billeder kommer senere sammen med verificering. */
export function Face({ name, size = 52 }: { name: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.sky, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.42, fontWeight: '700', color: C.ink }}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

export const SunDefs = () => (
  <Defs>
    <RadialGradient id="sun" cx="50%" cy="30%" r="75%"><Stop offset="0" stopColor="#fff3bd" /><Stop offset="0.5" stopColor="#ffd257" /><Stop offset="1" stopColor="#ff9f5a" /></RadialGradient>
    <RadialGradient id="halo"><Stop offset="0.3" stopColor="#fff1c2" stopOpacity={0.95} /><Stop offset="0.6" stopColor="#ffe0a3" stopOpacity={0.4} /><Stop offset="1" stopColor="#ffe0a3" stopOpacity={0} /></RadialGradient>
    <LinearGradient id="dawn" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#9fcbe6" /><Stop offset="0.55" stopColor="#d3e5ec" /><Stop offset="1" stopColor="#ffc3a1" /></LinearGradient>
    <LinearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#f2a08d" /><Stop offset="1" stopColor="#ffd79a" /></LinearGradient>
    <LinearGradient id="water" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#4f7ea8" /><Stop offset="0.5" stopColor="#21436f" /><Stop offset="1" stopColor="#152a47" /></LinearGradient>
  </Defs>
);

/** Landskabet bag velkomst og sunsetmatch. Havet begynder ved y = 440. */
export function Scene({ sky = 'dawn', sun = true, children }: { sky?: 'dawn' | 'dusk'; sun?: boolean; children?: ReactNode }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">
        <SunDefs />
        <Rect x={-300} y={-200} width={1000} height={650} fill={`url(#${sky})`} />
        {sun && <G><Circle cx={200} cy={345} r={240} fill="url(#halo)" /><Circle cx={200} cy={345} r={92} fill="url(#sun)" /></G>}
        <Path fill="#a9bfd0" d="M-300 410L0 392l58-30 50 22 66-40 74 44 60-26 92 32 300 20v60h-1000z" />
        <Path fill="#7299b8" d="M-300 430L0 424l46-20 70 18 60-10 80 14 70-30 74 24 300 10v50h-1000z" />
        <Rect x={-300} y={440} width={1000} height={900} fill="url(#water)" />
        {[130, 94, 101, 57, 46].map((w, i) => <Rect key={i} x={200 - w / 2 + ((i % 3) - 1) * 5} y={452 + i * 13} width={w} height={4} rx={2} fill="#ffd98a" opacity={0.95 - i * 0.08} />)}
        {children}
      </Svg>
    </View>
  );
}

const SKY = [[255, 226, 200], [185, 216, 236], [205, 226, 238], [252, 234, 208], [255, 207, 150], [247, 170, 150]];
export function skyColor(u: number) {
  const f = Math.max(0, Math.min(u, 0.999)) * (SKY.length - 1);
  const i = Math.floor(f);
  return `rgb(${SKY[i].map((c, j) => Math.round(c + (SKY[i + 1][j] - c) * (f - i))).join(',')})`;
}

/** Solen over havet. u går fra 0 (står op) til 1 (er gået ned). */
export function SunArc({ u, label }: { u: number; label: string }) {
  const a = Math.PI * (1 - u);
  const x = 170 + 150 * Math.cos(a);
  const y = 104 - 90 * Math.sin(a) + u ** 8 * 22;
  const r = 18 * (1 + 0.5 * u * u);
  return (
    <Svg width="100%" height={128} viewBox="0 0 340 124" preserveAspectRatio="xMidYMax meet">
      <SunDefs />
      <Path d="M20 100A150 86 0 0 1 320 100" fill="none" stroke="#fff" strokeWidth={2.5} strokeDasharray="1 8" strokeLinecap="round" />
      <Circle cx={x} cy={y} r={r * 2.4} fill="url(#halo)" />
      <Circle cx={x} cy={y} r={r} fill="url(#sun)" />
      <Circle cx={x} cy={y} r={r} fill="#e0475a" opacity={Math.max(0, (u - 0.7) / 0.3) * 0.85} />
      <Path fill="#7299b8" d="M-60 102L10 92l40 6 50-10 60 12 70-10 50 8 120-8v14H-60z" />
      <Rect x={-60} y={100} width={460} height={30} fill={C.sea} />
      {[48, 36, 18].map((w, i) => <Rect key={i} x={x - w / 2} y={104 + i * 7} width={w} height={3} rx={1.5} fill="#ffd98a" />)}
      <SvgText x={170} y={80} textAnchor="middle" fontSize={46} fontWeight="700" fill={C.ink}>{label}</SvgText>
    </Svg>
  );
}

/** Ja: solen står op af knappen. Nej: den går ned bag knappen. Ca. et sekund. */
export function VoteSun({ yes, from, to, onHit, onDone }: { yes: boolean; from: { x: number; y: number }; to: { x: number; y: number }; onHit(): void; onDone(): void }) {
  const t = useRef(new Animated.Value(0)).current;
  const cb = useRef({ onHit, onDone });
  cb.current = { onHit, onDone };
  useEffect(() => {
    const run = Animated.timing(t, { toValue: 1, duration: 1050, easing: Easing.linear, useNativeDriver: true });
    const hit = setTimeout(() => cb.current.onHit(), yes ? 0 : 900);
    run.start(({ finished }) => finished && cb.current.onDone());
    return () => { run.stop(); clearTimeout(hit); };
  }, [t, yes]);
  const [btn, mid] = [from, to];
  const at = yes ? [0, 0.15, 0.35, 0.62, 1] : [0, 0.22, 0.5, 0.88, 1];
  const mix = (k: 'x' | 'y', p: number) => btn[k] + (mid[k] - btn[k]) * p;
  const path = yes ? [0, 0.5, 0.86, 1, 1.03] : [1, 1, 0.78, 0, 0];
  const size = yes ? [0.45, 0.74, 0.94, 1, 1.2] : [0.7, 1, 0.88, 0.45, 0.3];
  const fade = yes ? [1, 1, 1, 1, 0] : [0, 1, 1, 1, 0];
  const line = (v: number[]) => t.interpolate({ inputRange: at, outputRange: v });
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: -126, top: -126, width: 252, height: 252, opacity: line(fade), transform: [{ translateX: line(path.map((p) => mix('x', p))) }, { translateY: line(path.map((p) => mix('y', p))) }, { scale: line(size) }] }}>
      <Svg width={252} height={252} viewBox="0 0 252 252">
        <SunDefs />
        <Circle cx={126} cy={126} r={124} fill="url(#halo)" opacity={yes ? 1 : 0.5} />
        <Circle cx={126} cy={126} r={56} fill={yes ? 'url(#sun)' : '#f58a5e'} />
      </Svg>
    </Animated.View>
  );
}

/** To halve sole, der smelter sammen. */
export function MergingSun({ left, right, size = 220 }: { left: string; right: string; size?: number }) {
  const t = useRef(new Animated.Value(0)).current;
  const [shine, setShine] = useState(false);
  useEffect(() => {
    const run = Animated.timing(t, { toValue: 1, duration: 1000, easing: Easing.inOut(Easing.cubic), useNativeDriver: true });
    run.start(() => setShine(true));
    return () => run.stop();
  }, [t]);
  const half = (side: -1 | 1, name: string) => (
    <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [side * 190, 0] }) }] }}>
      <Svg width={size} height={size} viewBox="-110 -110 220 220">
        <Path d={side < 0 ? 'M.5-80A80 80 0 0 0 .5 80z' : 'M-.5-80A80 80 0 0 1-.5 80z'} fill={side < 0 ? '#ffd257' : '#ff9f5a'} />
        <Circle cx={side * 38} cy={0} r={29} fill={C.white} />
        <SvgText x={side * 38} y={10} textAnchor="middle" fontSize={28} fontWeight="700" fill={C.ink}>{name.slice(0, 1).toUpperCase()}</SvgText>
      </Svg>
    </Animated.View>
  );
  return (
    <View style={{ width: size, height: size }} accessibilityLabel={`${left} og ${right} har et sunsetmatch`}>
      {shine && (
        <Svg style={{ position: 'absolute' }} width={size} height={size} viewBox="-110 -110 220 220">
          {Array.from({ length: 14 }, (_, i) => ((i + 0.5) * Math.PI) / 7).map((a) => <Path key={a} d={`M${92 * Math.cos(a)} ${92 * Math.sin(a)}L${106 * Math.cos(a)} ${106 * Math.sin(a)}`} stroke="#fff3bd" strokeWidth={6} strokeLinecap="round" />)}
        </Svg>
      )}
      {half(-1, left)}
      {half(1, right)}
    </View>
  );
}

const s = StyleSheet.create({
  button: { minHeight: 56, borderRadius: 28, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 17, fontWeight: '600' },
  back: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, paddingLeft: 12, paddingRight: 18, borderRadius: 24, backgroundColor: C.pale },
  backText: { fontSize: 17, fontWeight: '600', color: C.ink },
  h1: { fontSize: 32, lineHeight: 37, fontWeight: '700', letterSpacing: -0.6, color: C.ink },
  p: { fontSize: 17, lineHeight: 24, color: C.ink },
});
