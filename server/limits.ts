import { DEMANDS, emptyFacts, type RunRequest } from '../shared/types.ts';
import { isIsoDate } from '../shared/dates.ts';

/** Keeps a public link from draining the owner's API key. */
export function makeLimiter(perHour: number, perDay: number, now = () => Date.now()) {
  const hits = new Map<string, number[]>();
  let day = '', used = 0;
  return (ip: string): string | null => {
    const t = now(), today = new Date(t).toISOString().slice(0, 10);
    if (today !== day) { day = today; used = 0; hits.clear(); }
    const recent = (hits.get(ip) ?? []).filter(h => t - h < 3_600_000);
    if (recent.length >= perHour) return 'You have reached the hourly limit for live runs. Watch the recorded run, or come back in an hour.';
    if (used >= perDay) return 'Today’s live runs are used up. Watch the recorded run, or come back tomorrow.';
    hits.set(ip, [...recent, t]); used++;
    return null;
  };
}

/** The visitor's address. A forwarded header can be faked, so one is read only if the host is known to set it (CLIENT_IP_HEADER). */
export const clientIp = (header: (name: string) => string | undefined, socket: string | undefined, trusted: string | undefined) => (trusted && header(trusted)) || socket || 'unknown';

const MAX_DOCS = 20, MAX_IMAGES = 6, MAX_TEXT = 20_000, MAX_ALL_TEXT = 60_000, MAX_STATE = 100_000;
export const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Telugu', 'Bengali'];

type Check = (v: unknown) => boolean;
const str = (max: number): Check => v => typeof v === 'string' && v.length <= max;
const num: Check = v => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const oneOf = (...options: string[]): Check => v => typeof v === 'string' && options.includes(v);
const maybe = (check: Check): Check => v => v === undefined || v === null || check(v);
const date: Check = v => typeof v === 'string' && isIsoDate(v);
const list = (check: Check, max: number): Check => v => Array.isArray(v) && v.length <= max && v.every(check);
/** Every listed key must pass its check, and no other key is allowed. */
const shape = (keys: Record<string, Check>): Check => v => !!v && typeof v === 'object' && !Array.isArray(v)
  && Object.keys(v).every(k => Object.hasOwn(keys, k)) && Object.entries(keys).every(([k, check]) => check((v as Record<string, unknown>)[k]));

const yesNo = oneOf('yes', 'no', 'unknown');
const source = shape({ docId: str(100), quote: str(2_000), checked: v => typeof v === 'boolean' });
const FACT_KEYS = Object.keys(emptyFacts());
const isState = shape({
  facts: shape({
    ...Object.fromEntries(['deceasedName', 'claimantName', 'claimantRelation', 'bankName', 'branch'].map(k => [k, maybe(str(300))])),
    ...Object.fromEntries(['dateOfDeath', 'documentsReceivedOn', 'depositsPaidOn', 'lockerDateOfferedOn', 'complaintFiledOn'].map(k => [k, maybe(date)])),
    bankType: oneOf('commercial', 'cooperative', 'unknown'), will: yesNo, dispute: yesNo, courtOrder: yesNo, amountPaid: maybe(num), bankRatePct: maybe(num),
    assets: list(shape({
      id: str(100), kind: oneOf('deposit', 'locker', 'govt_scheme'), label: str(300), number: maybe(str(100)), balance: num,
      nomination: oneOf('nominee', 'survivorship', 'none', 'unknown'), nomineeName: maybe(str(300)), source: maybe(source),
    }), 20),
    sources: v => !!v && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([k, s]) => FACT_KEYS.includes(k) && source(s)),
  }),
  findings: list(shape({
    id: str(100), demand: oneOf(...Object.keys(DEMANDS)), demandText: str(2_000), docId: str(100),
    verdicts: list(shape({ assetId: str(100), verdict: oneOf('cannot_ask', 'can_ask', 'one_option', 'unclear'), para: maybe(str(20)), why: str(1_000) }), 20),
  }), 100),
  letters: list(shape({
    id: str(100), kind: oneOf('claim', 'reply', 'complaint', 'shortfall', 'ombudsman'), date, subject: str(1_000),
    paragraphs: list(str(20_000), 60), paras: list(str(20), 40), status: oneOf('waiting', 'sent', 'dropped'),
  }), 40),
});
const isText = shape({ id: str(100), title: str(200), from: oneOf('family', 'bank'), kind: oneOf('text'), text: str(MAX_TEXT) });
const isImage = shape({ id: str(100), title: str(200), from: oneOf('family', 'bank'), kind: oneOf('image'), dataUrl: v => typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(v) });

/** Returns a reason to refuse the request, or null. */
export function checkRequest(r: RunRequest | null): string | null {
  if (!r || typeof r !== 'object' || !Array.isArray(r.docs)) return 'The request is incomplete.';
  if (!isState(r.state) || JSON.stringify(r.state).length > MAX_STATE) return 'The saved case is too large or damaged. Close it and start again.';
  if (typeof r.today !== 'string' || !isIsoDate(r.today)) return 'Today’s date is not valid.';
  if (typeof r.request !== 'string' || r.request.length > 2_000) return 'Keep your question under 2,000 characters.';
  if (!LANGUAGES.includes(r.language)) return 'Choose one of the listed languages.';
  if (r.docs.length > MAX_DOCS) return `Add up to ${MAX_DOCS} documents.`;
  if (!r.docs.every(d => isText(d) || isImage(d))) return 'One paper is too long, has no name, or is not a photo we can read.';
  if (r.docs.filter(d => d.kind === 'image').length > MAX_IMAGES) return `Add up to ${MAX_IMAGES} photos.`;
  if (r.docs.reduce((n, d) => n + (d.text?.length ?? 0), 0) > MAX_ALL_TEXT) return 'These papers have too much text together. Remove one and try again.';
  if (!list(str(100), MAX_DOCS)(r.newDocIds)) return 'The request is incomplete.';
  return null;
}
