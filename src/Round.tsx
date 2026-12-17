import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RTCView, type MediaStream } from 'react-native-webrtc';
import InCallManager from 'react-native-incall-manager';
import * as Haptics from 'expo-haptics';
import { api, openWire, serverNow, type DateInfo, type Match, type Person } from './api';
import { closeCamera, openCamera, startCall } from './call';
import { icebreaker } from './questions';
import { Back, Button, C, H1, MergingSun, P, Scene, SunArc, VoteSun, skyColor } from './ui';

type Stage = { at: 'camera' } | { at: 'denied' } | { at: 'waiting'; note?: string } | { at: 'date'; date: DateInfo } | { at: 'match'; date: DateInfo };

/** Fra kameraet bliver åbnet, til man går tilbage: vent, date, svar og måske et sunsetmatch. */
export function Round({ me, onExit, onChat }: { me: Person; onExit(): void; onChat(m: Match): void }) {
  const [stage, setStage] = useState<Stage>({ at: 'camera' });
  const [stream, setStream] = useState<MediaStream | null>(null);
  const exit = useRef(onExit);
  exit.current = onExit;

  useEffect(() => {
    let gone = false;
    let opened: MediaStream | null = null;
    openCamera().then(
      (m) => {
        if (gone) return closeCamera(m);
        opened = m;
        setStream(m);
        setStage({ at: 'waiting' });
      },
      () => !gone && setStage({ at: 'denied' }),
    );
    InCallManager.start({ media: 'video' });
    InCallManager.setForceSpeakerphoneOn(true);
    InCallManager.setKeepScreenOn(true);
    const back = BackHandler.addEventListener('hardwareBackPress', () => { exit.current(); return true; });
    // Lægger man appen væk, slukker kameraet, og man forlader køen eller daten.
    const app = AppState.addEventListener('change', (state) => state === 'background' && exit.current());
    return () => {
      gone = true;
      closeCamera(opened);
      InCallManager.setKeepScreenOn(false);
      InCallManager.stop();
      back.remove();
      app.remove();
    };
  }, []);

  const waiting = stage.at === 'waiting';
  const pause = stage.at === 'waiting' && stage.note ? 3000 : 0;
  useEffect(() => {
    if (!waiting) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    // Giv tid til at læse beskeden fra den forrige date, før den næste begynder.
    const ask = async () => {
      try {
        const date = await api.joinQueue();
        if (alive && date) return setStage({ at: 'date', date });
      } catch { /* Prøver igen om lidt. */ }
      if (alive) timer = setTimeout(ask, 2000);
    };
    timer = setTimeout(ask, pause);
    return () => { alive = false; clearTimeout(timer); void api.leaveQueue().catch(() => {}); };
  }, [waiting, pause]);

  const over = useCallback((date: DateInfo | null, note?: string) => setStage(date?.match_id ? { at: 'match', date } : { at: 'waiting', note }), []);

  if (stage.at === 'match') {
    const { other, match_id } = stage.date;
    return (
      <View style={{ flex: 1 }}>
        <Scene sky="dusk" sun={false} />
        <SafeAreaView style={{ flex: 1, padding: 24, justifyContent: 'space-between' }}>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 90 }}><MergingSun left={me.name} right={other.name} /></View>
          <View style={{ gap: 12 }}>
            <H1 light>Dig og {other.name}</H1>
            <P light>I sagde begge ja. I har et sunsetmatch.</P>
            <Button title={`Skriv til ${other.name}`} onPress={() => onChat({ id: match_id!, other, last: null, mine: null, unread: 0 })} />
            <Button title="Mød en ny" kind="soft" onPress={() => setStage({ at: 'waiting' })} />
          </View>
        </SafeAreaView>
      </View>
    );
  }
  if (stage.at === 'date' && stream) return <DateView key={stage.date.id} me={me} first={stage.date} stream={stream} onOver={over} />;
  if (stage.at === 'denied') {
    return (
      <SafeAreaView style={{ flex: 1, padding: 24, gap: 14, backgroundColor: C.white }}>
        <Back title="Tilbage" onPress={onExit} />
        <H1>Vi kan ikke se dig</H1>
        <P>Giv SunsetTen adgang til kamera og mikrofon i telefonens indstillinger, og prøv igen.</P>
        <Button title="Åbn indstillinger" onPress={() => void Linking.openSettings()} />
      </SafeAreaView>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.sea }}>
      {stream && <RTCView streamURL={stream.toURL()} style={StyleSheet.absoluteFill} objectFit="cover" mirror />}
      <SafeAreaView style={{ flex: 1, justifyContent: 'space-between' }}>
        <View style={{ padding: 18 }}><Back title="Stop" onPress={onExit} /></View>
        <View style={s.low}>
          <H1 light>{stage.at === 'camera' ? 'Vi tænder kameraet' : 'Vi finder en til dig'}</H1>
          <P light>{(stage.at === 'waiting' && stage.note) || 'Daten begynder af sig selv, når den anden er klar.'}</P>
        </View>
      </SafeAreaView>
    </View>
  );
}

