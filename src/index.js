import api, { route } from '@forge/api';
import Resolver from '@forge/resolver';
const { urgency, isVip, CALLBACK_HOURS } = require('./urgency');

const PROJECT = process.env.NOVA_PROJECT || 'NOVA';
const ISSUE_TYPE = process.env.NOVA_ISSUE_TYPE || 'Task';
const PROP = 'nova.call';
const SETTINGS = 'nova.settings';
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': ['application/json'] }, body: JSON.stringify(body) });
const str = (v, max) => String(v ?? '').slice(0, max);
const jira = (path, method = 'GET', body) => api.asApp().requestJira(path, {
  method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, ...(body && { body: JSON.stringify(body) }),
});
const para = text => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] });
const bold = (label, text) => ({ type: 'paragraph', content: [{ type: 'text', text: label + ': ', marks: [{ type: 'strong' }] }, { type: 'text', text: text || '-' }] });

// Pretty time for a Nova booking ("2026-12-28T13:00" is local business time).
function spoken(when) {
  if (!when) return '';
  const d = new Date(when + ':00Z');
  return d.toLocaleString('en-CA', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

// Local "YYYY-MM-DDTHH:MM" plus some hours, same format.
const addHours = (local, h) => new Date(Date.parse(local + ':00Z') + h * 3600e3).toISOString().slice(0, 16);

// Per-project settings, kept as a Jira project property (saved from the Nova calls page by a project admin).
async function getSettings(project) {
  const res = await jira(route`/rest/api/3/project/${project}/properties/${SETTINGS}`);
  const v = res.ok ? (await res.json()).value || {} : {};
  return { mode: v.mode === 'it' ? 'it' : 'trades', vips: Array.isArray(v.vips) ? v.vips : [], space: str(v.space, 50) };
}
// ---------- Web trigger: Nova (via the bridge) posts one finished call here ----------
export async function intake(req) {
  const secret = process.env.NOVA_SECRET;
  if (!secret || req.headers?.['x-nova-secret']?.[0] !== secret) return json(401, { error: 'bad secret' });
  let c;
  try { c = JSON.parse(req.body || '{}'); } catch { return json(400, { error: 'body must be JSON' }); }
  try { return json(201, await createCall(c, PROJECT)); }
  catch (e) { console.error(e.message); return json(502, { error: 'Jira refused the issue' }); }
}

// Turns one call into a Jira issue in `project`. Shared by the web trigger and the "Send a test call" button.
async function createCall(c, project) {
  const call = {
    name: str(c.name, 80) || 'Unknown caller',
    phone: str(c.phone, 20),
    topic: str(c.topic, 80) || 'Phone call',
    summary: str(c.summary, 1000),
    at: str(c.at, 30) || new Date().toISOString(),
    atLocal: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(c.atLocal) ? c.atLocal : '', // business local time, from the bridge (Forge's time zone data is off by an hour)
    booking: c.booking?.when ? { when: str(c.booking.when, 16), kind: str(c.booking.kind, 20), address: str(c.booking.address, 200) } : null,
  };
  const set = await getSettings(project);
  const vip = isVip(set.vips, call.name, call.phone);
  const u = urgency(`${call.topic} ${call.summary} ${c.booking?.reason || ''}`, set.mode, vip);
  Object.assign(call, { urgency: u.level, label: u.label, why: u.why, vip, mode: set.mode });
  const local = call.atLocal || call.at.slice(0, 16);
  call.callBackBy = addHours(local, CALLBACK_HOURS[u.level]);

  const fields = {
    project: { key: project },
    issuetype: { name: ISSUE_TYPE },
    summary: `${set.mode === 'it' ? u.label + ': ' : u.level === 'Urgent' ? 'URGENT: ' : ''}${vip ? 'VIP ' : ''}${call.topic} - ${call.name}`.slice(0, 250),
    labels: ['nova-call', ...(u.level === 'Urgent' ? ['urgent'] : []), ...(vip ? ['vip'] : []), ...(call.booking ? ['booked'] : [])],
    description: {
      type: 'doc', version: 1, content: [
        para(call.summary),
        bold('Caller', `${call.name} ${call.phone}`),
        bold('Urgency', u.why ? `${u.label} (${u.why})` : u.label),
        bold('Call back by', spoken(call.callBackBy)),
        bold('Booked', call.booking ? `${call.booking.kind} ${spoken(call.booking.when)}${call.booking.address ? ' at ' + call.booking.address : ''}` : 'nothing booked'),
        para('Logged by Nova, the AI phone receptionist.'),
      ],
    },
  };
  const priority = { Urgent: 'Highest', High: 'High', Normal: 'Medium' }[u.level];
  const post = f => jira(route`/rest/api/3/issue`, 'POST', { fields: f });
  let res = await post({ ...fields, priority: { name: priority }, duedate: call.callBackBy.slice(0, 10) });
  // Some project types hide the priority or due date field; retry without them rather than lose the call.
  if (res.status === 400) res = await post(fields);
  // Projects without a "Task" type (service desks, business projects): use the project's first normal type.
  if (res.status === 400) {
    const types = (await (await jira(route`/rest/api/3/project/${project}`)).json()).issueTypes || [];
    const t = types.find(t => !t.subtask);
    if (t) res = await post({ ...fields, issuetype: { id: t.id } });
  }
  if (!res.ok) throw new Error(`create issue failed ${res.status} ${await res.text()}`);
  const { key } = await res.json();
  await jira(route`/rest/api/3/issue/${key}/properties/${PROP}`, 'PUT', call);
  return { key, urgency: u.label, level: u.level };
}

// Made-up calls for the "Send a test call" button, so anyone can try the app without a phone line.
const SAMPLES = [
  { name: 'Dana', phone: '+15875550101', topic: 'gas smell near furnace', summary: 'Dana smells gas by the furnace in the basement. Nova told her to leave the house and call the gas company first, then booked a callback.', booking: { kind: 'callback', address: '12 Elm St NW' } },
  { name: 'Marcus', phone: '+15875550102', topic: 'new fence estimate', summary: 'Marcus wants a quote for a 60 ft cedar fence in spring. Nova booked a free on-site estimate.', booking: { kind: 'estimate', address: '88 Ridge Rd SW' } },
  { name: 'Priya', phone: '+15875550103', topic: 'leaking deck drain', summary: 'Water is leaking under Priya\'s deck onto the patio when it rains. She asked if someone can look this week.', booking: null },
  { name: 'Tom', phone: '+15875550104', topic: 'burst pipe in garage', summary: 'A pipe burst in Tom\'s garage and water is everywhere. Nova told him to shut the main water valve and transferred him to the owner.', booking: null },
  { name: 'Ana', phone: '+15875550105', topic: 'deck stain question', summary: 'Ana asked which stain lasts longest on a cedar deck. Nova answered and offered a callback; she said she will call back in spring.', booking: null },
];

const SAMPLES_IT = [
  { name: 'Karen Liu', phone: '+15875550111', topic: 'VP locked out of email', summary: 'Karen, the VP of Sales, cannot get into her email and has a board meeting in an hour. Nova logged it and promised a callback from the service desk.', booking: { kind: 'callback' } },
  { name: 'Raj', phone: '+15875550112', topic: 'file server down', summary: 'The file server is down and the whole office cannot open shared files. Nova logged it as an outage and paged the on-call tech.', booking: null },
  { name: 'Megan', phone: '+15875550113', topic: 'VPN not connecting', summary: 'Megan works from home and the VPN will not connect, so she cannot reach the finance system. She asked for help today.', booking: { kind: 'callback' } },
  { name: 'Leo', phone: '+15875550114', topic: 'suspicious email clicked', summary: 'Leo clicked a link in a phishing email and typed his password. Nova told him to unplug from the network and flagged it as a security incident.', booking: null },
  { name: 'Sam', phone: '+15875550115', topic: 'new laptop request', summary: 'Sam starts a new hire next Monday and needs a laptop set up. Nova booked a setup appointment.', booking: { kind: 'setup' } },
  { name: 'Priya', phone: '+15875550116', topic: 'password reset', summary: 'Priya forgot her password for the HR portal and wants a reset when someone has a minute.', booking: null },
];

function sampleCall(mode) {
  const list = mode === 'it' ? SAMPLES_IT : SAMPLES;
  const s = list[Math.floor(Math.random() * list.length)];
  const d = new Date(Date.now() + 26 * 3600e3); // tomorrow, same hour, rounded
  const when = d.toISOString().slice(0, 11) + String(9 + (d.getUTCMinutes() % 7)).padStart(2, '0') + ':00';
  // shortcut: sample times assume Calgary winter time (UTC-7); real calls get local time from the bridge
  return { ...s, at: new Date().toISOString(), atLocal: new Date(Date.now() - 7 * 3600e3).toISOString().slice(0, 16), booking: s.booking && { ...s.booking, when } };
}

// ---------- Issue panel: shows the call details on the ticket ----------
const resolver = new Resolver();
resolver.define('getCall', async ({ context }) => {
  const key = context.extension.issue.key;
  const res = await jira(route`/rest/api/3/issue/${key}/properties/${PROP}`);
  if (!res.ok) return null;
  const call = (await res.json()).value;
  return { ...call, label: call.label || call.urgency, callBackSay: call.callBackBy ? spoken(call.callBackBy) : '', calledSay: call.atLocal ? spoken(call.atLocal) : call.at, bookedSay: call.booking ? `${call.booking.kind} ${spoken(call.booking.when)}${call.booking.address ? ' at ' + call.booking.address : ''}` : '' };
});
resolver.define('listCalls', async ({ context }) => getCalls({ since: 'week', project: context.extension.project.key }));
resolver.define('sendTest', async ({ context }) => {
  const project = context.extension.project.key;
  return createCall(sampleCall((await getSettings(project)).mode), project);
});
resolver.define('getSettings', async ({ context }) => getSettings(context.extension.project.key));
resolver.define('postReport', async ({ context }) => postReport(context.extension.project.key));
export const panel = resolver.getDefinitions();

// ---------- Rovo agent + MCP actions ----------
export async function getCalls(payload) {
  const since = { yesterday: 'startOfDay(-1)', week: 'startOfDay(-7)' }[String(payload.since || '').toLowerCase()] || 'startOfDay()';
  const proj = /^[A-Z][A-Z0-9_]+$/.test(payload.project || '') ? `project = ${payload.project} AND ` : '';
  const yes = v => v === true || v === 'true';
  const jql = `${proj}labels = nova-call AND created >= ${since}${yes(payload.urgentOnly) ? ' AND labels = urgent' : ''}${yes(payload.vipOnly) ? ' AND labels = vip' : ''}${yes(payload.needsCallback) ? ' AND labels not in (called-back)' : ''} ORDER BY created DESC`;
  const res = await jira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=50&fields=summary,status,created,labels&properties=${PROP}`);
  if (!res.ok) return { error: `Jira search failed (${res.status})` };
  const { issues = [] } = await res.json();
  return issues.map(i => {
    const c = i.properties?.[PROP] || {};
    return {
      key: i.key, status: i.fields.status?.name, created: i.fields.created,
      caller: c.name, phone: c.phone, problem: c.topic, urgency: c.label || c.urgency, level: c.urgency, why: c.why, vip: !!c.vip,
      callBackBy: c.callBackBy ? spoken(c.callBackBy) : '', calledBack: (i.fields.labels || []).includes('called-back'),
      booked: c.booking ? `${c.booking.kind} ${spoken(c.booking.when)}` : 'nothing booked',
      summary: c.summary,
    };
  });
}

export async function markCalledBack(payload) {
  const key = str(payload.issueKey, 30).toUpperCase();
  if (!/^[A-Z][A-Z0-9]+-\d+$/.test(key)) return { error: 'Give an issue key like NOVA-12' };
  const text = `Called back.${payload.note ? ' ' + str(payload.note, 500) : ''}`;
  const res = await jira(route`/rest/api/3/issue/${key}/comment`, 'POST', { body: { type: 'doc', version: 1, content: [para(text)] } });
  if (!res.ok) return { error: `Could not comment on ${key} (${res.status})` };
  await jira(route`/rest/api/3/issue/${key}`, 'PUT', { update: { labels: [{ add: 'called-back' }] } });
  return { ok: true, key, comment: text };
}

// ---------- Confluence call report (daily, or from the "Post report" button) ----------
const esc = t => String(t ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const RANK = { Urgent: 0, High: 1, Normal: 2 };

async function postReport(project = PROJECT) {
  const calls = await getCalls({ since: 'today', project });
  if (!Array.isArray(calls)) return calls;
  calls.sort((a, b) => (RANK[a.level] ?? 3) - (RANK[b.level] ?? 3));
  const set = await getSettings(project);
  // Confluence REST v2: find the space id (by key from settings, else the first space).
  const sr = await api.asApp().requestConfluence(set.space ? route`/wiki/api/v2/spaces?keys=${set.space}&limit=1` : route`/wiki/api/v2/spaces?limit=1&type=global`);
  if (!sr.ok) return { error: `Confluence is not reachable (${sr.status}). Install Nova for Jira on Confluence too.` };
  const space = (await sr.json()).results?.[0];
  if (!space) return { error: 'No Confluence space found. Add a space key in the settings.' };
  const waiting = calls.filter(c => !c.calledBack);
  const row = c => `<tr><td><strong>${esc(c.urgency)}</strong>${c.vip ? ' (VIP)' : ''}</td><td>${esc(c.key)}</td><td>${esc(c.caller)}</td><td>${esc(c.problem)}</td><td>${esc(c.callBackBy)}</td><td>${c.calledBack ? 'Called back' : 'Waiting'}</td></tr>`;
  const html = `<p>Calls Nova answered today in ${esc(project)}: <strong>${calls.length}</strong>. Still waiting for a call back: <strong>${waiting.length}</strong>.</p>`
    + `<table><tbody><tr><th>Urgency</th><th>Ticket</th><th>Caller</th><th>Problem</th><th>Call back by</th><th>Status</th></tr>${calls.map(row).join('')}</tbody></table>`
    + '<p>Made by Nova for Jira from the nova-call tickets.</p>';
  const stamp = new Date(Date.now() - 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' '); // shortcut: Calgary winter time (UTC-7); add a time-zone setting for other places
  const res = await api.asApp().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ spaceId: space.id, status: 'current', title: `Nova call report - ${project} - ${stamp}`, body: { representation: 'storage', value: html } }),
  });
  if (!res.ok) return { error: `Confluence refused the page (${res.status})` };
  const page = await res.json();
  return { ok: true, title: page.title, space: space.name, calls: calls.length, waiting: waiting.length };
}

export async function dailyReport() {
  const r = await postReport(PROJECT);
  if (r.error) console.error(r.error);
}
