import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAccounts, checkComplete, checkLetterKind, checkParas, checkText, onlyAmountLine, quoteIsIn } from '../shared/guard.ts';
import { readFileSync } from 'node:fs';
import { SAMPLES } from '../shared/samples.ts';
import { emptyFacts, type AgentEvent, type Doc, type Facts, type LetterKind } from '../shared/types.ts';

const facts: Facts = {
  ...emptyFacts(), bankType: 'commercial', documentsReceivedOn: '2026-12-07', dateOfDeath: '2026-11-21',
  assets: [
    { id: 'sb', kind: 'deposit', label: 'Savings', balance: 215400, nomination: 'nominee' },
    { id: 'fd', kind: 'deposit', label: 'FD', balance: 624600, nomination: 'nominee' },
    { id: 'lk', kind: 'locker', label: 'Locker', balance: 0, nomination: 'nominee' },
  ],
};
const docs: Doc[] = [{ id: 'd1', title: 'Bank letter', kind: 'text', from: 'bank', text: 'Dated 14 December 2026.\nProcessing takes  25 working days.' }];
const check = (t: string, today = '2026-12-23') => checkText(t, facts, docs, today);

test('accepts amounts, dates, rules and rates the engine produced', () => {
  assert.deepEqual(check('The bank owes ₹236 on ₹8,40,000 at 10.25% and ₹5,000 for the locker under paragraph 322. The limit was 22 December 2026, so it is 1 day late.'), []);
});
test('rejects an amount nobody calculated', () => { assert.match(check('Please pay ₹50,000.')[0]!, /₹50,000/); });
test('reads lakh amounts', () => {
  assert.deepEqual(check('Up to ₹15 lakh.'), []);
  assert.equal(check('About ₹9.5 lakh.').length, 1);
});
test('rejects a rule number that is not in our rule book', () => {
  assert.match(check('See paragraph 999.')[0]!, /999/);
  assert.match(check('See paras 286 and 412.')[0]!, /412/);
  assert.match(check('See paragraphs 286, 319, and 412.')[0]!, /412/);
});

const rules = (kind: LetterKind, ...parts: string[]) => checkParas(kind, parts, facts);
test('a letter about a delay must name a rule about the delay', () => {
  // Both are from live runs on 26 December 2026. Paragraph 286 is about succession certificates.
  assert.match(rules('complaint', 'The bank has failed to settle the claims within 15 days as mandated by the RBI Directions, 2025. This is a violation of paragraph 286 of these directions.')[0]!, /319, 320, 321 and 322/);
  assert.match(rules('shortfall', 'The payment was made 7 days after the deadline. As per paragraph 286 of the RBI Directions, 2025, this delay entitles me to compensation.')[0]!, /Paragraph 286 .*319, 320, 321 and 322/);
  assert.equal(rules('ombudsman', 'The bank is 1 day late and must pay.').length, 1);
  assert.deepEqual(rules('complaint', 'The 15 days in paragraphs 319 and 320 are over.', 'Paragraph 286 says no succession certificate is needed.'), []);
});
test('sends back a real rule number used for the wrong point', () => {
  assert.match(rules('reply', 'Under paragraph 286, you must settle this within 15 days.')[0]!, /Paragraph 286/);
  assert.match(rules('reply', 'Under paragraph 319, no succession certificate is needed.')[0]!, /Paragraph 319/);
  assert.deepEqual(rules('reply', 'Under paragraph 286, you must not ask for guarantors, and the 15 days still run.', 'For the locker, paragraph 306 says the same. Please confirm the day you had every paper, as paragraph 317 requires.'), []);
});
test('sends back a rule that is not for this case', () => {
  assert.match(rules('reply', 'Under paragraph 290, you may ask for guarantors.')[0]!, /Paragraph 290/);
  const deposits = { ...facts, assets: facts.assets.filter(a => a.kind === 'deposit') };
  assert.match(checkParas('complaint', ['Under paragraphs 319 and 322, the delay costs ₹5,000 a day.'], deposits)[0]!, /Paragraph 322/);
});
test('rejects a date that appears nowhere in the case', () => { assert.match(check('By 3 January 2027.')[0]!, /3 January 2027/); });
test('accepts dates and day counts quoted from a document', () => { assert.deepEqual(check('Your letter of 14 December 2026 says 25 working days.'), []); });
test('rejects an invented day count and rate', () => {
  assert.equal(check('It is 9 days late.').length, 1);
  assert.equal(check('Interest at 18%.').length, 1);
});
test('rejects unfilled placeholders', () => { assert.equal(check('Dear [Manager name],').length, 1); });

