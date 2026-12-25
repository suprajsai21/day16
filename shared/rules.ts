/**
 * Our own summaries of the rules the engine applies. Paragraph numbers are from the
 * RBI (Commercial Banks – Responsible Business Conduct) Directions, 2025, as updated on 1 October 2026,
 * Chapter section "Settlement of Claims in respect of Deceased Customers of Banks". Checked on 25 December 2026.
 */
export const SOURCE = {
  title: 'RBI (Commercial Banks – Responsible Business Conduct) Directions, 2025',
  version: 'Updated as on 1 October 2026',
  url: 'https://rbi.org.in/Scripts/NotificationUser.aspx?Id=13140&Mode=0',
};
export const OMBUDSMAN = {
  title: 'Reserve Bank – Integrated Ombudsman Scheme, 2026',
  url: 'https://www.rbi.org.in/commonman/Upload/English/FAQs/PDFs/RBIOS01072026.pdf',
  portal: 'https://cms.rbi.org.in',
  phone: '14448',
};
const ANNEX = (n: number) => `https://rbidocs.rbi.org.in/rdocs/content/pdfs/170MD01102026_AN${n}.pdf`;
export const FORMS = {
  nominee: { name: 'Annex V', url: ANNEX(5) },
  noNominee: { name: 'Annex VI', url: ANNEX(6) },
  indemnity: { name: 'Annex VII', url: ANNEX(7) },
  noObjection: { name: 'Annex VIII', url: ANNEX(8) },
  heirDeclaration: { name: 'Annex IX', url: ANNEX(9) },
};

export const RULES: Record<string, string> = {
  '282': 'These rules do not cover government savings schemes such as PPF and SCSS. Those follow their own scheme rules.',
  '283': 'The threshold is ₹15 lakh, or a higher limit if the bank sets one.',
  '284': 'Paying the nominee or survivor settles the bank’s duty, once identity and death are proved and no court order blocks it. The nominee receives the money as a trustee for the legal heirs.',
  '286': 'When there is a nominee or survivor, the bank must not insist on a succession certificate, probate or similar papers, or ask for a bond or guarantors, whatever the amount. It needs three things: claim form, death certificate, and ID.',
  '287': 'With no nominee, no will, no dispute and no court order, the bank must use a simplified procedure.',
  '288': 'Up to the threshold, the bank settles on a claim form, death certificate, ID, a bond of indemnity, no-objection letters from other heirs, and a legal heir certificate or a declaration.',
  '289': 'Up to the threshold, the bank must not take a bond of surety from anyone else.',
  '290': 'Above the threshold, the bank settles on either a succession certificate, or a legal heir certificate or sworn affidavit with the other papers. It may ask for guarantors.',
  '291': 'When there is a will and no dispute, the bank settles on probate or a letter of administration.',
  '292': 'The bank may choose to act on an undisputed will without probate, with a bond and no-objection letters.',
  '293': 'When there is a dispute, the bank settles on a court document. While a court order blocks payment, the claim waits.',
  '294': 'In will and dispute cases, the bank must not insist on guarantors.',
  '303': 'For a locker with a nominee, the bank needs a claim form, death certificate and ID.',
  '304': 'Before opening a locker, the bank must check that no court order blocks it.',
  '306': 'For a locker with a nominee, the bank must not require a succession certificate, probate or a bond, unless something is wrong with the nomination.',
  '309': 'For a locker without a nominee and without a dispute, the bank must settle without court papers.',
  '308': 'For a locker without a nominee, will or dispute, the bank must use a simplified procedure.',
  '310': 'When a locker holder left a will, the bank settles on probate or a letter of administration.',
  '311': 'The bank may choose to act on an undisputed will for a locker without probate.',
  '312': 'When heirs dispute a locker, the bank settles on a court document.',
  '313': 'For a locker without a nominee, a bond of indemnity is signed before the contents are removed.',
  '317': 'You can hand in the claim at any branch. The bank must acknowledge it, and confirm once it has every document.',
  '319': 'The bank must settle a deposit claim within 15 calendar days of receiving all the required documents.',
  '320': 'For a locker, the bank must process the claim and write to fix an inventory date within the same 15 days.',
  '321': 'If the bank causes the delay on a deposit, it must pay interest of at least the Bank Rate plus 4% a year for the late days, and explain the delay.',
  '322': 'For a late locker claim, the bank must pay ₹5,000 for each day of delay.',
};

export const THRESHOLD = 1_500_000;
export const LOCKER_PER_DAY = 5_000;
export const DAYS_ALLOWED = 15;

/** Bank Rate by start date. Add a row when RBI changes it. We refuse to guess for earlier dates. */
export const BANK_RATES = [{ from: '2026-12-04', pct: 6.25, source: 'https://www.rbi.org.in/' }];
