import { addDays, isIsoDate, longDate, rupees } from './dates.ts';
import { bankRateOn, caseParas, clock } from './engine.ts';
import { answerIn } from './extras.ts';
import { answersReceived, even, plain, saysReceivedIn } from './languages.ts';
import { LOCKER_PER_DAY, RULES, THRESHOLD } from './rules.ts';
import { DEMANDS, type DemandKind, type Doc, type Facts, type Finding, type LetterKind } from './types.ts';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const squash = (s: string) => even(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES: Record<string, number> = { hundred: 100, thousand: 1e3, lakh: 1e5, lac: 1e5, million: 1e6, crore: 1e7 };
const any = (words: string[]) => [...words].sort((x, y) => y.length - x.length).join('|');
const DIGITS = '\\d+(?:,\\d+)*(?:\\.\\d+)?';
const SCALE = `(?:${any(Object.keys(SCALES))})s?\\b`;
const WORD = `\\b(?:(?:${any(TENS)})(?:[\\s-]+(?:${any(ONES.slice(1, 10))}))?|${any(ONES)}|an?(?=\\s+${SCALE}))\\b`;
/** A number in digits, words or both: 8,40,000 or 8.4 lakh or eight lakh forty thousand. The repeat is capped so a hostile paper can't stall it. */
const NUMBER = `(?:${DIGITS}|${WORD})(?:[\\s-]*${SCALE}(?:[\\s-]+(?:${DIGITS}|(?:and\\s+)?${WORD})(?=[\\s-]*${SCALE}|(?![\\d/])))?){0,6}`;

function valueOf(text: string): number {
  let total = 0, current = 0;
  for (const [t] of text.toLowerCase().matchAll(/\d[\d,]*(?:\.\d+)?|[a-z]+/g)) {
    const scale = SCALES[t.replace(/s$/, '')];
    if (/^\d/.test(t)) current += Number(t.replace(/,/g, ''));
    else if (scale === 100) current *= 100;
    else if (scale) { total += current * scale; current = 0; }
    else if (ONES.includes(t)) current += ONES.indexOf(t);
    else if (TENS.includes(t)) current += (TENS.indexOf(t) + 2) * 10;
    else if (t === 'a' || t === 'an') current += 1;
  }
  return Math.round((total + current) * 100) / 100;
}

const MONEY = new RegExp(`(?:(₹|\\bRs\\.?|\\bINR|\\bRupees?)\\s*|(?<![\\w.,]))(${NUMBER})(?!\\d)(\\s*/-|\\s*(?:rupees?\\b|INR\\b|Rs\\b|रुपय|रुपए|ரூபாய்|రూపాయ|টাকা))?`, 'gi');
/** Finds amounts, with or without a currency sign. A bare number counts when it is grouped like 8,40,000 or uses lakh or crore. */
function amountsIn(text: string) {
  return [...text.matchAll(MONEY)].flatMap(m => {
    // Only the last few words matter, and a short look back can't be stalled by a hostile paper.
    const before = text.slice(Math.max(0, m.index - 100), m.index), after = text.slice(m.index + m[0].length);
    const bare = !m[1] && !m[3];
    if (bare && !/^\d{1,3}(?:,\d{2,3})+/.test(m[2]!) && !/lakh|lac|crore/i.test(m[2]!)) return [];
    if (bare && /\bpara(?:graph)?s?\.?\s(?:[\d,\s&]|and)*$/i.test(before)) return [];
    const forDelay = /\b(?:interest|compensation)\s+(?:of|is|was|comes to|amounts to)\s*$/i.test(before) || /^\s*(?:(?:as|in|of|for)\s+)?(?:the\s+)?(?:interest|compensation|delay)\b/i.test(after);
    return [{ text: m[0].trim(), value: Math.round(valueOf(m[2]!)), forDelay }];
  });
}

const COUNT = new RegExp(`(?<![\\w.,])(${NUMBER})(?:[\\s-]+(?:calendar|working|business|late|full|more|extra)){0,3}[\\s-]*days?\\b`, 'gi');
const RATE = new RegExp(`(?<![\\w.,])(${NUMBER})\\s*(?:%|per\\s?cent\\b)`, 'gi');
const AGO = new RegExp(`(?<![\\w.,])(${NUMBER})\\s+(day|week)s?\\s+(?:ago|back)\\b`, 'gi');
const ANY_NUMBER = new RegExp(NUMBER, 'gi');
const SHORT: Record<string, string> = { k: 'thousand', l: 'lakh', cr: 'crore' };

const MONTH = `(${MONTHS.map(m => m === 'may' ? m : `${m.slice(0, 3)}(?:${m === 'september' ? 't(?:ember)?' : m.slice(3)})?`).join('|')})\\b\\.?`;
const ORDINAL = '(\\d{1,2})(?:st|nd|rd|th)?';
const DATE = new RegExp([
  `(?<!\\d)${ORDINAL}(?:\\s+of)?[\\s-]+${MONTH}(?:,?[\\s-]+(\\d{4})\\b)?`,
  `\\b${MONTH}\\s+${ORDINAL}(?!\\d|\\s+(?:\\w+\\s+)?days?\\b)(?:,?\\s+(\\d{4})\\b)?`,
  '(?<![\\d/-])(\\d{4})-(\\d{2})-(\\d{2})(?!\\d)',
  '(?<![\\d/.-])(\\d{1,2})([/.-])(\\d{1,2})\\11(\\d{4}|\\d{2})(?![\\d/-])',
].join('|'), 'gi');
const two = (n: string | number) => String(n).padStart(2, '0');

/** Finds dates in the usual Indian forms. Without a year, iso is only MM-DD. */
function datesIn(text: string): { text: string; iso: string }[] {
  return [...text.matchAll(DATE)].flatMap(m => {
    const name = m[2] ?? m[4];
    if (name) {
      const year = m[3] ?? m[6];
      if (!year && /^(may|march|mar)$/.test(name)) return [];
      const iso = `${two(MONTHS.findIndex(x => x.startsWith(name.toLowerCase().slice(0, 3))) + 1)}-${two(m[1] ?? m[5]!)}`;
      return [{ text: m[0].replace(/[\s.]+$/, ''), iso: year ? `${year}-${iso}` : iso }];
    }
    if (m[7]) return isIsoDate(m[0]) ? [{ text: m[0], iso: m[0] }] : [];
    const year = m[13]!.length === 2 ? `20${m[13]}` : m[13]!;
    const iso = [`${year}-${two(m[12]!)}-${two(m[10]!)}`, `${year}-${two(m[10]!)}-${two(m[12]!)}`].find(isIsoDate);
    return iso ? [{ text: m[0], iso }] : [];
  });
}
export const parasIn = (text: string) => [...text.matchAll(/\bpara(?:graph)?s?\.?\s+(\d+(?:(?:\s*,\s*(?:and\s+)?|\s+and\s+|\s*&\s*)\d+)*)/gi)].flatMap(m => m[1]!.match(/\d+/g)!);

export function quoteIsIn(doc: Doc, quote: string): boolean {
  const has = (read: (s: string) => string) => squash(read(doc.text ?? '')).includes(squash(read(quote)));
  return squash(quote).length > 0 && doc.kind === 'text' && (has(s => s) || has(plain));
}

/** Lists everything in a text that the engine or the case documents cannot vouch for. Empty means clean. */
export function checkText(words: string, facts: Facts, docs: Doc[], today: string): string[] {
  const text = plain(words), c = clock(facts, today);
  const quotes = [...Object.values(facts.sources), ...facts.assets.flatMap(a => a.source ?? [])].map(q => q.quote);
  const docText = plain([...docs.map(d => d.text ?? ''), ...quotes].join('\n'));
  const problems: string[] = [];

  const amounts = new Set<number>([LOCKER_PER_DAY, THRESHOLD, c.principal, c.interest ?? -1, c.lockerOwed, c.total, c.stillOwed, facts.amountPaid ?? -1, ...facts.assets.map(a => a.balance)]);
  // While the bank still holds the money, a letter may ask for the balance and the delay money in one sum.
  if (!facts.depositsPaidOn) for (const owed of [c.interest ?? 0, c.total]) amounts.add(c.principal + owed);
  const delay = new Set<number>([LOCKER_PER_DAY, c.interest ?? -1, c.lockerOwed, c.total, c.stillOwed]);
  for (const a of amountsIn(text)) {
    if (!amounts.has(a.value)) problems.push(`${a.text} does not come from the case papers or the calculation.`);
    else if (a.forDelay && !delay.has(a.value)) problems.push(`${a.text} is a real figure in this case, but it is not what is owed for the delay.`);
  }

  for (const p of parasIn(text)) if (!RULES[p]) problems.push(`Paragraph ${p} is not in the rule book.`);

  const known = [facts.dateOfDeath, facts.documentsReceivedOn, facts.depositsPaidOn, facts.lockerDateOfferedOn, facts.complaintFiledOn, today, c.deadline, c.deadline && addDays(c.deadline, 1), c.ombudsman?.opensOn, c.ombudsman?.closesOn];
  const dates = [...known, ...datesIn(docText).map(d => d.iso)];
  // A paper may leave the year out. Then this year and its neighbours are possible.
  const near = (iso: string) => Math.abs(Number(iso.slice(0, 4)) - Number(today.slice(0, 4))) <= 1;
  for (const d of datesIn(text)) if (!dates.some(k => k && (k === d.iso || (d.iso.length === 5 && k.endsWith(d.iso)) || (k.length === 5 && d.iso.endsWith(k) && near(d.iso))))) problems.push(`${d.text} is not a date in this case.`);

  const bankRate = bankRateOn(facts.documentsReceivedOn ?? today, facts.bankRatePct);
  const rates = new Set([4, bankRate, c.ratePct]);
  for (const m of text.matchAll(RATE)) if (!rates.has(valueOf(m[1]!))) problems.push(`The rate ${m[0]} is not the one RBI’s rule gives.`);

  const counts = new Set([15, 30, 90, c.day, c.daysLate, c.depositDaysLate, c.lockerDaysLate, ...[...docText.matchAll(COUNT)].map(m => valueOf(m[1]!))]);
  for (const m of text.matchAll(COUNT)) if (!counts.has(valueOf(m[1]!))) problems.push(`“${m[0]}” does not match the count of days.`);

  // Banks mask account numbers, as in XXXX XXXX 1234. That is not a blank to fill in.
  const unmasked = facts.assets.reduce((t, a) => /\d/.test(a.number ?? '') ? t.replaceAll(a.number!, ' ') : t, text);
  if (/\[[^\]]*\]|_{3,}|\bXX+\b/.test(unmasked)) problems.push('There is an unfilled placeholder. Leave the blank out. An account can be named without its number.');
  return problems;
}

