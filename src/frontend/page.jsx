import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, ButtonGroup, DynamicTable, Heading, Inline, Label, Lozenge, SectionMessage, Stack, Text, TextArea, Textfield } from '@forge/react';
import { invoke, requestJira, view } from '@forge/bridge';

const LOOK = { Urgent: 'removed', High: 'moved', Normal: 'success' };
const RANK = { Urgent: 0, High: 1, Normal: 2 };

function App() {
  const [calls, setCalls] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [set, setSet] = useState(null);
  const [showSet, setShowSet] = useState(false);
  const [vipText, setVipText] = useState('');
  const val = e => (e && e.target ? e.target.value : e);

  const load = () => invoke('listCalls').then(r => setCalls(Array.isArray(r) ? r : [])).catch(() => setCalls([]));
  useEffect(() => { load(); invoke('getSettings').then(v => { setSet(v); setVipText((v.vips || []).join('\n')); }).catch(() => setSet({ mode: 'trades', vips: [], space: '' })); }, []);

  // Saved as the signed-in user (a project admin), so the app itself needs no admin rights.
  const save = async () => {
    const v = { mode: set.mode === 'it' ? 'it' : 'trades', vips: vipText.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 50), space: (set.space || '').trim() };
    try {
      const key = (await view.getContext()).extension.project.key;
      const r = await requestJira(`/rest/api/3/project/${key}/properties/nova.settings`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v) });
      if (!r.ok) throw new Error(String(r.status));
      setSet(v); setNote('Settings saved. New calls use them.'); setShowSet(false);
    } catch { setNote('Could not save the settings. You need to be a project admin.'); }
  };
  const report = async () => {
    setBusy(true);
    const r = await invoke('postReport').catch(() => ({ error: 'Could not post the report.' }));
    setNote(r.error ? r.error : `Posted "${r.title}" to the ${r.space} space in Confluence: ${r.calls} calls today, ${r.waiting} waiting for a call back.`);
    setBusy(false);
  };
  const it = set && set.mode === 'it';

  const sendTest = async () => {
    setBusy(true);
    try {
      const r = await invoke('sendTest');
      setNote(`Created ${r.key} (${r.urgency}). It may take a few seconds to show in search.`);
      setTimeout(load, 3000);
    } catch { setNote('Could not create the test call. Check that this project allows new work items.'); }
    setBusy(false);
  };

  const sorted = (calls || []).slice().sort((a, b) => (RANK[a.level] ?? 3) - (RANK[b.level] ?? 3) || String(b.created).localeCompare(String(a.created)));
  const rows = sorted.map(c => ({
    key: c.key,
    cells: [
      { key: 'u', content: <Inline space="space.050"><Lozenge appearance={LOOK[c.level] || 'default'} isBold>{c.urgency || '?'}</Lozenge>{c.vip ? <Lozenge appearance="new" isBold>VIP</Lozenge> : null}</Inline> },
      { key: 'k', content: c.key },
      { key: 'n', content: `${c.caller || 'Unknown'} ${c.phone || ''}` },
      { key: 'p', content: c.problem },
      { key: 'c', content: c.calledBack ? 'Called back' : c.callBackBy },
      { key: 'b', content: c.booked },
      { key: 's', content: c.status },
    ],
  }));

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center">
        <Heading size="medium">Calls Nova answered this week</Heading>
        <ButtonGroup>
          <Button onClick={() => setShowSet(!showSet)}>Settings</Button>
          <Button onClick={report} isDisabled={busy}>Post report to Confluence</Button>
          <Button appearance="primary" onClick={sendTest} isDisabled={busy}>{busy ? 'Working...' : 'Send a test call'}</Button>
        </ButtonGroup>
      </Inline>
      <Text>{it
        ? 'Service desk mode: P1 (outages, security incidents, nobody can work) comes first, then P2 (someone blocked), then P3. VIP callers move up one level.'
        : 'Urgent calls (gas, fire, flooding, no heat, injury) are listed first. VIP callers move up one level.'} Ask Rovo's Nova Call Desk agent: "Who still needs a call back?"</Text>
      {showSet && set ? (
        <Stack space="space.100">
          <Label labelFor="mode">Business type</Label>
          <ButtonGroup>
            <Button appearance={!it ? 'primary' : 'default'} onClick={() => setSet({ ...set, mode: 'trades' })}>Trades (Urgent / High / Normal)</Button>
            <Button appearance={it ? 'primary' : 'default'} onClick={() => setSet({ ...set, mode: 'it' })}>IT service desk (P1 / P2 / P3)</Button>
          </ButtonGroup>
          <Label labelFor="vips">VIP callers: one name or phone number per line</Label>
          <TextArea id="vips" defaultValue={vipText} onChange={e => setVipText(String(val(e)))} />
          <Label labelFor="space">Confluence space key for reports (blank = first space)</Label>
          <Textfield id="space" defaultValue={set.space || ''} onChange={e => setSet({ ...set, space: val(e) })} />
          <Inline><Button appearance="primary" onClick={save}>Save settings</Button></Inline>
        </Stack>
      ) : null}
      {note ? <SectionMessage appearance={/^(Could|Confluence|No )/.test(note) ? 'warning' : 'success'}><Text>{note}</Text></SectionMessage> : null}
      <DynamicTable
        isLoading={calls === null}
        head={{ cells: ['Urgency', 'Ticket', 'Caller', 'Problem', 'Call back by', 'Booked', 'Status'].map(t => ({ key: t, content: t })) }}
        rows={rows}
        emptyView="No calls yet. Press Send a test call to try it."
      />
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
