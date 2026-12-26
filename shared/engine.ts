import { addDays, daysBetween } from './dates.ts';
import { BANK_RATES, DAYS_ALLOWED, LOCKER_PER_DAY, THRESHOLD } from './rules.ts';
import { DEMANDS, type Asset, type AssetRoute, type Clock, type DemandKind, type DemandVerdict, type DocumentKind, type Facts, type RouteName, type Verdict } from './types.ts';

const BASE: DocumentKind[] = ['claim_form', 'death_certificate', 'claimant_id'];
const named = (a: Asset) => a.nomination === 'nominee' || a.nomination === 'survivorship';

function routeOne(facts: Facts, a: Asset, unnamedTotal: number): Omit<AssetRoute, 'assetId'> {
  const locker = a.kind === 'locker';
  const out = (route: RouteName, paras: string[], documents: DocumentKind[], note: string, missing: string[] = []) => ({ route, paras, documents, note, missing });

  if (a.kind === 'govt_scheme') return out('not_covered', ['282'], [], 'This is a government savings scheme. It has its own claim rules, so the 15-day clock does not apply here.');
  if (facts.bankType === 'cooperative') return out('not_covered', [], [], 'Co-operative banks follow a separate version of these rules. Day 16 does not cover them yet.');
  if (facts.courtOrder === 'yes') return out('court_order', locker ? ['304'] : ['293'], ['court_order'], 'A court order blocks payment, so the claim waits until the court changes it.');

  const missing: string[] = [];
  if (facts.bankType === 'unknown') missing.push('bankType');
  if (a.nomination === 'unknown') missing.push('nomination');
  if (!missing.length && named(a)) {
    return locker
      ? out('nominee', ['303', '306', '320'], BASE, 'A nominee is registered, so three documents are enough.')
      : out('nominee', ['284', '286', '319'], BASE, 'A nominee is registered, so three documents are enough, whatever the amount.');
  }
  if (a.nomination === 'none') {
    if (facts.will === 'unknown') missing.push('will');
    if (facts.dispute === 'unknown') missing.push('dispute');
  }
  if (missing.length) return out('need_facts', [], [], 'More information is needed before choosing a route.', missing);

  if (facts.dispute === 'yes') return out('dispute', locker ? ['312'] : ['293', '294'], [...BASE, 'court_order'], 'The heirs disagree, so the bank needs a court document.');
  if (facts.will === 'yes') return out('will', locker ? ['310', '311'] : ['291', '292', '294'], [...BASE, 'probate'], 'There is a will, so the bank normally asks for probate, though it may choose not to.');
  if (locker) return out('simplified', ['308', '309', '313', '320'], [...BASE, 'other_heirs_no_objection', 'legal_heir_proof', 'indemnity_bond'], 'No nominee and no dispute, so no court papers are needed.');
  if (unnamedTotal <= THRESHOLD) return out('simplified', ['287', '288', '289', '319'], [...BASE, 'indemnity_bond', 'other_heirs_no_objection', 'legal_heir_proof'], 'No nominee, and the total is within ₹15 lakh, so the simplified procedure applies.');
  return out('above_threshold', ['290', '319'], [...BASE, 'indemnity_bond', 'other_heirs_no_objection', 'legal_heir_proof'], 'No nominee, and the total is above ₹15 lakh, so the bank can ask for more.');
}

export function routeAssets(facts: Facts): AssetRoute[] {
  const unnamedTotal = facts.assets.filter(a => a.kind === 'deposit' && a.nomination === 'none').reduce((s, a) => s + a.balance, 0);
  return facts.assets.map(a => ({ assetId: a.id, ...routeOne(facts, a, unnamedTotal) }));
}

type Answer = [Verdict, string | null, string];
const HUMAN: Answer = ['unclear', null, 'The rules we hold do not settle this. Ask the bank to name the rule it relies on.'];

