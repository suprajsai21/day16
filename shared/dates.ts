const DAY = 86_400_000;
const utc = (iso: string) => Date.parse(iso + 'T00:00:00Z');
export const isIsoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utc(s)) && new Date(utc(s)).toISOString().startsWith(s);
export const addDays = (iso: string, n: number) => new Date(utc(iso) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / DAY);
export const longDate = (iso: string) => new Date(utc(iso)).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const shortDate = (iso: string) => new Date(utc(iso)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
export const rupees = (n: number) => '₹' + Math.round(n).toLocaleString('en-IN');
