// Webudgavens stedfortræder for react-native. Dækker kun det, SunsetTen bruger.
import React, { useEffect, useLayoutEffect, useRef, useState, forwardRef } from 'react';
const flat = (s) => Array.isArray(s) ? Object.assign({}, ...s.map(flat)) : s || {};
const css = (st) => { const s = { ...flat(st) }; const o = {};
  for (const [k, v] of Object.entries(s)) {
    if (k === 'paddingHorizontal') { o.paddingLeft ??= v; o.paddingRight ??= v; }
    else if (k === 'paddingVertical') { o.paddingTop ??= v; o.paddingBottom ??= v; }
    else if (k === 'marginHorizontal') { o.marginLeft = o.marginRight = v; }
    else if (k === 'marginVertical') { o.marginTop = o.marginBottom = v; }
    else if (k === 'lineHeight') o.lineHeight = v + 'px';
    else if (k === 'transform') o.transform = v.map((t) => Object.entries(t).map(([a, b]) => `${a}(${typeof b === 'number' && a.startsWith('translate') ? b + 'px' : b})`)).join(' ');
    else if (k === 'flex') o.flex = `${v} 1 0%`;
    else if (k === 'zIndex') o.zIndex = v; else o[k] = v; }
  for (const b of ['', 'Top', 'Bottom']) if (o[`border${b}Width`]) o[`border${b}Style`] = 'solid';
  return o; };
const base = { display: 'flex', flexDirection: 'column', position: 'relative', boxSizing: 'border-box', minWidth: 0, minHeight: 0, borderWidth: 0 };
const useLayout = (cb, ref) => { const c = useRef(cb); c.current = cb; useLayoutEffect(() => { if (!c.current) return; const f = () => { const e = ref.current; e && c.current({ nativeEvent: { layout: { x: e.offsetLeft, y: e.offsetTop, width: e.offsetWidth, height: e.offsetHeight } } }); }; const o = new ResizeObserver(f); o.observe(ref.current); f(); return () => o.disconnect(); }, []); };
export const View = ({ style, children, onLayout, pointerEvents, accessibilityLabel }) => { const r = useRef(); useLayout(onLayout, r); return <div ref={r} aria-label={accessibilityLabel} style={{ ...base, pointerEvents, ...css(style) }}>{children}</div>; };
export const Text = ({ style, children, accessibilityRole, numberOfLines, accessibilityLabel }) => <div aria-label={accessibilityLabel} role={accessibilityRole === 'header' ? 'heading' : accessibilityRole} style={{ ...css(style), ...(numberOfLines ? { overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' } : {}) }}>{children}</div>;
export const Pressable = ({ style, children, onPress, disabled, accessibilityRole }) => <div role={accessibilityRole} tabIndex={disabled ? -1 : 0} aria-disabled={!!disabled} onKeyDown={(e) => !disabled && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPress?.())} onClick={disabled ? undefined : onPress} style={{ ...base, cursor: 'pointer', ...css(typeof style === 'function' ? style({ pressed: false }) : style) }}>{children}</div>;
export const TextInput = forwardRef(({ style, value, onChangeText, accessibilityLabel, placeholder, onSubmitEditing, maxLength, keyboardType, returnKeyType }, r) => <input ref={r} aria-label={accessibilityLabel} placeholder={placeholder} value={value} maxLength={maxLength} inputMode={keyboardType === 'number-pad' ? 'numeric' : undefined} enterKeyHint={returnKeyType} autoComplete="off" onChange={(e) => onChangeText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onSubmitEditing?.()} style={{ boxSizing: 'border-box', width: '100%', borderStyle: 'solid', ...css(style) }} />);
export const ScrollView = forwardRef(({ style, contentContainerStyle, children, onContentSizeChange }, r) => { const e = useRef(); if (r) r.current = { scrollToEnd: () => (e.current.scrollTop = 1e6) }; useEffect(() => { onContentSizeChange?.(); }); return <div ref={e} style={{ ...base, overflowY: 'auto', flex: '1 1 0%', ...css(style) }}><div style={{ ...base, flexShrink: 0, ...css(contentContainerStyle) }}>{children}</div></div>; });
export const KeyboardAvoidingView = View;
export const StyleSheet = { create: (s) => s, absoluteFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } };
export const AppState = { addEventListener: (_, f) => { const g = () => f(document.hidden ? 'background' : 'active'); document.addEventListener('visibilitychange', g); return { remove: () => document.removeEventListener('visibilitychange', g) }; } };
export const BackHandler = { addEventListener: () => ({ remove() {} }) };
export const Linking = { openSettings: async () => {} };
export const Easing = { linear: (t) => t, cubic: (t) => t ** 3, inOut: (f) => (t) => (t < 0.5 ? f(2 * t) / 2 : 1 - f(2 * (1 - t)) / 2) };
class Value { constructor(v) { this.v = v; this.l = new Set(); } set(v) { this.v = v; this.l.forEach((f) => f()); } get() { return this.v; }
  interpolate({ inputRange: a, outputRange: b }) { for (let i = 1; i < a.length; i++) if (!(a[i] >= a[i - 1])) throw new Error('inputRange must increase'); if (a.length !== b.length) throw new Error('range length'); const s = this; return { root: s, get() { let i = 1; while (i < a.length - 1 && s.v > a[i]) i++; const t = Math.max(0, Math.min(1, (s.v - a[i - 1]) / (a[i] - a[i - 1]))); return b[i - 1] + (b[i] - b[i - 1]) * t; } }; } }
const AView = ({ style, ...p }) => { const [, f] = useState(0); const st = flat(style); const vals = [...Object.values(st), ...(st.transform || []).flatMap((t) => Object.values(t))].filter((x) => x?.get); useEffect(() => { const roots = new Set(vals.map((v) => v.root || v)); const g = () => f((n) => n + 1); roots.forEach((r) => r.l.add(g)); return () => roots.forEach((r) => r.l.delete(g)); }, []); const g = (v) => (v?.get ? v.get() : v); const o = {}; for (const k in st) o[k] = k === 'transform' ? st[k].map((t) => Object.fromEntries(Object.entries(t).map(([a, b]) => [a, g(b)]))) : g(st[k]); return <View {...p} style={o} />; };
export const Animated = { Value, View: AView, timing: (v, { toValue, duration, easing = (t) => t }) => { let go = true; return { start(cb) { const a = performance.now(), from = v.v; const step = () => { if (!go) return cb?.({ finished: false }); const t = Math.min(1, (performance.now() - a) / duration); v.set(from + (toValue - from) * easing(t)); t < 1 ? requestAnimationFrame(step) : cb?.({ finished: true }); }; requestAnimationFrame(step); }, stop() { go = false; } }; } };
