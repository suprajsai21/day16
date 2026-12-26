import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caseParas, routeAssets, checkDemand, clock } from '../shared/engine.ts';
import { emptyFacts, type Facts, type Asset } from '../shared/types.ts';

const savings = (over: Partial<Asset> = {}): Asset => ({ id: 'sb', kind: 'deposit', label: 'Savings account', balance: 215400, nomination: 'nominee', ...over });
const locker = (over: Partial<Asset> = {}): Asset => ({ id: 'lk', kind: 'locker', label: 'Locker 114', balance: 0, nomination: 'nominee', ...over });
const facts = (assets: Asset[], over: Partial<Facts> = {}): Facts => ({ ...emptyFacts(), bankType: 'commercial', courtOrder: 'no', assets, ...over });
const only = (f: Facts) => routeAssets(f)[0]!;

test('a nominated deposit needs only claim form, death certificate and ID', () => {
  const r = only(facts([savings()]));
  assert.equal(r.route, 'nominee');
  assert.deepEqual(r.documents, ['claim_form', 'death_certificate', 'claimant_id']);
  assert.ok(r.paras.includes('286'));
});

test('a nominated deposit stays on the nominee route however large it is', () => {
  assert.equal(only(facts([savings({ balance: 9_000_000 })])).route, 'nominee');
});

test('no nominee and up to 15 lakh uses the simplified route', () => {
  const r = only(facts([savings({ nomination: 'none', balance: 1_500_000 })], { will: 'no', dispute: 'no' }));
  assert.equal(r.route, 'simplified');
  assert.ok(r.documents.includes('indemnity_bond'));
});

test('no nominee and above 15 lakh in total uses the higher-value route', () => {
  const f = facts([savings({ nomination: 'none', balance: 900_000 }), savings({ id: 'fd', nomination: 'none', balance: 700_000 })], { will: 'no', dispute: 'no' });
  assert.deepEqual(routeAssets(f).map(r => r.route), ['above_threshold', 'above_threshold']);
});

test('nominated money does not push other accounts over the threshold', () => {
  const f = facts([savings({ balance: 2_000_000 }), savings({ id: 'fd', nomination: 'none', balance: 700_000 })], { will: 'no', dispute: 'no' });
  assert.equal(routeAssets(f)[1]!.route, 'simplified');
});

test('lists the paragraphs that apply in a case', () => {
  assert.deepEqual(caseParas(facts([savings()])), { delay: ['319', '321'], other: ['284', '286', '317'] });
  assert.deepEqual(caseParas(facts([locker()])), { delay: ['320', '322'], other: ['303', '306', '317'] });
  assert.deepEqual(caseParas(facts([savings({ kind: 'govt_scheme', label: 'PPF' })])), { delay: [], other: ['282'] });
  assert.deepEqual(caseParas(facts([savings({ nomination: 'unknown' })])), { delay: ['319', '321'], other: [] });
});

test('PPF and SCSS are outside these rules', () => {
  assert.equal(only(facts([savings({ kind: 'govt_scheme', label: 'PPF' })])).route, 'not_covered');
});

test('co-operative banks are flagged as not covered rather than given the wrong paragraph', () => {
  assert.equal(only(facts([savings()], { bankType: 'cooperative' })).route, 'not_covered');
});

test('a court order stops every route', () => {
  assert.equal(only(facts([savings()], { courtOrder: 'yes' })).route, 'court_order');
});

test('a dispute or a will leaves the simplified route', () => {
  const a = savings({ nomination: 'none' });
  assert.equal(only(facts([a], { dispute: 'yes', will: 'no' })).route, 'dispute');
  assert.equal(only(facts([a], { dispute: 'no', will: 'yes' })).route, 'will');
});

test('missing answers are reported instead of guessed', () => {
  const r = only(facts([savings({ nomination: 'none' })]));
  assert.equal(r.route, 'need_facts');
  assert.deepEqual(r.missing, ['will', 'dispute']);
  assert.deepEqual(only(facts([savings({ nomination: 'unknown' })])).missing, ['nomination']);
});

test('a bank cannot ask a nominee for a succession certificate, bond or guarantors', () => {
  const f = facts([savings(), locker()]);
  for (const kind of ['succession_certificate', 'indemnity_bond', 'third_party_surety'] as const) {
    const v = checkDemand(f, kind);
    assert.deepEqual(v.map(x => x.verdict), ['cannot_ask', 'cannot_ask'], kind);
    assert.deepEqual(v.map(x => x.para), ['286', '306'], kind);
  }
});

