import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { api, configured, signIn, watchMessages, type Match, type Person } from './api';
import { Button, C, H1, P, Scene } from './ui';
import { Profile } from './Profile';
import { Round } from './Round';
import { Chat, Matches } from './Chat';

type View_ = { at: 'home' } | { at: 'round' } | { at: 'matches' } | { at: 'profile' } | { at: 'chat'; match: Match };

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Main />
    </SafeAreaProvider>
  );
}

function Main() {
  const [me, setMe] = useState<Person | null>();
  const [failed, setFailed] = useState('');
  const [view, setView] = useState<View_>({ at: 'home' });
  const [matches, setMatches] = useState<Match[]>([]);

  const boot = useCallback(async () => {
    setFailed('');
    try {
      await signIn();
      setMe(await api.myProfile());
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    }
  }, []);
  useEffect(() => { if (configured) void boot(); }, [boot]);

  const refresh = useCallback(() => { api.matches().then(setMatches).catch(() => {}); }, []);
  const id = me?.id;
  useEffect(() => { if (id) return watchMessages('inbox', null, refresh); }, [id, refresh]);
  useEffect(() => { if (id && view.at !== 'round') refresh(); }, [id, view.at, refresh]);

  if (!configured) return <Notice title="Appen mangler sine nøgler" text="Lav filen .env ud fra .env.example, indsæt de to værdier fra Supabase, og byg appen igen." />;
  if (failed) return <Notice title="Der er ikke forbindelse" text={failed.includes('nonymous') ? 'Slå Anonymous sign-ins til i Supabase under Authentication.' : 'Tjek internettet, og prøv igen.'} detail={failed} retry={boot} />;
  if (me === undefined) return <View style={{ flex: 1 }}><Scene /></View>;
  if (!me || view.at === 'profile') return <Profile me={me} onDone={(p) => { setMe(p); setView({ at: 'home' }); }} onDeleted={() => { setMe(undefined); setMatches([]); setView({ at: 'home' }); void boot(); }} onBack={me ? () => setView({ at: 'home' }) : undefined} />;
  if (view.at === 'round') return <Round me={me} onExit={() => setView({ at: 'home' })} onChat={(match) => setView({ at: 'chat', match })} />;
  if (view.at === 'chat') return <Chat me={me} match={view.match} onBack={() => setView({ at: 'matches' })} />;

  const unread = matches.reduce((n, m) => n + m.unread, 0);
  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      {view.at === 'home' ? (
        <View style={{ flex: 1 }}>
          <Scene />
          <SafeAreaView edges={['top', 'left', 'right']} style={s.home}>
            <View>
              <Text style={s.brand}>SunsetTen</Text>
              <P>Hej {me.name}. Er du klar til 60 sekunder med en ny?</P>
            </View>
            <View style={{ gap: 12 }}>
              <Button title="Find en date" onPress={() => setView({ at: 'round' })} />
              <Button title="Ret min profil" kind="soft" onPress={() => setView({ at: 'profile' })} />
            </View>
          </SafeAreaView>
        </View>
      ) : (
        <Matches matches={matches} onOpen={(match) => setView({ at: 'chat', match })} onFind={() => setView({ at: 'round' })} />
      )}
      <SafeAreaView edges={['bottom']} style={s.nav}>
        {(['home', 'matches'] as const).map((at) => (
          <Pressable key={at} accessibilityRole="tab" accessibilityState={{ selected: view.at === at }} onPress={() => setView({ at })} style={[s.tab, view.at === at && { borderTopColor: C.sun }]}>
            <Text style={[s.tabText, view.at === at && { color: C.ink, fontWeight: '700' }]}>{at === 'home' ? 'Dates' : 'Sunsetmatches'}</Text>
            {at === 'matches' && unread > 0 && <Text style={s.badge} accessibilityLabel={`${unread} ulæste`}>{unread}</Text>}
          </Pressable>
        ))}
      </SafeAreaView>
    </View>
  );
}

function Notice({ title, text, detail, retry }: { title: string; text: string; detail?: string; retry?(): void }) {
  return (
    <SafeAreaView style={{ flex: 1, padding: 24, justifyContent: 'center', gap: 14, backgroundColor: C.white }}>
      <H1>{title}</H1>
      <P>{text}</P>
      {!!detail && <P soft>{detail}</P>}
      {retry && <Button title="Prøv igen" onPress={retry} />}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  home: { flex: 1, padding: 24, justifyContent: 'space-between' },
  brand: { fontSize: 54, fontWeight: '700', letterSpacing: -2.4, color: C.ink },
  nav: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: C.line, backgroundColor: C.white },
  tab: { flex: 1, minHeight: 58, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', borderTopWidth: 4, borderTopColor: 'transparent' },
  tabText: { fontSize: 16, fontWeight: '500', color: C.soft },
  badge: { minWidth: 22, paddingHorizontal: 6, borderRadius: 11, overflow: 'hidden', backgroundColor: C.berry, color: C.white, fontSize: 14, lineHeight: 22, textAlign: 'center' },
});
