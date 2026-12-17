import { MediaStream, RTCPeerConnection, RTCSessionDescription, mediaDevices } from 'react-native-webrtc';

export type Signal = { kind: 'hello' } | { kind: 'offer' | 'answer'; sdp: string };
export type Wire = { send(s: Signal): void; onSignal(fn: (s: Signal) => void): void; close(): void };

const turn = process.env.EXPO_PUBLIC_TURN_URL;
const iceServers = [
  { urls: 'stun:stun.l.google.com:19302' },
  ...(turn ? [{ urls: turn, username: process.env.EXPO_PUBLIC_TURN_USER, credential: process.env.EXPO_PUBLIC_TURN_PASSWORD }] : []),
];

export const openCamera = (): Promise<MediaStream> =>
  mediaDevices.getUserMedia({ audio: true, video: { facingMode: 'user', width: 640, height: 480, frameRate: 24 } }) as Promise<MediaStream>;

export const closeCamera = (stream: MediaStream | null) => stream?.getTracks().forEach((t) => t.stop());

type Options = {
  role: 'a' | 'b';
  stream: MediaStream;
  wire: Wire;
  onRemote(stream: MediaStream): void;
  onConnected(): void;
  onLost(): void;
};

/**
 * Forbinder to telefoner direkte. b siger hello, til a svarer med et tilbud, og b svarer igen,
 * til forbindelsen er oppe. Alt kan sendes flere gange, så en tabt besked gør ikke noget.
 */
export function startCall({ role, stream, wire, onRemote, onConnected, onLost }: Options) {
  // Biblioteket har egne hændelsestyper, som skifter mellem versioner, derfor den løse type her.
  const pc = new RTCPeerConnection({ iceServers }) as any;
  let stopped = false;
  let connected = false;
  let mine = '';
  let gotRemote = false;
  let lost: ReturnType<typeof setTimeout> | undefined;

  stream.getTracks().forEach((t) => pc.addTrack(t, stream));
  pc.addEventListener('track', (e: any) => e.streams?.[0] && !stopped && onRemote(e.streams[0]));
  pc.addEventListener('connectionstatechange', () => {
    if (stopped) return;
    const state = pc.connectionState;
    clearTimeout(lost);
    if (state === 'connected' && !connected) {
      connected = true;
      onConnected();
    }
    if (state === 'failed') onLost();
    // Et kort udfald må gerne rette sig selv.
    if (state === 'disconnected') lost = setTimeout(() => !stopped && onLost(), 6000);
  });

  const describe = async (kind: 'offer' | 'answer') => {
    await pc.setLocalDescription(kind === 'offer' ? await pc.createOffer({}) : await pc.createAnswer());
    // Vent kort på netværksadresserne, så det hele kan sendes samlet.
    for (let i = 0; i < 25 && !stopped && pc.iceGatheringState !== 'complete'; i++) await new Promise((r) => setTimeout(r, 100));
    if (!stopped) mine = pc.localDescription.sdp;
  };
  const accept = async (kind: 'offer' | 'answer', sdp: string) => {
    gotRemote = true;
    await pc.setRemoteDescription(new RTCSessionDescription({ type: kind, sdp }));
  };
  const guard = (p: Promise<unknown>) => void p.catch(() => !stopped && onLost());

  wire.onSignal((s) => {
    if (stopped) return;
    if (role === 'a' && s.kind === 'hello' && mine && !gotRemote) wire.send({ kind: 'offer', sdp: mine });
    if (role === 'a' && s.kind === 'answer' && !gotRemote) guard(accept('answer', s.sdp));
    if (role === 'b' && s.kind === 'offer' && !gotRemote) guard(accept('offer', s.sdp).then(() => describe('answer')).then(() => wire.send({ kind: 'answer', sdp: mine })));
  });
  if (role === 'a') guard(describe('offer'));
  const beat = setInterval(() => {
    if (connected || role === 'a') return;
    if (mine) wire.send({ kind: 'answer', sdp: mine });
    else if (!gotRemote) wire.send({ kind: 'hello' });
  }, 1000);

  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(beat);
    clearTimeout(lost);
    wire.close();
    pc.close();
  };
}
