// Nova -> Jira bridge. READ-ONLY on Nova: it only reads nova-phone's data files and never writes,
// restarts or changes Nova. Every new finished call is posted to the Forge web trigger.
// Run: node bridge/bridge.js        (keeps watching)
//      node bridge/bridge.js --demo (sends one made-up test call, then exits)
const fs = require('fs');
const path = require('path');

const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const { NOVA_JIRA_URL, NOVA_SECRET } = process.env;
const DATA = process.env.NOVA_DATA || 'C:/Users/reiga/Projects/nova-phone/data';
const STATE = path.join(__dirname, 'state.json');
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

// Calls newer than `since`, oldest first, each with the booking made during that call (if any).
function newCalls(callers, bookings, since) {
  const out = [];
  for (const [phone, c] of Object.entries(callers)) {
    for (const call of c.calls || []) {
      if (!(call.at > since)) continue;
      const start = new Date(new Date(call.at) - 60 * 60e3).toISOString(); // a booking up to an hour before the call ended belongs to it
      const booking = bookings.find(b => b.phone === phone && b.bookedAt <= call.at && b.bookedAt >= start) || null;
      out.push({ name: c.name || booking?.name || '', phone, topic: call.topic, summary: call.summary, at: call.at, booking });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

const local = iso => new Date(iso).toLocaleString('sv-SE', { timeZone: 'America/Edmonton' }).slice(0, 16).replace(' ', 'T');

async function send(call) {
  call = { ...call, atLocal: local(call.at) };
  const res = await fetch(NOVA_JIRA_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-nova-secret': NOVA_SECRET }, body: JSON.stringify(call) });
  const body = await res.text();
  if (!res.ok) throw new Error(`${res.status} ${body}`);
  return body;
}

async function tick() {
  const state = read(STATE, null) || { since: new Date().toISOString() }; // first run: only calls from now on
  const calls = newCalls(read(path.join(DATA, 'callers.json'), {}), read(path.join(DATA, 'bookings.json'), []), state.since);
  for (const call of calls) {
    try { console.log(new Date().toLocaleTimeString(), call.topic, '->', await send(call)); }
    catch (e) { console.error('send failed, will retry:', e.message); break; } // keep order; retry next tick
    state.since = call.at;
  }
  fs.writeFileSync(STATE, JSON.stringify(state));
}

if (require.main === module) {
  if (!NOVA_JIRA_URL || !NOVA_SECRET) { console.error('Set NOVA_JIRA_URL and NOVA_SECRET in bridge/.env'); process.exit(1); }
  if (process.argv.includes('--demo')) {
    const when = local(new Date(Date.now() + 2 * 3600e3).toISOString()).slice(0, 13) + ':00';
    send({ name: 'Test Caller', phone: '+15875550100', topic: 'gas smell near furnace', summary: 'Caller smells gas by the furnace in the basement and wants someone out today. Nova told them to leave the house and call the gas company first.', at: new Date().toISOString(), booking: { when, kind: 'callback', address: '123 Test St NW' } })
      .then(r => console.log('created', r), e => { console.error(e.message); process.exit(1); });
  } else {
    console.log('Watching', DATA, 'every 15 s (read-only)');
    tick(); setInterval(tick, 15e3);
  }
}

module.exports = { newCalls };
