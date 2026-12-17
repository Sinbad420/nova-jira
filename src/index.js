import api, { route } from '@forge/api';
import Resolver from '@forge/resolver';
const { urgency } = require('./urgency');

const PROJECT = process.env.NOVA_PROJECT || 'NOVA';
const ISSUE_TYPE = process.env.NOVA_ISSUE_TYPE || 'Task';
const PROP = 'nova.call';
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

// ---------- Web trigger: Nova (via the bridge) posts one finished call here ----------
export async function intake(req) {
  const secret = process.env.NOVA_SECRET;
  if (!secret || req.headers?.['x-nova-secret']?.[0] !== secret) return json(401, { error: 'bad secret' });
  let c;
  try { c = JSON.parse(req.body || '{}'); } catch { return json(400, { error: 'body must be JSON' }); }

  const call = {
    name: str(c.name, 80) || 'Unknown caller',
    phone: str(c.phone, 20),
    topic: str(c.topic, 80) || 'Phone call',
    summary: str(c.summary, 1000),
    at: str(c.at, 30) || new Date().toISOString(),
    atLocal: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(c.atLocal) ? c.atLocal : '', // business local time, from the bridge (Forge's time zone data is off by an hour)
    booking: c.booking?.when ? { when: str(c.booking.when, 16), kind: str(c.booking.kind, 20), address: str(c.booking.address, 200) } : null,
  };
  const u = urgency(`${call.topic} ${call.summary} ${c.booking?.reason || ''}`);
  call.urgency = u.level;
  call.why = u.why;

  const fields = {
    project: { key: PROJECT },
    issuetype: { name: ISSUE_TYPE },
    summary: `${u.level === 'Urgent' ? 'URGENT: ' : ''}${call.topic} - ${call.name}`.slice(0, 250),
    labels: ['nova-call', ...(u.level === 'Urgent' ? ['urgent'] : []), ...(call.booking ? ['booked'] : [])],
    description: {
      type: 'doc', version: 1, content: [
        para(call.summary),
        bold('Caller', `${call.name} ${call.phone}`),
        bold('Urgency', u.why ? `${u.level} (${u.why})` : u.level),
        bold('Booked', call.booking ? `${call.booking.kind} ${spoken(call.booking.when)}${call.booking.address ? ' at ' + call.booking.address : ''}` : 'nothing booked'),
        para('Logged by Nova, the AI phone receptionist.'),
      ],
    },
  };
  const priority = { Urgent: 'Highest', High: 'High', Normal: 'Medium' }[u.level];
  let res = await jira(route`/rest/api/3/issue`, 'POST', { fields: { ...fields, priority: { name: priority } } });
  // Some project types hide the priority field; retry without it rather than lose the call.
  if (res.status === 400) res = await jira(route`/rest/api/3/issue`, 'POST', { fields });
  if (!res.ok) { const t = await res.text(); console.error('create issue failed', res.status, t); return json(502, { error: 'Jira refused the issue', status: res.status }); }
  const { key } = await res.json();
  await jira(route`/rest/api/3/issue/${key}/properties/${PROP}`, 'PUT', call);
  return json(201, { key, urgency: u.level });
}

// ---------- Issue panel: shows the call details on the ticket ----------
const resolver = new Resolver();
resolver.define('getCall', async ({ context }) => {
  const key = context.extension.issue.key;
  const res = await jira(route`/rest/api/3/issue/${key}/properties/${PROP}`);
  if (!res.ok) return null;
  const call = (await res.json()).value;
  return { ...call, calledSay: call.atLocal ? spoken(call.atLocal) : call.at, bookedSay: call.booking ? `${call.booking.kind} ${spoken(call.booking.when)}${call.booking.address ? ' at ' + call.booking.address : ''}` : '' };
});
export const panel = resolver.getDefinitions();

// ---------- Rovo agent + MCP actions ----------
export async function getCalls(payload) {
  const since = { yesterday: 'startOfDay(-1)', week: 'startOfDay(-7)' }[String(payload.since || '').toLowerCase()] || 'startOfDay()';
  const jql = `labels = nova-call AND created >= ${since}${payload.urgentOnly === true || payload.urgentOnly === 'true' ? ' AND labels = urgent' : ''} ORDER BY created DESC`;
  const res = await jira(route`/rest/api/3/search/jql?jql=${jql}&maxResults=50&fields=summary,status,created&properties=${PROP}`);
  if (!res.ok) return { error: `Jira search failed (${res.status})` };
  const { issues = [] } = await res.json();
  return issues.map(i => {
    const c = i.properties?.[PROP] || {};
    return {
      key: i.key, status: i.fields.status?.name, created: i.fields.created,
      caller: c.name, phone: c.phone, problem: c.topic, urgency: c.urgency, why: c.why,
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
