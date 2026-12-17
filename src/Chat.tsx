import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, watchMessages, type Match, type Message, type Person } from './api';
import { icebreaker } from './questions';
import { Back, Button, C, Face, H1, P } from './ui';

export function Matches({ matches, onOpen, onFind }: { matches: Match[]; onOpen(m: Match): void; onFind(): void }) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 22, gap: 4 }}>
        <H1>Sunsetmatches</H1>
        {matches.length === 0 && (
          <View style={{ gap: 18, marginTop: 10 }}>
            <P>Her samler vi dem, hvor I begge sagde ja.</P>
            <Button title="Find en date" onPress={onFind} />
          </View>
        )}
        {matches.map((m) => (
          <Pressable key={m.id} accessibilityRole="button" onPress={() => onOpen(m)} style={s.row}>
            <Face name={m.other.name} size={60} />
            <View style={{ flex: 1 }}>
              <Text style={s.name}>{m.other.name}, {m.other.age}</Text>
              <Text numberOfLines={1} style={[s.last, m.unread > 0 && { color: C.ink, fontWeight: '600' }]}>{m.last ? (m.mine ? 'Dig: ' : '') + m.last : 'Sig hej, mens I husker hinanden'}</Text>
            </View>
            {m.unread > 0 && <Text style={s.badge} accessibilityLabel={`${m.unread} ulæste`}>{m.unread}</Text>}
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Chat({ me, match, onBack }: { me: Person; match: Match; onBack(): void }) {
  const [list, setList] = useState<Message[] | null>(null);
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  const [menu, setMenu] = useState(false);
  const log = useRef<ScrollView>(null);
  const { other } = match;

  const load = useCallback(() => {
    api.messages(match.id).then((m) => { setList(m); void api.markRead(match.id).catch(() => {}); }, () => {});
  }, [match.id]);
  useEffect(() => { load(); return watchMessages(`chat:${match.id}`, match.id, load); }, [match.id, load]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => { onBack(); return true; });
    return () => back.remove();
  }, [onBack]);

  const send = async (body: string) => {
    const b = body.trim();
    if (!b) return;
    setText('');
    setFailed(false);
    try {
      await api.send(match.id, b);
      load();
    } catch {
      setText(b);
      setFailed(true);
    }
  };
  const remove = async (report: boolean) => {
    try {
      await api.block(other.id, report);
      onBack();
    } catch {
      setMenu(false);
      setFailed(true);
    }
  };

  const idea = icebreaker(match.id, other, me.interest).question;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.white }}>
      <View style={s.head}>
        <Back title="Tilbage" onPress={onBack} />
        <Text style={[s.name, { flex: 1 }]} numberOfLines={1}>{other.name}</Text>
        <Pressable accessibilityRole="button" onPress={() => setMenu(true)} style={s.more}><Text style={s.moreText}>Fjern</Text></Pressable>
      </View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView ref={log} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, gap: 8 }} onContentSizeChange={() => log.current?.scrollToEnd({ animated: false })}>
          <Text style={s.small}>I har et sunsetmatch</Text>
          {list?.map((m) => {
            const mine = m.sender === me.id;
            return (
              <View key={m.id} style={[s.bubble, mine && s.mine]}>
                <Text style={[s.body, mine && { color: C.white }]}>{m.body}</Text>
              </View>
            );
          })}
        </ScrollView>
        {list?.length === 0 && <Pressable accessibilityRole="button" onPress={() => void send(idea)} style={s.idea}><Text style={s.ideaText}>{idea}</Text></Pressable>}
        {failed && <Text accessibilityRole="alert" style={s.failed}>Det gik ikke igennem. Tjek internettet, og prøv igen.</Text>}
        <View style={s.compose}>
          <TextInput accessibilityLabel="Besked" value={text} onChangeText={setText} placeholder={`Skriv til ${other.name}`} placeholderTextColor={C.soft} maxLength={500} returnKeyType="send" submitBehavior="submit" onSubmitEditing={() => void send(text)} style={s.input} />
          <Button title="Send" disabled={!text.trim()} onPress={() => void send(text)} style={{ minHeight: 48 }} />
        </View>
      </KeyboardAvoidingView>
      {menu && (
        <View style={s.shade}>
          <View style={s.sheet}>
            <H1>Vil du fjerne {other.name}?</H1>
            <P>Jeres samtale lukker, og I møder ikke hinanden igen. Anmelder du, ser vi på sagen.</P>
            <Button title="Fjern sunsetmatch" kind="soft" onPress={() => void remove(false)} />
            <Button title="Anmeld og bloker" onPress={() => void remove(true)} />
            <Button title="Fortryd" kind="soft" onPress={() => setMenu(false)} />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  name: { fontSize: 19, fontWeight: '700', color: C.ink },
  last: { fontSize: 16, color: C.soft, marginTop: 2 },
  badge: { minWidth: 24, paddingHorizontal: 7, borderRadius: 12, overflow: 'hidden', backgroundColor: C.berry, color: C.white, fontSize: 14, lineHeight: 24, textAlign: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line },
  more: { minHeight: 44, justifyContent: 'center' },
  moreText: { fontSize: 16, color: C.soft, textDecorationLine: 'underline' },
  small: { textAlign: 'center', fontSize: 15, color: C.soft, marginBottom: 8 },
  bubble: { maxWidth: '82%', alignSelf: 'flex-start', paddingVertical: 10, paddingHorizontal: 15, borderRadius: 18, backgroundColor: C.pale },
  mine: { alignSelf: 'flex-end', backgroundColor: C.sea },
  body: { fontSize: 17, lineHeight: 23, color: C.ink },
  idea: { alignSelf: 'flex-start', marginHorizontal: 16, marginBottom: 10, minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 22, borderWidth: 1.5, borderColor: C.sea },
  ideaText: { fontSize: 16, color: C.ink },
  failed: { color: C.berry, fontSize: 15, fontWeight: '600', paddingHorizontal: 18, paddingBottom: 8 },
  compose: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  input: { flex: 1, minHeight: 48, borderRadius: 24, borderWidth: 1.5, borderColor: '#7b90a6', paddingHorizontal: 16, fontSize: 17, color: C.ink },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: '#152a47b3', justifyContent: 'flex-end' },
  sheet: { backgroundColor: C.white, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 22, paddingBottom: 36, gap: 12 },
});
