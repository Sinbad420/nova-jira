// Quick self-check of the urgency rules and the bridge's call-to-booking matching.
const assert = require('assert');
const { urgency, isVip } = require('./src/urgency');
const { newCalls } = require('./bridge/bridge');

assert.equal(urgency('I can smell gas in the basement').level, 'Urgent');
assert.equal(urgency('pipe burst, water everywhere').level, 'Urgent');
assert.equal(urgency('furnace is out and it is -20').level, 'Urgent');
assert.equal(urgency('deck board is cracked').level, 'High');
assert.equal(urgency('quote for a new fence in spring').level, 'Normal');

// IT service desk mode: P1 / P2 / P3, VIP moves up one level
assert.equal(urgency('the file server is down', 'it').label, 'P1');
assert.equal(urgency('I clicked a phishing link', 'it').label, 'P1');
assert.equal(urgency('VPN will not connect', 'it').label, 'P2');
assert.equal(urgency('password reset please', 'it').label, 'P3');
assert.equal(urgency('password reset please', 'it', true).label, 'P2');
assert.equal(urgency('locked out of email, board meeting', 'it', true).label, 'P1');
assert.equal(urgency('quote for a new fence', 'trades', true).level, 'High');
assert.ok(isVip(['Karen Liu'], 'karen liu', ''));
assert.ok(isVip(['403-555-0111'], 'x', '+14035550111'));
assert.ok(!isVip(['Karen Liu'], 'Ken', '+15875550100'));

const callers = { '+15875550100': { name: 'Jim', calls: [
  { at: '2026-12-16T10:00:00.000Z', topic: 'old', summary: 'old call' },
  { at: '2026-12-16T18:10:00.000Z', topic: 'gas smell', summary: 'Smells gas by the furnace' },
] } };
const bookings = [{ when: '2026-12-17T09:00', kind: 'estimate', name: 'Jim', phone: '+15875550100', bookedAt: '2026-12-16T18:08:00.000Z' }];
const out = newCalls(callers, bookings, '2026-12-16T12:00:00.000Z');
assert.equal(out.length, 1);
assert.equal(out[0].name, 'Jim');
assert.equal(out[0].booking.when, '2026-12-17T09:00');
console.log('all checks pass');
