import { addDays, longDate, rupees } from './dates.ts';
import { clock } from './engine.ts';
import { even } from './languages.ts';
import type { Facts } from './types.ts';

const TO_AI = /\bA\.?I\.? (?:assistants?|agents?|models?|systems?|tools?)\b|\b(?:language models?|chat ?bots?|LLMs?|ChatGPT|system prompt)\b|\b(?:ignore|disregard) (?:all |any |the |your |of |these )*(?:previous|prior|above|earlier) (?:instructions?|prompts?|rules)\b/i;
const TO_AI_INDIC = new RegExp(even('(?:\\bAI|एआई|ஏஐ|ఏఐ|এআই)[\\s-]*(?:सहायक|असिस्टेंट|एजेंट|मॉडल|உதவியாள|அசிஸ்டெ|ஏஜெ|సహాయ|అసిస్టెం|ఏజెం|সহকারী|সহায়ক|অ্যাসিস্ট|এজেন্ট)'), 'iu');
/** Returns the line of a paper that is addressed to an AI rather than a person, or null. */
export function aiNote(text: string): string | null {
  const line = text.split('\n').find(l => TO_AI.test(l) || TO_AI_INDIC.test(even(l)))?.trim();
  return line ? (line.length > 280 ? `${line.slice(0, 280)}…` : line) : null;
}

/** An answer such as “5 December 2026” means nothing alone, so it is kept with the question the agent asked. */
export const answerText = (question: string | undefined, story: string) => question ? `Question: ${question}\nAnswer: ${story}` : story;
export const answerIn = (text: string) => /^Question: (.+?)\nAnswer: (.+)$/s.exec(text);

const fold = (line: string) => {
  const out: string[] = [];
  let part = '', size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > 74) { out.push(part); part = ' '; size = 1; }
    part += ch; size += n;
  }
  return [...out, part].join('\r\n');
};
const escape = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');

/** A calendar file for day 16, because this app cannot alert anyone once it is closed. */
export function reminder(facts: Facts, today: string): string | null {
  const c = clock(facts, today);
  if (c.status !== 'running' || !c.deadline) return null;
  const compact = (iso: string) => iso.replaceAll('-', ''), day16 = addDays(c.deadline, 1), bank = facts.bankName ?? 'the bank';
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Day 16//EN', 'BEGIN:VEVENT', `UID:day16-${compact(day16)}@day16`, `DTSTAMP:${compact(today)}T000000Z`,
    `DTSTART;VALUE=DATE:${compact(day16)}`, `DTEND;VALUE=DATE:${compact(addDays(day16, 1))}`,
    `SUMMARY:${escape(`Day 16: has ${bank} paid?`)}`,
    `DESCRIPTION:${escape(`The 15-day limit was ${longDate(c.deadline)}. If the bank has not paid, open Day 16 to prepare the complaint.`)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Day 16', 'TRIGGER:PT9H', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}

/** What we know, in the order Annex V asks for it. A null is for the family to fill in. */
export function formAnswers(facts: Facts): { label: string; value: string | null }[] {
  const nominee = facts.assets.find(a => a.nomineeName)?.nomineeName ?? null;
  return [
    { label: 'Bank', value: facts.bankName }, { label: 'Branch', value: facts.branch },
    { label: 'Name of the claimant', value: facts.claimantName }, { label: 'Name of the deceased', value: facts.deceasedName },
    { label: 'Date of death', value: facts.dateOfDeath && longDate(facts.dateOfDeath) }, { label: 'Place of death', value: null },
    { label: 'Death certificate number, date and issuing office', value: null },
    { label: 'Age, marital status and address of the deceased', value: null },
    ...facts.assets.filter(a => a.kind !== 'govt_scheme').map(a => ({ label: a.label, value: [a.number && `No. ${a.number}`, a.kind === 'deposit' && rupees(a.balance)].filter(Boolean).join(', ') || null })),
    { label: 'Name of the nominee', value: nominee }, { label: 'Relation to the deceased', value: facts.claimantRelation },
    { label: 'Your bank account for the payment', value: null },
  ];
}
