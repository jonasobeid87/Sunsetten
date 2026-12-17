import { useEffect, useRef } from 'react';
export const { RTCPeerConnection, RTCSessionDescription, MediaStream } = window;
export const mediaDevices = { getUserMedia: (c) => (navigator.mediaDevices ? navigator.mediaDevices.getUserMedia({ ...c, audio: { echoCancellation: true, noiseSuppression: true } }) : Promise.reject(new Error('no_camera'))) };
const streams = new Map();
MediaStream.prototype.toURL = function () { streams.set(this.id, this); return this.id; };
/** Eget billede spejles og er uden lyd. Den andens billede har lyd. */
export function RTCView({ streamURL, style, mirror }) {
  const v = useRef(null);
  useEffect(() => { const e = v.current; e.srcObject = streams.get(streamURL); e.play().catch(() => {}); return () => { e.srcObject = null; }; }, [streamURL]);
  return <video ref={v} muted={!!mirror} autoPlay playsInline data-remote={!mirror} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: mirror ? 'scaleX(-1)' : undefined, ...style }} />;
}
