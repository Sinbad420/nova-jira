import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Heading, Inline, Lozenge, Stack, Strong, Text, Spinner } from '@forge/react';
import { invoke } from '@forge/bridge';

const LOOK = { Urgent: 'removed', High: 'moved', Normal: 'success' };

function Row({ label, children }) {
  return <Inline space="space.100"><Text><Strong>{label}</Strong></Text><Text>{children}</Text></Inline>;
}

function App() {
  const [call, setCall] = useState(undefined);
  useEffect(() => { invoke('getCall').then(setCall).catch(() => setCall(null)); }, []);

  if (call === undefined) return <Spinner label="Loading call" />;
  if (!call) return <Text>This issue was not created from a Nova call.</Text>;
  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Heading size="small">{call.name}</Heading>
        <Lozenge appearance={LOOK[call.urgency] || 'default'} isBold>{call.urgency}</Lozenge>
      </Inline>
      {call.why ? <Text>Why: {call.why}</Text> : null}
      <Row label="Phone">{call.phone || 'unknown'}</Row>
      <Row label="Booked">{call.bookedSay || 'nothing booked yet'}</Row>
      <Row label="Called">{call.calledSay}</Row>
      <Text>{call.summary}</Text>
    </Stack>
  );
}

ForgeReconciler.render(<React.StrictMode><App /></React.StrictMode>);
