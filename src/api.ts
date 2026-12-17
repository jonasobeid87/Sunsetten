import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import type { Signal, Wire } from './call';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
export const configured = !!url && !!key;

export const supabase = createClient(url || 'https://mangler.supabase.co', key || 'mangler', {
  auth: { storage: localStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

export type Person = { id: string; name: string; age: number; interest: number };
export type DateInfo = {
  id: string;
  role: 'a' | 'b';
  status: 'connecting' | 'live' | 'vote' | 'done' | 'cancelled';
  now: number;
  starts_at: number | null;
  ends_at: number | null;
  vote_until: number | null;
  other: Person;
  match_id: string | null;
};
export type Match = { id: string; other: Person; last: string | null; mine: boolean | null; unread: number };
export type Message = { id: number; match_id: string; sender: string; body: string; created_at: string };

// Telefonernes ure kan gå forskelligt, så al tid regnes efter serverens ur.
let offset = 0;
let bestTrip = Infinity;
export const serverNow = () => Date.now() + offset;

async function rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  const sent = Date.now();
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  const trip = Date.now() - sent;
  const now = (data as { now?: number } | null)?.now;
  if (now && trip <= bestTrip) {
    bestTrip = trip;
    offset = now + trip / 2 - Date.now();
  }
  return data as T;
}

/** Logger ind uden e-mail. Giver brugerens id. */
export async function signIn(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const res = await supabase.auth.signInAnonymously();
  if (res.error || !res.data.user) throw new Error(res.error?.message ?? 'sign_in');
  return res.data.user.id;
}

export const api = {
  myProfile: () => rpc<Person | null>('my_profile'),
  saveProfile: (name: string, year: number, interest: number) =>
    rpc<Person>('save_profile', { p_name: name, p_birth_year: year, p_interest: interest }),
  joinQueue: () => rpc<DateInfo | null>('join_queue'),
  leaveQueue: () => rpc<void>('leave_queue'),
  ready: (id: string) => rpc<DateInfo>('date_ready', { p_date: id }),
  state: (id: string) => rpc<DateInfo>('date_state', { p_date: id }),
  leave: (id: string) => rpc<void>('leave_date', { p_date: id }),
  vote: (id: string, yes: boolean) => rpc<DateInfo>('vote', { p_date: id, p_yes: yes }),
  matches: () => rpc<Match[]>('my_matches'),
  markRead: (id: string) => rpc<void>('mark_read', { p_match: id }),
  block: (other: string, report: boolean) => rpc<void>('block_user', { p_other: other, p_report: report }),
  async deleteMe() {
    await rpc<void>('delete_me');
    await supabase.auth.signOut({ scope: 'local' });
  },
  async messages(match: string): Promise<Message[]> {
    const { data, error } = await supabase.from('messages').select('*').eq('match_id', match).order('id', { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    return (data as Message[]).reverse();
  },
  async send(match: string, body: string) {
    const { error } = await supabase.from('messages').insert({ match_id: match, body });
    if (error) throw new Error(error.message);
  },
};

/** Kalder onChange ved hver ny besked og hver gang forbindelsen er oppe igen. */
export function watchMessages(name: string, match: string | null, onChange: () => void) {
  const channel = supabase
    .channel(name)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', ...(match ? { filter: `match_id=eq.${match}` } : {}) }, onChange)
    .subscribe((status: string) => status === 'SUBSCRIBED' && onChange());
  return () => void supabase.removeChannel(channel);
}

/** Den lukkede kanal, hvor de to telefoner aftaler videoforbindelsen. */
export function openWire(dateId: string): Wire {
  let listener: (s: Signal) => void = () => {};
  let open = false;
  let closed = false;
  const channel = supabase.channel(`date:${dateId}`, { config: { private: true, broadcast: { self: false } } });
  channel.on('broadcast', { event: 'signal' }, (m: { payload: unknown }) => listener(m.payload as Signal));
  void supabase.realtime.setAuth().then(() => {
    if (!closed) channel.subscribe((status: string) => (open = status === 'SUBSCRIBED'));
  });
  return {
    send: (s) => void (open && channel.send({ type: 'broadcast', event: 'signal', payload: s })),
    onSignal: (fn) => (listener = fn),
    close: () => {
      closed = true;
      open = false;
      void supabase.removeChannel(channel);
    },
  };
}
