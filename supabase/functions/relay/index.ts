// Giver en indlogget bruger kortvarig adgang til videoserveren (TURN), så video også virker på mobildata.
// Nøglerne ligger som hemmeligheder i Supabase og sendes aldrig til appen.
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const auth = req.headers.get('Authorization') ?? '';
  const user = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' },
  });
  if (!user.ok) return json({ error: 'not_signed_in' }, 401);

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