test('without a nominee under 15 lakh the bond is allowed but guarantors are not', () => {
  const f = facts([savings({ nomination: 'none' })], { will: 'no', dispute: 'no' });
  assert.equal(checkDemand(f, 'indemnity_bond')[0]!.verdict, 'can_ask');
  assert.equal(checkDemand(f, 'legal_heir_proof')[0]!.verdict, 'can_ask');
  assert.equal(checkDemand(f, 'other_heirs_no_objection')[0]!.verdict, 'can_ask');
  const surety = checkDemand(f, 'third_party_surety')[0]!;
  assert.deepEqual([surety.verdict, surety.para], ['cannot_ask', '289']);
  assert.equal(checkDemand(f, 'succession_certificate')[0]!.verdict, 'cannot_ask');
});

test('above 15 lakh guarantors are allowed and a succession certificate is only one of two options', () => {
  const f = facts([savings({ nomination: 'none', balance: 2_000_000 })], { will: 'no', dispute: 'no' });
  assert.equal(checkDemand(f, 'third_party_surety')[0]!.verdict, 'can_ask');
  assert.equal(checkDemand(f, 'succession_certificate')[0]!.verdict, 'one_option');
});

test('a longer deadline is never allowed', () => {
  assert.deepEqual(checkDemand(facts([savings(), locker()]), 'more_time').map(v => [v.verdict, v.para]), [['cannot_ask', '319'], ['cannot_ask', '320']]);
});

test('an unlisted demand goes to a person', () => {
  assert.equal(checkDemand(facts([savings()]), 'other')[0]!.verdict, 'unclear');
});

const late = facts([savings(), savings({ id: 'fd', balance: 624600 }), locker(), savings({ id: 'ppf', kind: 'govt_scheme', balance: 210000 })], { documentsReceivedOn: '2026-12-07' });

test('the clock does not start before the bank has the documents', () => {
  assert.equal(clock({ ...late, documentsReceivedOn: null }, '2026-12-20').status, 'not_started');
});

test('day 15 is still in time', () => {
  const c = clock(late, '2026-12-22');
  assert.deepEqual([c.status, c.day, c.deadline, c.daysLate, c.total], ['running', 15, '2026-12-22', 0, 0]);
});

test('day 16 is the first late day and money starts to be owed', () => {
  const c = clock(late, '2026-12-23');
  assert.deepEqual([c.status, c.day, c.depositDaysLate, c.lockerOwed], ['late', 16, 1, 5000]);
  assert.equal(c.principal, 840000);
  assert.equal(c.ratePct, 10.25);
  assert.equal(c.interest, 236);
});

test('interest stops on the day the bank pays and shows what it left out', () => {
  const c = clock({ ...late, depositsPaidOn: '2026-12-29', amountPaid: 840000, lockerDateOfferedOn: '2026-12-29', complaintFiledOn: '2026-12-23' }, '2027-01-10');
  assert.equal(c.status, 'paid_short');
  assert.equal(c.interest, 1651);
  assert.equal(c.lockerOwed, 35000);
  assert.equal(c.total, 36651);
  assert.equal(c.stillOwed, 36651);
});

test('a bank that pays the compensation too is settled', () => {
  assert.equal(clock({ ...late, depositsPaidOn: '2026-12-29', amountPaid: 876651, lockerDateOfferedOn: '2026-12-29' }, '2026-12-30').status, 'settled');
});

test('payment within 15 days owes nothing', () => {
  const c = clock({ ...late, depositsPaidOn: '2026-12-18', amountPaid: 840000, lockerDateOfferedOn: '2026-12-20' }, '2026-12-30');
  assert.deepEqual([c.status, c.total], ['settled', 0]);
});

test('the locker keeps costing the bank after the deposits are paid', () => {
  const c = clock({ ...late, depositsPaidOn: '2026-12-22', amountPaid: 840000 }, '2026-12-25');
  assert.deepEqual([c.status, c.interest, c.lockerOwed], ['late', 0, 15000]);
});

test('the ombudsman opens after 30 full days and closes 90 days later', () => {
  const c = clock({ ...late, complaintFiledOn: '2026-12-23' }, '2026-12-24');
  assert.deepEqual(c.ombudsman, { opensOn: '2027-01-23', closesOn: '2027-04-22' });
});

test('an unknown Bank Rate is refused, not guessed', () => {
  const c = clock({ ...late, documentsReceivedOn: '2026-11-02' }, '2026-12-01');
  assert.equal(c.ratePct, null);
  assert.equal(c.interest, null);
  const own = clock({ ...late, documentsReceivedOn: '2026-11-02', bankRatePct: 6 }, '2026-12-01');
  assert.equal(own.ratePct, 10);
});
