import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saysReceived } from '../shared/guard.ts';

const starts = [
  'The bank confirmed in writing that it had all my documents on 5 December 2026.',
  'The bank has all the documents since 5 December 2026',
  'We have your complete documents as of 5 December 2026.',
  'The bank got all my papers on 5 December 2026',
  'The bank received everything on 5 December 2026 and has not paid.',
  'I submitted all documents on 5 December 2026 but they haven’t replied',
  'All documents received on 5 December 2026.',
  'The bank got all his papers on 5 December',
  'They have had all of her original documents since 5 December',
  'I submitted everything 20 days ago',
  'I gave them the claim form and the other two papers on 5 December',
];
const doesNot = [
  'The bank hasn’t received my documents as of 5 December 2026',
  'We have not received all documents as of 5 December 2026',
  'Once we have all documents, the claim will be settled by 5 December 2026',
  'If all documents are received by 5 December 2026 we will pay',
  'The bank has all my documents except the ID, 5 December 2026',
  'The bank had asked for all my documents on 5 December 2026',
  'You must have all documents ready by 5 December 2026',
  'Please submit all documents by 5 December 2026',
];
for (const q of starts) test(`starts the 15 days: ${q}`, () => assert.equal(saysReceived(q), true));
for (const q of doesNot) test(`does not start the 15 days: ${q}`, () => assert.equal(saysReceived(q), false));
