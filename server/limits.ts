import type { RunRequest } from '../shared/types.ts';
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

const MAX_DOCS = 20, MAX_IMAGES = 6, MAX_TEXT = 20_000;
export const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Telugu', 'Bengali'];

/** Returns a reason to refuse the request, or null. */
export function checkRequest(r: RunRequest | null): string | null {
  if (!r || typeof r !== 'object' || !Array.isArray(r.docs) || !Array.isArray(r.newDocIds)) return 'The request is incomplete.';
  const f = r.state?.facts;
  if (!f || !Array.isArray(f.assets) || !Array.isArray(r.state.findings) || !Array.isArray(r.state.letters)) return 'The request is incomplete.';
  if (typeof r.today !== 'string' || !isIsoDate(r.today)) return 'Today’s date is not valid.';
  if (typeof r.request !== 'string' || r.request.length > 2_000) return 'Keep your question under 2,000 characters.';
  if (!LANGUAGES.includes(r.language)) return 'Choose one of the listed languages.';
  if (r.docs.length > MAX_DOCS) return `Add up to ${MAX_DOCS} documents.`;
  if (r.docs.filter(d => d.kind === 'image').length > MAX_IMAGES) return `Add up to ${MAX_IMAGES} photos.`;
  for (const d of r.docs) {
    if (typeof d.id !== 'string' || typeof d.title !== 'string' || d.title.length > 200) return 'A document has no name.';
    if (d.kind === 'text' ? typeof d.text !== 'string' || d.text.length > MAX_TEXT : !/^data:image\/(png|jpeg|webp);base64,/.test(d.dataUrl ?? '')) return `${d.title} is too long or not a photo we can read.`;
  }
  return null;
}
