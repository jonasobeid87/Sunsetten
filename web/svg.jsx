import React from 'react';
const t = (T) => ({ children, ...p }) => <T {...p}>{children}</T>;
export default ({ style, children, ...p }) => <svg {...p} style={{ display: 'block', flexShrink: 0, ...style }}>{children}</svg>;
export const Circle = t('circle'), Defs = t('defs'), G = t('g'), LinearGradient = t('linearGradient'), Path = t('path'), RadialGradient = t('radialGradient'), Rect = t('rect'), Stop = t('stop'), Text = t('text');