const ABOUT_DELAY = /\b(?:days?|deadline|delay\w*|overdue|interest|compensation)\b/i;
const ABOUT_PAPERS = /\b(?:succession|probate|indemnity|bonds?|suret(?:y|ies)|guarantors?|no[- ]objection|affidavits?|heirs?)\b/i;
/** These also speak of days: the day the bank confirms the papers, and the accounts the 15 days leave out. */
const EITHER = ['317', '282'];

/** A rule number can be real and still be the wrong one. Lists those that do not back what the letter says in this case. */
export function checkParas(kind: LetterKind, parts: string[], facts: Facts): string[] {
  const { delay, other } = caseParas(facts), named = parts.flatMap(parasIn), problems = new Set<string>();
  for (const p of named) if (RULES[p] && !delay.includes(p) && !other.includes(p)) problems.add(`Paragraph ${p} is not a rule for this case.`);
  if (!delay.length) return [...problems];

  const rules = `The rules for that are paragraphs ${delay.slice(0, -1).join(', ')} and ${delay.at(-1)}.`;
  for (const sentence of parts.flatMap(p => p.split(/(?<=[.!?])\s+(?=\D)/))) {
    const here = parasIn(sentence), late = ABOUT_DELAY.test(sentence);
    if (!here.length || late === ABOUT_PAPERS.test(sentence) || here.some(p => EITHER.includes(p) || delay.includes(p) === late)) continue;
    problems.add(late ? `Paragraph ${here[0]} is not about the 15 days or the delay. ${rules}` : `Paragraph ${here[0]} is about the 15 days and the delay, not about which papers the bank may ask for.`);
  }
  const needsRule = kind === 'complaint' || kind === 'shortfall' || kind === 'ombudsman';
  if (needsRule && !problems.size && !named.some(p => delay.includes(p))) problems.add(`Name the rule the bank broke by being late. ${rules}`);
  return [...problems];
}