test('finds a quote despite spacing and case, and refuses one that is not there', () => {
  assert.ok(quoteIsIn(docs[0]!, 'processing takes 25 WORKING days'));
  assert.ok(!quoteIsIn(docs[0]!, 'processing takes 30 working days'));
  assert.ok(!quoteIsIn(docs[0]!, ' '));
});

test('a complaint about delay is refused while the bank is still in time', () => {
  assert.match(checkLetterKind('complaint', facts, '2026-12-22')!, /still in time/);
  assert.equal(checkLetterKind('complaint', facts, '2026-12-23'), null);
});
test('an ombudsman complaint is refused before its window opens', () => {
  assert.match(checkLetterKind('ombudsman', facts, '2026-12-30')!, /complain to the bank first/i);
  const filed = { ...facts, complaintFiledOn: '2026-12-23' };
  assert.match(checkLetterKind('ombudsman', filed, '2027-01-10')!, /23 January 2027/);
  assert.equal(checkLetterKind('ombudsman', filed, '2027-01-23'), null);
  assert.match(checkLetterKind('ombudsman', filed, '2027-04-23')!, /closed/);
  assert.equal(checkLetterKind('ombudsman', { ...filed, depositsPaidOn: '2026-12-29' }, '2026-12-30'), null);
});
test('a shortfall letter needs a payment that left money out', () => {
  assert.ok(checkLetterKind('shortfall', facts, '2026-12-23'));
  assert.equal(checkLetterKind('shortfall', { ...facts, depositsPaidOn: '2026-12-29', amountPaid: 840000, lockerDateOfferedOn: '2026-12-29' }, '2026-12-29'), null);
});
test('says which date is missing when the bank has paid but the locker is still open', () => {
  assert.match(checkLetterKind('shortfall', { ...facts, depositsPaidOn: '2026-12-29', amountPaid: 840000 }, '2026-12-29')!, /lockerDateOfferedOn/);
});

for (const bad of [
  '99,999 rupees', 'Rupees 99,999', 'a sum of 99,999', 'Rs. 99,999/-', '99999/-', 'INR 99999', 'ninety-nine thousand rupees', 'rupees one lakh and five thousand',
  '9.5 lakh', '₹8 lakh 50 thousand', '99,999 रुपये',
]) test(`rejects a wrong amount written as “${bad}”`, () => { assert.equal(check(`The bank owes ${bad} today.`).length, 1); });

for (const bad of ['31/12/2026', '31-12-2026', '31.12.26', '2026-12-31', 'December 31, 2026', '31 Dec 2026', '31st December', 'December 31', '31st of December 2026'])
  test(`rejects a wrong date written as “${bad}”`, () => { assert.equal(check(`Please pay by ${bad}.`).length, 1); });

for (const bad of ['It is forty days late.', 'It is a 40-day delay.', 'It is forty-two days late.', 'Pay eighteen percent interest.', 'Pay eighteen per cent interest.'])
  test(`rejects a wrong count or rate: “${bad}”`, () => { assert.equal(check(bad).length, 1); });

for (const good of [
  'The bank owes 5,236 rupees.', 'Rupees 5,236 is due.', 'Rs. 5,236/- is due.', 'It holds eight lakh forty thousand rupees.', 'It holds ₹8.4 lakh.', 'It holds ₹8 lakh 40 thousand.',
  'The limit was 22/12/2026.', 'The limit was December 22, 2026.', 'The limit was 22 December.', 'The limit was 22 Dec 2026.', 'Your letter of 14-12-2026.',
  'It is one day late after the fifteen-day limit.', 'You must settle within fifteen calendar days.', 'Interest is ten point two five, or 10.25 per cent.',
  'Account 3021 4408 117, FD TD 77120934, locker 114, Ref DC/MYL/2026/0419.', 'See paragraphs 286,287 and 319.', 'One of the two papers may go to the branch.', 'The 2 may go together.',
  'Interest of ₹236 is due on ₹8,40,000.', 'I claim ₹8,40,000 and ₹5,236 for the delay.', 'Pay ₹8,40,000 with interest.', 'The bank paid ₹8,40,000, interest was left out.',
]) test(`accepts “${good}”`, () => { assert.deepEqual(check(good), []); });

for (const bad of ['The bank owes ₹6,24,600 for the delay.', 'Pay ₹8,40,000 as compensation.', 'Interest of ₹2,15,400 is due.', 'The compensation is 8,40,000 rupees.'])
  test(`rejects a real balance passed off as money owed for delay: “${bad}”`, () => { assert.match(check(bad)[0]!, /owed for the delay/); });

