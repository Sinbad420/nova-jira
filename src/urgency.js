// Decides how urgent a call is from what the caller said. Plain word rules so staff can see why.
// Two business types: 'trades' (Urgent/High/Normal) and 'it' (a service desk's P1/P2/P3).
const RULES = {
  trades: {
    urgent: [
      [/smell(s|ed|ing)? (of )?gas|gas (leak|smell)|carbon monoxide|\bco alarm/i, 'possible gas or CO leak'],
      [/\bfire\b|smoke|spark(s|ing)?|burning smell/i, 'fire or electrical danger'],
      [/flood(ed|ing)?|burst pipe|pipe burst|water (is )?everywhere|water pouring/i, 'flooding'],
      [/no heat|furnace (is )?(out|dead|not working)|heat (is )?(out|off)/i, 'no heat'],
      [/collaps(e|ed|ing)|fell through|injur(ed|y)|hurt/i, 'safety risk or injury'],
      [/emergency/i, 'caller said emergency'],
    ],
    high: [[/leak(ing|s)?|broken|cracked|rotten|\b(asap|today|right away|urgent)\b/i, 'needs attention soon']],
  },
  it: {
    urgent: [
      [/server (is )?(down|offline|crashed)|(system|site|network|internet|everything) (is )?(down|offline)|outage/i, 'outage'],
      [/ransomware|hack(ed)?|breach|virus|phishing|malware/i, 'security incident'],
      [/(nobody|no one|whole (office|company|team|floor)|everyone) (can'?t|cannot|is unable to)/i, 'many people cannot work'],
      [/(payroll|point of sale|pos|payments?|checkout) (is )?(down|not working|broken)/i, 'business-critical system down'],
    ],
    high: [
      [/vpn|email (is )?(down|not working)|can'?t (log ?in|get in|access|send)|locked out|printer for the (team|office)/i, 'person or team blocked'],
      [/\b(asap|today|right away|urgent|deadline|board meeting)\b/i, 'time-sensitive'],
    ],
  },
};
const LABELS = { trades: { Urgent: 'Urgent', High: 'High', Normal: 'Normal' }, it: { Urgent: 'P1', High: 'P2', Normal: 'P3' } };
const UP = { Normal: 'High', High: 'Urgent', Urgent: 'Urgent' };

function urgency(text = '', mode = 'trades', vip = false) {
  const r = RULES[mode] || RULES.trades;
  const hit = list => list.find(([re]) => re.test(text));
  let level = 'Normal', why = '';
  const u = hit(r.urgent), h = !u && hit(r.high);
  if (u) [level, why] = ['Urgent', u[1]]; else if (h) [level, why] = ['High', h[1]];
  if (vip) { level = UP[level]; why = why ? `VIP caller, ${why}` : 'VIP caller'; }
  return { level, why, label: (LABELS[mode] || LABELS.trades)[level] };
}

// A caller is VIP when their name or phone matches a line of the VIP list.
function isVip(vips = [], name = '', phone = '') {
  const digits = s => String(s).replace(/\D/g, '').slice(-10);
  return vips.some(v => v && (v.toLowerCase() === String(name).toLowerCase() || (digits(v).length >= 7 && digits(v) === digits(phone))));
}

// When to call back: urgent within 1 hour, high within 4, the rest next day.
const CALLBACK_HOURS = { Urgent: 1, High: 4, Normal: 24 };

module.exports = { urgency, isVip, CALLBACK_HOURS };