/** Lists accounts a letter must not claim under the 15-day rule, and numbers it calls unknown. */
export function checkAccounts(text: string, facts: Facts): string[] {
  const problems: string[] = [];
  const parts = text.split(/\n|(?<=[.!?])\s+(?=\D)/).filter(s => !/\b(?:not (?:cover\w*|part|includ\w*|claim\w*|apply|under|about)|separate(?:ly)?|except|excluding|excluded|apart)\b/i.test(s));
  for (const a of facts.assets.filter(a => a.kind === 'govt_scheme')) {
    const digits = (a.number ?? '').replace(/\D/g, ''), label = a.label.toLowerCase();
    if (parts.some(s => s.toLowerCase().includes(label) || (digits.length > 3 && s.replace(/(?<=\d)[\s-]+(?=\d)/g, '').includes(digits)))) problems.push(`The ${a.label} is a government scheme, so the 15-day rule does not cover it. Leave it out of this letter.`);
  }
  if (/\bnumber\s*(?::|is|was)?\s*(?:unknown|not (?:known|given|provided|available|recorded))\b/i.test(text)) problems.push('Do not write that a number is unknown. Name the account without its number.');
  return problems;
}

/** The words that show a letter answers a demand. */
const ANSWERS: Partial<Record<DemandKind, RegExp>> = {
  succession_certificate: /succession/i, probate: /probate|administration/i, indemnity_bond: /indemnity/i, third_party_surety: /suret|guarant/i,
  legal_heir_proof: /heir|affidavit/i, other_heirs_no_objection: /objection|heir/i, home_branch_only: /branch/i, more_time: /\b15\b|fifteen/i,
};
/** The given name, without titles and initials. */
const givenName = (name: string) => name.toLowerCase().match(/(?<![\p{L}\p{M}])(?!(?:mrs|smt|shri|sri|kum)(?![\p{L}\p{M}]))[\p{L}\p{M}]{3,}/u)?.[0];
/** What a letter needs to be of use, and this one leaves out. demands: what the bank asked for and the letter has to answer. */
export function checkComplete(kind: LetterKind, text: string, facts: Facts, demands: Finding[], today: string): string[] {
  const c = clock(facts, today), amounts = amountsIn(text).map(a => a.value), dates = datesIn(text).map(d => d.iso), missing: string[] = [];
  const states = (...values: number[]) => values.every(v => amounts.includes(v)), says = (iso: string) => dates.some(d => iso.endsWith(d));
  const joined = text.replace(/(?<=\d)[\s-]+(?=\d)/g, ''), claimant = givenName(facts.claimantName ?? '');
  // An account that names someone else as nominee is not this person's to claim.
  const theirs = (nominee?: string) => !claimant || !givenName(nominee ?? '') || givenName(nominee!) === claimant;
  const numbered = facts.assets.filter(a => a.kind !== 'govt_scheme' && /\d/.test(a.number ?? '') && theirs(a.nomineeName));
  const unnamed = numbered.filter(a => !joined.includes(a.number!.replace(/\D/g, '')));
  // One number is enough for the bank to find the case, except where every account is claimed.
  const wanted = kind === 'reply' || kind === 'shortfall' ? (unnamed.length === numbered.length ? unnamed.slice(0, 1) : []) : unnamed;
  missing.push(...wanted.map(a => `the number of the ${a.label.toLowerCase()} (${a.number})`));
  if (kind === 'claim') return missing;

  if (c.deadline) {
    if (!says(facts.documentsReceivedOn!)) missing.push(`the day the bank had every document (${longDate(facts.documentsReceivedOn!)})`);
    if (!says(c.deadline)) missing.push(`the last of the 15 days (${longDate(c.deadline)})`);
  }
  if (kind === 'reply' || kind === 'complaint') for (const d of new Set(demands.filter(f => f.verdicts.some(v => v.verdict === 'cannot_ask')).map(f => f.demand))) if (ANSWERS[d]?.test(text) === false && !(d === 'more_time' && c.deadline && says(c.deadline))) missing.push(`that the bank can’t ask for ${DEMANDS[d]}`);
  if (kind === 'reply') return missing;

  const balances = facts.assets.filter(a => a.kind === 'deposit').map(a => a.balance);
  if (!facts.depositsPaidOn && c.principal && !states(c.principal) && !states(...balances)) missing.push(`the money the bank still holds (${rupees(c.principal)})`);
  const parts = [c.interest, c.lockerOwed].filter((n): n is number => !!n);
  if (c.stillOwed && !states(c.stillOwed) && !(c.stillOwed === c.total && states(...parts))) missing.push(`what the bank owes for the delay so far (at least ${rupees(c.stillOwed)})`);
  return missing;
}

