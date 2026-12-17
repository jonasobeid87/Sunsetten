import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, type Person } from './api';
import { INTERESTS } from './questions';
import { Back, Button, C, H1, P } from './ui';

export function Profile({ me, onDone, onDeleted, onBack }: { me: Person | null; onDone(p: Person): void; onDeleted(): void; onBack?(): void }) {
  const thisYear = new Date().getFullYear();
  const [name, setName] = useState(me?.name ?? '');
  const [year, setYear] = useState(me ? String(thisYear - me.age) : '');
  const [interest, setInterest] = useState(me?.interest ?? -1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const yearField = useRef<TextInput>(null);

  const save = async () => {
    const y = Number(year);
    if (!/^\d{4}$/.test(year) || y < 1920 || y > thisYear) return setError('Skriv dit fødselsår med fire tal.');
    if (thisYear - y < 19) return setError(`Du skal være fyldt 18 år. Derfor skal du være født i ${thisYear - 19} eller før.`);
    setBusy(true);
    try {
      onDone(await api.saveProfile(name.trim(), y, interest));
    } catch {
      setError('Profilen blev ikke gemt. Tjek internettet, og prøv igen.');
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api.deleteMe();
      onDeleted();
    } catch {
      setError('Kontoen blev ikke slettet. Prøv igen.');
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.white }}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 22, gap: 16, flexGrow: 1 }}>
          {onBack && <Back title="Tilbage" onPress={onBack} />}
          <H1>Hvem er du?</H1>
          <P soft>Andre ser dit fornavn og din alder.</P>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1.3 }}>
              <Text style={s.label}>Fornavn</Text>
              <TextInput accessibilityLabel="Fornavn" value={name} onChangeText={setName} maxLength={24} autoComplete="given-name" returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => yearField.current?.focus()} style={s.input} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.label}>Fødselsår</Text>
              <TextInput ref={yearField} accessibilityLabel="Fødselsår" value={year} onChangeText={(t) => { setYear(t); setError(''); }} maxLength={4} keyboardType="number-pad" placeholder="1994" placeholderTextColor={C.soft} style={s.input} />
            </View>
          </View>
          <Text style={[s.label, { marginBottom: -6 }]}>Hvad kan du tale om i timevis?</Text>
          <View style={s.chips}>
            {INTERESTS.map((t, i) => (
              <Pressable key={t} accessibilityRole="radio" accessibilityState={{ checked: interest === i }} onPress={() => setInterest(i)} style={[s.chip, interest === i && { backgroundColor: C.sea }]}>
                <Text style={[s.chipText, interest === i && { color: C.white }]}>{t}</Text>
              </Pressable>
            ))}
          </View>
          {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
          <Button title={me ? 'Gem' : 'Næste'} disabled={busy || !name.trim() || !year || interest < 0} onPress={save} />
          {me && !deleting && <Pressable accessibilityRole="button" onPress={() => setDeleting(true)} style={s.link}><Text style={s.linkText}>Slet min konto</Text></Pressable>}
          {deleting && (
            <View style={s.danger}>
              <P>Din profil, dine sunsetmatches og alle beskeder bliver slettet. Det kan ikke fortrydes.</P>
              <Button title="Slet alt" disabled={busy} onPress={remove} />
              <Button title="Behold min konto" kind="white" onPress={() => setDeleting(false)} />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 16, fontWeight: '600', color: C.ink, marginBottom: 6 },
  input: { minHeight: 54, borderWidth: 1.5, borderColor: '#7b90a6', borderRadius: 12, paddingHorizontal: 14, fontSize: 17, color: C.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 46, paddingHorizontal: 17, borderRadius: 23, backgroundColor: C.pale, justifyContent: 'center' },
  chipText: { fontSize: 16, fontWeight: '500', color: C.ink },
  error: { color: C.berry, fontSize: 16, fontWeight: '600' },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  linkText: { fontSize: 16, color: C.soft, textDecorationLine: 'underline' },
  danger: { gap: 12, padding: 16, borderRadius: 16, backgroundColor: C.pale },
});