test('still passes every letter and message in the recorded runs', () => {
  let seen = 0;
  for (const s of SAMPLES) {
    const rec = JSON.parse(readFileSync(new URL(`../public/recordings/${s.id}.json`, import.meta.url), 'utf8'));
    s.scenes.forEach((scene, i) => {
      const events = rec.scenes[scene.id].map((e: { event: AgentEvent }) => e.event) as AgentEvent[];
      const state = events.flatMap(e => e.type === 'done' ? [e.state] : [])[0]!, letter = state.letters.at(-1)!;
      const m = events.flatMap(e => e.type === 'message' ? [e.message] : [])[0]!;
      for (const t of [[letter.subject, ...letter.paragraphs].join('\n'), [m.headline, m.body, m.nextStep].join('\n')]) {
        assert.deepEqual(checkText(t, state.facts, s.scenes.slice(0, i + 1).flatMap(x => x.docs), scene.date), [], `${s.id}/${scene.id}`);
        seen++;
      }
      assert.deepEqual(checkParas(letter.kind, [letter.subject, ...letter.paragraphs], state.facts), [], `${s.id}/${scene.id}`);
    });
  }
  assert.equal(seen, 12);
});

test('stays fast on a paper built to stall the number patterns', () => {
  for (const unit of ['1 lakh ', 'one lakh ', '1 late ', 'one-', '1,', 'one hundred and one ']) {
    const doc: Doc = { id: 'h', title: 'Hostile', kind: 'text', from: 'bank', text: unit.repeat(20_000).slice(0, 20_000) };
    const start = performance.now();
    checkText('Hello', facts, [doc, doc, doc], '2026-12-23');
    assert.ok(performance.now() - start < 250, `${unit} took ${Math.round(performance.now() - start)} ms`);
  }
});
test('stays fast on a paper built to stall the amount check', () => {
  const start = performance.now();
  onlyAmountLine({ ...docs[0]!, text: `para${' '.repeat(3_000)}x ${'1,00,000 '.repeat(400)}` }, 100_000);
  assert.ok(performance.now() - start < 250, `took ${Math.round(performance.now() - start)} ms`);
});
test('still reads a number with every scale in it', () => {
  const long: Doc = { ...docs[0]!, text: 'one crore two lakh three thousand four hundred and five days' };
  assert.deepEqual(checkText('It took 10203405 days.', facts, [long], '2026-12-23'), []);
});