function judge(route: AssetRoute, locker: boolean, demand: DemandKind): Answer {
  if (route.route === 'not_covered' || route.route === 'need_facts') return ['unclear', route.paras[0] ?? null, route.note];
  if (demand === 'other') return HUMAN;
  if (demand === 'more_time') return ['cannot_ask', locker ? '320' : '319', 'The limit is 15 calendar days from the day the bank has all the required documents.'];
  if (demand === 'home_branch_only') return ['cannot_ask', '317', 'A claim can be handed in at any branch.'];

  const listed = locker ? (route.route === 'nominee' ? '303' : '309') : route.route === 'nominee' ? '286' : '288';
  if (BASE.includes(demand as DocumentKind)) return ['can_ask', listed, 'This is on the required list for every claim.'];

  const court = demand === 'succession_certificate' || demand === 'probate';
  switch (route.route) {
    case 'nominee':
      return ['cannot_ask', locker ? '306' : '286', locker
        ? 'A nominee is registered for the locker. This is not required unless something is wrong with the nomination.'
        : 'A nominee is registered. The bank may only ask for the claim form, death certificate and ID, whatever the amount.'];
    case 'simplified':
      if (court) return ['cannot_ask', locker ? '309' : '288', 'This claim follows the simplified procedure, which does not need court papers.'];
      if (demand === 'third_party_surety') return locker ? HUMAN : ['cannot_ask', '289', 'For claims up to ₹15 lakh, the bank must not ask other people to stand guarantee.'];
      return ['can_ask', locker && demand === 'indemnity_bond' ? '313' : listed, 'There is no nominee, so this is on the required list.'];
    case 'above_threshold':
      if (demand === 'succession_certificate') return ['one_option', '290', 'This is one way to prove the claim. A legal heir certificate or sworn affidavit, with the other papers, is the other.'];
      if (demand === 'probate') return HUMAN;
      return ['can_ask', '290', 'The total is above ₹15 lakh and there is no nominee, so the bank may ask for this.'];
    case 'will':
      if (demand === 'third_party_surety') return locker ? HUMAN : ['cannot_ask', '294', 'In a will case the bank must not insist on guarantors.'];
      if (demand === 'probate') return ['can_ask', locker ? '310' : '291', 'There is a will, so the bank may ask for probate. It may also choose to act without it.'];
      if (demand === 'succession_certificate') return HUMAN;
      return ['one_option', locker ? '311' : '292', 'The bank asks for this when it agrees to act on the will without probate.'];
    case 'dispute':
      if (demand === 'third_party_surety') return locker ? HUMAN : ['cannot_ask', '294', 'In a dispute case the bank must not insist on guarantors.'];
      if (court) return ['one_option', locker ? '312' : '293', 'The heirs disagree, so a court document is needed. This is one of the kinds accepted.'];
      return HUMAN;
    default:
      return HUMAN;
  }
}

export function checkDemand(facts: Facts, demand: DemandKind): DemandVerdict[] {
  const kinds = new Map(facts.assets.map(a => [a.id, a.kind]));
  return routeAssets(facts).map(r => {
    const [verdict, para, why] = judge(r, kinds.get(r.assetId) === 'locker', demand);
    return { assetId: r.assetId, verdict, para, why };
  });
}

/** The paragraphs that apply in a case: for the 15 days and the money once they are over, and for everything else. */
export function caseParas(facts: Facts): { delay: string[]; other: string[] } {
  const kinds = facts.bankType === 'cooperative' ? [] : facts.assets.map(a => a.kind);
  const delay = [...(kinds.includes('deposit') ? ['319', '321'] : []), ...(kinds.includes('locker') ? ['320', '322'] : [])].sort();
  const asked = (Object.keys(DEMANDS) as DemandKind[]).flatMap(d => checkDemand(facts, d).flatMap(v => v.para ?? []));
  const other = new Set([...routeAssets(facts).flatMap(r => r.paras), ...asked].filter(p => !delay.includes(p)));
  return { delay, other: [...other].sort() };
}

export function bankRateOn(date: string, own: number | null): number | null {
  const row = BANK_RATES.filter(r => r.from <= date).at(-1);
  return row ? row.pct : own;
}

export function clock(facts: Facts, today: string): Clock {
  const covered = facts.bankType === 'cooperative' ? [] : facts.assets.filter(a => a.kind !== 'govt_scheme');
  const deposits = covered.filter(a => a.kind === 'deposit');
  const hasLocker = covered.some(a => a.kind === 'locker');
  const principal = deposits.reduce((s, a) => s + a.balance, 0);
  const ombudsman = facts.complaintFiledOn ? { opensOn: addDays(facts.complaintFiledOn, 31), closesOn: addDays(facts.complaintFiledOn, 120) } : null;
  const received = facts.documentsReceivedOn;
  if (!received || !covered.length || today < received) {
    return { status: 'not_started', day: null, deadline: null, daysLate: 0, depositDaysLate: 0, lockerDaysLate: 0, principal, ratePct: null, interest: 0, lockerOwed: 0, total: 0, stillOwed: 0, ombudsman };
  }

  const deadline = addDays(received, DAYS_ALLOWED);
  const lateBy = (end: string | null) => Math.max(0, daysBetween(deadline, end && end < today ? end : today));
  const depositDaysLate = deposits.length ? lateBy(facts.depositsPaidOn) : 0;
  const lockerDaysLate = hasLocker ? lateBy(facts.lockerDateOfferedOn) : 0;

  const bankRate = bankRateOn(received, facts.bankRatePct);
  const ratePct = bankRate === null ? null : bankRate + 4;
  const interest = depositDaysLate === 0 ? 0 : ratePct === null ? null : Math.round((principal * ratePct * depositDaysLate) / 36_500);
  const lockerOwed = lockerDaysLate * LOCKER_PER_DAY;
  const total = (interest ?? 0) + lockerOwed;

  const depositsDone = !deposits.length || facts.depositsPaidOn !== null;
  const lockerDone = !hasLocker || facts.lockerDateOfferedOn !== null;
  const stillOwed = facts.depositsPaidOn === null ? total : Math.max(0, principal + total - (facts.amountPaid ?? principal));
  const daysLate = Math.max(depositDaysLate, lockerDaysLate);
  const status = depositsDone && lockerDone ? (stillOwed > 0 ? 'paid_short' : 'settled') : daysLate > 0 ? 'late' : 'running';

  return { status, day: daysBetween(received, today), deadline, daysLate, depositDaysLate, lockerDaysLate, principal, ratePct, interest, lockerOwed, total, stillOwed, ombudsman };
}