/** Says why a kind of letter should not be sent now, or null if it is right to send. */
export function checkLetterKind(kind: LetterKind, facts: Facts, today: string): string | null {
  const c = clock(facts, today);
  if (kind === 'complaint' && c.status !== 'late') return c.status === 'running' ? `The bank is still in time until ${longDate(c.deadline!)}. A delay complaint would be wrong today.` : 'The clock does not show an unpaid, late claim.';
  if (kind === 'claim' && c.status === 'late') return 'The bank already has the claim and is late. Write a complaint instead.';
  if (kind === 'shortfall' && c.status === 'late') {
    if (facts.depositsPaidOn === null && c.principal > 0) return 'No payment is recorded. If the bank has paid, record depositsPaidOn and amountPaid first. Otherwise this is a complaint, not a shortfall.';
    return 'No locker date is recorded, so the locker is still counted as late. If the bank has written to fix an inventory date, record the date of that letter as lockerDateOfferedOn first. Otherwise write a complaint.';
  }
  if (kind === 'shortfall' && c.status !== 'paid_short') return 'This letter is for a bank that has paid but left money out. The clock does not show that.';
  if (kind === 'ombudsman') {
    if (!c.ombudsman || !facts.complaintFiledOn) return 'The family must complain to the bank first.';
    if (today > c.ombudsman.closesOn) return `The ombudsman window closed on ${longDate(c.ombudsman.closesOn)}.`;
    const replied = [facts.depositsPaidOn, facts.lockerDateOfferedOn].some(d => d !== null && d >= facts.complaintFiledOn!);
    if (!replied && today < c.ombudsman.opensOn) return `Without a reply from the bank, the ombudsman window opens on ${longDate(c.ombudsman.opensOn)}.`;
  }
  return null;
}

