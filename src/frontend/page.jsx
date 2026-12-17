import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, DynamicTable, Heading, Inline, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';

const LOOK = { Urgent: 'removed', High: 'moved', Normal: 'success' };
const RANK = { Urgent: 0, High: 1, Normal: 2 };

function App() {
  const [calls, setCalls] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const load = () => invoke('listCalls').then(r => setCalls(Array.isArray(r) ? r : [])).catch(() => setCalls([]));
  useEffect(() => { load(); }, []);

  const sendTest = async () => {
    setBusy(true);
    try {
      const r = await invoke('sendTest');
      setNote(`Created ${r.key} (${r.urgency}). It may take a few seconds to show in search.`);
      setTimeout(load, 3000);
    } catch { setNote('Could not create the test call. Check that this project allows new work items.'); }
    setBusy(false);
  };

  const sorted = (calls || []).slice().sort((a, b) => (RANK[a.urgency] ?? 3) - (RANK[b.urgency] ?? 3) || String(b.created).localeCompare(String(a.created)));
  const rows = sorted.map(c => ({
    key: c.key,
    cells: [
      { key: 'u', content: <Lozenge appearance={LOOK[c.urgency] || 'default'} isBold>{c.urgency || '?'}</Lozenge> },
      { key: 'k', content: c.key },
      { key: 'n', content: `${c.caller || 'Unknown'} ${c.phone || ''}` },
      { key: 'p', content: c.problem },
      { key: 'b', content: c.booked },
      { key: 's', content: c.status },
    ],
  }));

  return (
    <Stack space="space.200">
      <Inline spread="space-between" alignBlock="center">
        <Heading size="medium">Calls Nova answered this week</Heading>
        <Button appearance="primary" onClick={sendTest} isDisabled={busy}>{busy ? 'Sending...' : 'Send a test call'}</Button>
      </Inline>
      <Text>Urgent calls (gas, fire, flooding, no heat, injury) are listed first. Ask Rovo's Nova Call Desk agent: "Which calls are urgent?"</Text>
      {note ? <SectionMessage appearance="success"><Text>{note}</Text></SectionMessage> : null}
      <DynamicTable
        isLoading={calls === null}
        head={{ cells: ['Urgency', 'Ticket', 'Caller', 'Problem', 'Booked', 'Status'].map(t => ({ key: t, content: t })) }}
        rows={rows}
        emptyView="No calls yet. Press Send a test call to try it."
      />
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