function DateView({ me, first, stream, onOver }: { me: Person; first: DateInfo; stream: MediaStream; onOver(d: DateInfo | null, note?: string): void }) {
  const [date, setDate] = useState(first);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [now, setNow] = useState(serverNow());
  const [vote, setVote] = useState<boolean | null>(null);
  const [sunGone, setSunGone] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [panel, setPanel] = useState({ y: 0, height: 0 });
  const stop = useRef<() => void>(() => {});
  const ended = useRef(false);
  const other = date.other;
  const ice = icebreaker(date.id, other, me.interest);

  const finish = useCallback((d: DateInfo | null, note?: string) => {
    if (ended.current) return;
    ended.current = true;
    stop.current();
    onOver(d, note);
  }, [onOver]);

  // Videoforbindelsen
  useEffect(() => {
    let mounted = true;
    stop.current = startCall({
      role: first.role,
      stream,
      wire: openWire(first.id),
      onRemote: setRemote,
      onConnected: () => {
        const ready = () => api.ready(first.id).then((d) => mounted && setDate(d), () => { if (mounted) setTimeout(ready, 1000); });
        ready();
      },
      onLost: () => {
        if (!mounted) return;
        void api.leave(first.id).catch(() => {});
        finish(null, 'Forbindelsen røg. Vi finder en ny til dig.');
      },
    });
    return () => {
      mounted = false;
      stop.current();
      if (!ended.current) void api.leave(first.id).catch(() => {});
    };
  }, [first, stream, finish]);

  useEffect(() => {
    const tick = setInterval(() => setNow(serverNow()), 100);
    return () => clearInterval(tick);
  }, []);

  const started = date.starts_at !== null && now >= date.starts_at;
  const total = date.starts_at && date.ends_at ? date.ends_at - date.starts_at : 1;
  const u = started ? Math.min(1, (now - date.starts_at!) / total) : 0;
  const voting = date.ends_at !== null && now >= date.ends_at;

  // Serveren bestemmer. Spørg oftere, når der snart sker noget.
  const speed = date.status === 'live' && !voting ? 2500 : 800;
  useEffect(() => {
    const poll = setInterval(() => {
      api.state(first.id).then((d) => {
        setDate(d);
        if (d.status === 'cancelled') finish(null, d.starts_at ? `${d.other.name} forlod daten. Vi finder en ny til dig.` : 'I fik ikke forbindelse. Vi finder en ny til dig.');
      }, () => {});
    }, speed);
    return () => clearInterval(poll);
  }, [first.id, speed, finish]);

  // Når solen er nede, lukker videoen hos begge.
  useEffect(() => { if (voting) { stop.current(); setReporting(false); } }, [voting]);

  const answer = useCallback((yes: boolean, touched: boolean) => {
    setVote((had) => {
      if (had !== null) return had;
      const send = (left: number): Promise<void> => api.vote(first.id, yes).then(setDate, () => (left ? new Promise<void>((r) => setTimeout(r, 400)).then(() => send(left - 1)) : undefined));
      void send(6);
      if (!touched) setSunGone(true);
      return yes;
    });
  }, [first.id]);
  const left = date.vote_until ? Math.max(0, (date.vote_until - now) / 1000) : 6;
  useEffect(() => { if (voting && left <= 0) answer(false, false); }, [voting, left, answer]);
  useEffect(() => {
    if (date.status !== 'done' || vote === null || !sunGone) return;
    if (date.match_id) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    finish(date, 'Solen gik ned. En ny står op om lidt.');
  }, [date, vote, sunGone, finish]);

  const block = async () => {
    await api.block(other.id, true).catch(() => {});
    finish(null, 'Tak. I møder ikke hinanden igen.');
  };

  const mid = { x: size.width / 2, y: size.height / 2 };
  const buttonAt = { x: size.width * (vote ? 0.73 : 0.27), y: panel.y + panel.height - 62 };
  return (
    <View style={{ flex: 1, backgroundColor: C.sea }} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <View style={{ flex: 1, backgroundColor: C.sky }}>
        {!voting && (
          <SafeAreaView edges={['top']} style={{ backgroundColor: skyColor(u) }}>
            <View style={s.head}>
              <Text style={s.name}>{other.name}, {other.age}</Text>
              <Pressable accessibilityRole="button" onPress={() => setReporting(true)} style={s.report}><Text style={s.reportText}>Anmeld</Text></Pressable>
            </View>
            <SunArc u={u} label={started ? String(Math.max(0, Math.ceil((date.ends_at! - now) / 1000))) : ''} />
          </SafeAreaView>
        )}
        <View style={{ flex: 1, overflow: 'hidden' }}>
          {voting ? (
            <View style={s.bye}><Text style={s.initial}>{other.name.slice(0, 1).toUpperCase()}</Text></View>
          ) : (
            <>
              {remote && <RTCView streamURL={remote.toURL()} style={StyleSheet.absoluteFill} objectFit="cover" />}
              {!started && <View style={s.connecting}><P>{remote ? 'Solen står op nu' : `Vi forbinder dig med ${other.name}`}</P></View>}
              <View style={s.me}><RTCView streamURL={stream.toURL()} style={{ flex: 1 }} objectFit="cover" mirror zOrder={1} /></View>
            </>
          )}
        </View>
      </View>
      <View style={s.low} onLayout={(e) => setPanel(e.nativeEvent.layout)}>
        {voting ? (
          <>
            <H1 light>Vil du tale mere med {other.name}?</H1>
            <View style={s.timer}><View style={{ height: 5, width: `${vote === null ? Math.min(100, (left / 6) * 100) : 0}%`, backgroundColor: C.sun }} /></View>
            <View style={{ flexDirection: 'row', gap: 12, zIndex: 3 }}>
              <Button title="Nej" kind="white" disabled={vote !== null} onPress={() => answer(false, true)} chosen={vote === false} style={s.vote} />
              <Button title="Ja" kind="sun" disabled={vote !== null} onPress={() => answer(true, true)} chosen={vote === true} style={s.vote} />
            </View>
          </>
        ) : (
          <>
            <H1 light>{ice.question}</H1>
            <P light>{ice.why}</P>
          </>
        )}
      </View>
      {vote !== null && !sunGone && size.width > 0 && (
        <VoteSun yes={vote} from={buttonAt} to={mid}
          onHit={() => void Haptics.impactAsync(vote ? Haptics.ImpactFeedbackStyle.Light : Haptics.ImpactFeedbackStyle.Soft).catch(() => {})}
          onDone={() => setSunGone(true)} />
      )}
      {reporting && (
        <View style={s.shade}>
          <View style={s.sheet}>
            <H1>Vil du anmelde {other.name}?</H1>
            <P>I bliver adskilt med det samme og møder ikke hinanden igen. Vi ser på sagen.</P>
            <Button title="Anmeld og bloker" onPress={block} />
            <Button title="Fortryd" kind="soft" onPress={() => setReporting(false)} />
          </View>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  low: { backgroundColor: C.sea, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 34, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: -14, zIndex: 1 },
  name: { fontSize: 18, fontWeight: '700', color: C.ink },
  report: { minHeight: 44, justifyContent: 'center' },
  reportText: { fontSize: 16, color: C.ink, textDecorationLine: 'underline' },
  me: { position: 'absolute', right: 16, bottom: 16, width: 84, height: 112, borderRadius: 14, borderWidth: 3, borderColor: C.white, overflow: 'hidden' },
  connecting: { position: 'absolute', left: 20, right: 20, top: 20, padding: 16, borderRadius: 16, backgroundColor: C.pale, alignItems: 'center' },
  bye: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 150, fontWeight: '700', color: C.sea, opacity: 0.35 },
  timer: { height: 5, borderRadius: 3, backgroundColor: '#48688f', overflow: 'hidden', marginVertical: 10 },
  vote: { flex: 1, minHeight: 64, borderRadius: 32 },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: '#152a47b3', justifyContent: 'flex-end', zIndex: 5 },
  sheet: { backgroundColor: C.white, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 22, paddingBottom: 36, gap: 12 },
});