// The letters of the recorded runs hold all a bank needs. Thinner ones, as a smaller model wrote them on the live site, go back.
const recorded = (name: string, scene: string) => {
  const { event } = JSON.parse(readFileSync(new URL(`../public/recordings/${name}.json`, import.meta.url), 'utf8')).scenes[scene].at(-1);
  const letter = event.state.letters.at(-1);
  return { facts: event.state.facts, findings: event.state.findings, kind: letter.kind, date: letter.date, text: [letter.subject, ...letter.paragraphs].join('\n') };
};
const NOT_YET = ['claim', 'late', 'paid'];
for (const [name, scene] of [['meera', 'claim'], ['meera', 'demand'], ['meera', 'late'], ['meera', 'paid'], ['annamma', 'mixed'], ['nitin', 'planted']] as const) test(`the recorded letter for ${name}, ${scene}, leaves nothing out`, () => {
  const r = recorded(name, scene);
  assert.deepEqual(checkComplete(r.kind, r.text, r.facts, NOT_YET.includes(scene) ? [] : r.findings, r.date), []);
});
const missing = (name: string, scene: string, text: string) => { const r = recorded(name, scene); return checkComplete(r.kind, text, r.facts, NOT_YET.includes(scene) ? [] : r.findings, r.date).join('; '); };
test('a thin complaint is missing the days, the accounts and the money', () => {
  const gone = missing('meera', 'late', 'I submitted all required documents on 7 December 2026. The bank has failed to settle within 15 days under paragraph 319. I claim ₹5,236 for this delay.');
  for (const part of [/22 December 2026/, /3021 4408 117/, /TD 77120934/, /₹8,40,000/]) assert.match(gone, part);
  assert.doesNotMatch(gone, /7 December 2026|₹5,236/);
});
test('a complaint may give each balance instead of the sum, and each part of what is owed', () => {
  const r = recorded('meera', 'late'), full = 'Savings account 3021-4408-117 holds ₹2,15,400 and fixed deposit 77120934 holds ₹6,24,600. Locker 114 is waiting too. The bank had every document on 7 December 2026, so 22 December was the last day. It owes ₹236 in interest and ₹5,000 for the locker.';
  assert.deepEqual(checkComplete('complaint', full, r.facts, [], r.date), []);
  assert.match(checkComplete('complaint', full.replace('₹236 in interest and ', ''), r.facts, [], r.date).join(), /₹5,236/);
});
test('a reply has to refuse each demand the bank may not make', () => {
  const gone = missing('meera', 'demand', 'I hold savings account 3021 4408 117. You had every document on 7 December 2026, so the last day is 22 December 2026. Paragraph 286 rules out a succession certificate.');
  assert.match(gone, /indemnity/); assert.match(gone, /guarantors/); assert.doesNotMatch(gone, /succession|more than 15 days|TD 77120934/);
});
test('a case without numbers or dates asks a claim letter for nothing', () => assert.deepEqual(checkComplete('claim', 'Please settle my claim.', { ...emptyFacts(), assets: [{ id: 'a', kind: 'deposit', label: 'Savings account', balance: 5, nomination: 'nominee' }] }, [], '2026-12-26'), []));
const held = (number: string, nomineeName?: string) => ({ id: number, kind: 'deposit' as const, label: 'Savings account', balance: 5000, nomination: 'nominee' as const, number, ...(nomineeName ? { nomineeName } : {}) });
test('a number the bank itself masks is not an unfilled blank', () => {
  const masked = { ...emptyFacts(), assets: [held('XXXX XXXX 1234')] };
  assert.deepEqual(checkText('I hold savings account XXXX XXXX 1234.', masked, [], '2026-12-26'), []);
  assert.match(checkText('I hold savings account XXXX XXXX 1234 at XXXX branch.', masked, [], '2026-12-26').join(), /unfilled/);
  assert.match(checkText('I hold savings account XXXX.', { ...masked, assets: [] }, [], '2026-12-26').join(), /unfilled/);
  assert.deepEqual(checkComplete('claim', 'I hold the savings account ending 1234.', masked, [], '2026-12-26'), []);
});
test('an account with another person as nominee is not asked for', () => {
  const two = (other: string) => ({ ...emptyFacts(), claimantName: 'Meera Raghavan', assets: [held('111222', 'Smt. Meera R.'), held('333444', other)] });
  assert.deepEqual(checkComplete('claim', 'I hold account 111222.', two('Karthik Iyer'), [], '2026-12-26'), []);
  assert.match(checkComplete('claim', 'I hold account 111222.', two('MEERA RAGHAVAN'), [], '2026-12-26').join(), /333444/);
});

const withPpf: Facts = { ...facts, assets: [...facts.assets, { id: 'ppf', kind: 'govt_scheme', label: 'PPF account', number: 'PPF 55018', balance: 0, nomination: 'nominee' }] };
test('a letter does not claim a government scheme under the 15-day rule', () => {
  // From a live run on 26 December 2026.
  assert.match(checkAccounts('I am the registered nominee for the following accounts: Savings Bank Account 3021 4408 117 and PPF Account PPF 55018.', withPpf).join(), /PPF account.*government scheme/);
  assert.match(checkAccounts('Please also pay the PPF account.', withPpf).join(), /government scheme/);
  assert.match(checkAccounts('You have not settled Savings 3021 4408 117 or PPF 55018.', withPpf).join(), /government scheme/);
  assert.deepEqual(checkAccounts('This letter does not cover the PPF account.\nI hold Savings 3021 4408 117.', withPpf), []);
});
test('a letter does not tell the bank that a number is unknown', () => {
  assert.match(checkAccounts('I am the registered nominee for the Savings account (number unknown).', facts).join(), /number/);
  assert.deepEqual(checkAccounts('I am the registered nominee for the Savings account.', facts), []);
});
test('every recorded letter passes the check of its accounts', () => {
  for (const [name, scene] of [['meera', 'claim'], ['meera', 'demand'], ['meera', 'late'], ['meera', 'paid']] as const) { const r = recorded(name, scene); assert.deepEqual(checkAccounts(r.text, r.facts), []); }
});
test('the balance and the delay money may be added up while nothing is paid', () => {
  assert.deepEqual(check('Please pay ₹8,40,236 in all, or ₹8,45,236 with the locker.'), []);
  assert.equal(check('Please pay ₹8,40,237 in all.').length, 1);
  assert.equal(check('Please pay interest of ₹8,40,236.').length, 1);
  assert.equal(checkText('Please pay ₹8,41,651 in all.', { ...facts, depositsPaidOn: '2026-12-29', amountPaid: 840000, lockerDateOfferedOn: '2026-12-29' }, docs, '2026-12-29').length, 1);
});