/** The 15 days start only when the bank really has the papers, so the quote must say so. */
export function saysReceived(quote: string): boolean {
  if (answerIn(quote)) return saysReceived(answerIn(quote)![2]!) || repliesReceived({ from: 'family', text: quote });
  if (saysReceivedIn(quote)) return true;
  // "It has not paid" says nothing about the papers, so it must not cancel the rest of the quote.
  const q = squash(quote).replace(/(?:\bnot|n't)\s+(?:yet\s+)?(?:been\s+)?(?:paid|pay|settled|replied|responded|answered)\b/g, ' ');
  if (/\b(please|kindly|must|should|to be|not|once|if|unless|until|except|missing|incomplete)\b|n't\b/.test(q)) return false;
  return /\b(received|acknowledged?|accepted|submitted|handed|gave|given|deposited)\b/.test(q)
    || /\b(?:has|had|have|got|holds?)\s+(?:(?:all|every|each|the|my|our|your|his|her|their|these|of|complete|full|original|required|necessary|set)\s+){0,5}(?:documents?|papers?|paperwork|everything)\b/.test(q);
}

/** Whether a note is the family's short answer to our question about the papers. A date alone means nothing without that question. */
export function repliesReceived(note: Pick<Doc, 'from' | 'text'>): boolean {
  const reply = note.from === 'family' ? answerIn(note.text ?? '') : null;
  return reply !== null && answersReceived(squash(reply[1]!), squash(reply[2]!));
}

/** The line holding this amount, when it is the only amount in the paper. It can then stand in for a quote that missed it. */
export function onlyAmountLine(doc: Doc, value: number): string | null {
  const held = (doc.text ?? '').split('\n').flatMap(line => amountsIn(plain(line)).map(a => ({ line: line.trim(), value: a.value })));
  return held.length && held.every(a => a.value === value) ? held[0]!.line : null;
}

/** The days a quote can mean. A date without a year is the last one that has passed, because everything recorded here has already happened. */
function daysSaid(text: string, today: string): string[] {
  const year = Number(today.slice(0, 4));
  const passed = (iso: string) => iso.length > 5 ? [iso] : [0, 1, 2, 3, 4].map(n => `${year - n}-${iso}`).filter(d => isIsoDate(d) && d <= today).slice(0, 1);
  const ago = [...text.matchAll(AGO)].map(m => addDays(today, -valueOf(m[1]!) * (/week/i.test(m[2]!) ? 7 : 1)));
  return [...datesIn(text).flatMap(d => passed(d.iso)), ...ago, ...(/\btoday\b/i.test(text) ? [today] : []), ...(/\byesterday\b/i.test(text) ? [addDays(today, -1)] : [])];
}

/** Checks that a value is really what its quote says. */
export function valueMatchesQuote(value: string | number, quote: string, today: string): boolean {
  const text = plain(quote);
  if (typeof value === 'number') return [...text.replace(/(\d)\s?(k|l|cr)\b/gi, (_, d: string, unit: string) => `${d} ${SHORT[unit.toLowerCase()]}`).matchAll(ANY_NUMBER)].some(m => Math.abs(valueOf(m[0]) - value) < 1);
  if (!isIsoDate(value)) return true;
  if (daysSaid(text, today).includes(value)) return true;
  if (datesIn(text).some(d => d.iso.length > 5)) return false;
  const [y, m, d] = value.split('-') as [string, string, string];
  const month = MONTHS[Number(m) - 1]!;
  const q = text.toLowerCase();
  return q.includes(y) && new RegExp(`(^|\\D)0?${Number(d)}(\\D|$|st|nd|rd|th)`).test(q) && (q.includes(month.slice(0, 3)) || new RegExp(`(^|\\D)0?${Number(m)}(\\D|$)`).test(q));
}
