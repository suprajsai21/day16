export type YesNo = 'yes' | 'no' | 'unknown';
export type AssetKind = 'deposit' | 'locker' | 'govt_scheme';
export type Nomination = 'nominee' | 'survivorship' | 'none' | 'unknown';

export interface Source { docId: string; quote: string; checked: boolean }

export interface Asset {
  id: string;
  kind: AssetKind;
  label: string;
  number?: string;
  /** Whole rupees. 0 for a locker. */
  balance: number;
  nomination: Nomination;
  nomineeName?: string;
  source?: Source;
}

export interface Facts {
  deceasedName: string | null;
  dateOfDeath: string | null;
  claimantName: string | null;
  claimantRelation: string | null;
  bankName: string | null;
  branch: string | null;
  bankType: 'commercial' | 'cooperative' | 'unknown';
  will: YesNo;
  dispute: YesNo;
  courtOrder: YesNo;
  /** The day the bank had every required document. This starts the 15 days. */
  documentsReceivedOn: string | null;
  depositsPaidOn: string | null;
  amountPaid: number | null;
  lockerDateOfferedOn: string | null;
  complaintFiledOn: string | null;
  /** Only needed for dates our rate table does not cover. */
  bankRatePct: number | null;
  assets: Asset[];
  sources: Record<string, Source>;
}

export const emptyFacts = (): Facts => ({
  deceasedName: null, dateOfDeath: null, claimantName: null, claimantRelation: null, bankName: null, branch: null,
  bankType: 'unknown', will: 'unknown', dispute: 'unknown', courtOrder: 'unknown', documentsReceivedOn: null,
  depositsPaidOn: null, amountPaid: null, lockerDateOfferedOn: null, complaintFiledOn: null, bankRatePct: null, assets: [], sources: {},
});

export const DOCUMENTS = {
  claim_form: 'Claim form',
  death_certificate: 'Death certificate',
  claimant_id: 'Your ID and address proof',
  indemnity_bond: 'Bond of indemnity, signed by you',
  other_heirs_no_objection: 'No-objection letter from heirs who are not claiming',
  legal_heir_proof: 'Legal heir certificate, or a declaration by someone who knows the family',
  succession_certificate: 'Succession certificate from a court',
  probate: 'Probate of the will, or letter of administration',
  third_party_surety: 'Guarantors (bond of surety from other people)',
  court_order: 'The court’s decision',
} as const;
export type DocumentKind = keyof typeof DOCUMENTS;

export const DEMANDS = {
  succession_certificate: 'a succession certificate',
  probate: 'probate or a letter of administration',
  indemnity_bond: 'a bond of indemnity',
  third_party_surety: 'guarantors',
  claim_form: 'a claim form',
  death_certificate: 'the death certificate',
  claimant_id: 'your ID and address proof',
  legal_heir_proof: 'a legal heir certificate or declaration',
  other_heirs_no_objection: 'a no-objection letter from other heirs',
  home_branch_only: 'a visit to the home branch only',
  more_time: 'more than 15 days',
  other: 'something else',
} as const;
export type DemandKind = keyof typeof DEMANDS;

export type RouteName = 'nominee' | 'simplified' | 'above_threshold' | 'will' | 'dispute' | 'court_order' | 'not_covered' | 'need_facts';
export interface AssetRoute { assetId: string; route: RouteName; paras: string[]; documents: DocumentKind[]; missing: string[]; note: string }

export type Verdict = 'cannot_ask' | 'can_ask' | 'one_option' | 'unclear';
export interface DemandVerdict { assetId: string; verdict: Verdict; para: string | null; why: string }

export interface Clock {
  status: 'not_started' | 'running' | 'late' | 'paid_short' | 'settled';
  day: number | null;
  deadline: string | null;
  daysLate: number;
  depositDaysLate: number;
  lockerDaysLate: number;
  principal: number;
  ratePct: number | null;
  /** null when we do not know the Bank Rate for that date. */
  interest: number | null;
  lockerOwed: number;
  total: number;
  stillOwed: number;
  ombudsman: { opensOn: string; closesOn: string } | null;
}

export interface Doc { id: string; title: string; kind: 'text' | 'image'; text?: string; dataUrl?: string; from: 'family' | 'bank' }

export type LetterKind = 'claim' | 'reply' | 'complaint' | 'shortfall' | 'ombudsman';
export interface Letter { id: string; kind: LetterKind; date: string; subject: string; paragraphs: string[]; paras: string[]; status: 'waiting' | 'sent' | 'dropped' }

export interface Finding { id: string; demand: DemandKind; demandText: string; docId: string; verdicts: DemandVerdict[] }
export interface Step { id: string; tool: string; title: string; why: string; result: string; status: 'ok' | 'rejected' }
export interface Question { id: string; text: string; why: string }
export interface FamilyMessage { headline: string; body: string; nextStep: string; language: string }

export interface CaseState { facts: Facts; findings: Finding[]; letters: Letter[] }
export const emptyCase = (): CaseState => ({ facts: emptyFacts(), findings: [], letters: [] });

export type AgentEvent =
  | { type: 'thinking' }
  /** The AI service asked us to wait. */
  | { type: 'busy' }
  | { type: 'step'; step: Step; state: CaseState }
  | { type: 'question'; question: Question }
  | { type: 'message'; message: FamilyMessage }
  | { type: 'done'; state: CaseState }
  | { type: 'error'; message: string };

export interface RunRequest { state: CaseState; docs: Doc[]; newDocIds: string[]; today: string; request: string; language: string }
