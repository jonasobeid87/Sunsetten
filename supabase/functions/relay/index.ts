// Giver en indlogget bruger kortvarig adgang til videoserveren (TURN), så video også virker på mobildata.
// Kun for den, der står i kø, er på en date eller har et sunsetmatch. Nøglerne sendes aldrig til appen.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const auth = req.headers.get('Authorization') ?? '';
  const ok = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/may_relay`, {
    method: 'POST',
    headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '', 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!ok.ok) return json({ error: 'not_signed_in' }, 401);
  if ((await ok.json()) !== true) return json({ iceServers: null });

  const id = Deno.env.get('TURN_KEY_ID')?.trim(), token = Deno.env.get('TURN_KEY_API_TOKEN')?.trim();
  if (!id || !token) {
    console.log('turn: mangler nøgler');
    return json({ iceServers: null });
  }
  const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ttl: 7200 }),
  });
  if (!r.ok) {
    console.error('turn: afvist', r.status);
    return json({ iceServers: null });
  }
  const { iceServers } = await r.json();
  console.log('turn: ok');
  return json({ iceServers });
});
