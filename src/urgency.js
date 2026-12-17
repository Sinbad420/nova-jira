// Decides how urgent a call is from what the caller said. Plain word rules so staff can see why.
const URGENT = [
  [/smell(s|ed|ing)? (of )?gas|gas (leak|smell)|carbon monoxide|\bco alarm/i, 'possible gas or CO leak'],
  [/\bfire\b|smoke|spark(s|ing)?|burning smell/i, 'fire or electrical danger'],
  [/flood(ed|ing)?|burst pipe|pipe burst|water (is )?everywhere|water pouring/i, 'flooding'],
  [/no heat|furnace (is )?(out|dead|not working)|heat (is )?(out|off)/i, 'no heat'],
  [/collaps(e|ed|ing)|fell through|injur(ed|y)|hurt/i, 'safety risk or injury'],
  [/emergency/i, 'caller said emergency'],
];
const HIGH = [/leak(ing|s)?/i, /broken|cracked|rotten/i, /\b(asap|today|right away|urgent)\b/i];

function urgency(text = '') {
  for (const [re, why] of URGENT) if (re.test(text)) return { level: 'Urgent', why };
  if (HIGH.some(re => re.test(text))) return { level: 'High', why: 'needs attention soon' };
  return { level: 'Normal', why: '' };
}

module.exports = { urgency };
