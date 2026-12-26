import { useReveal } from '../useStage.ts';
import { useT } from '../i18n.ts';
import { Arrow, Heading } from './Bits.tsx';

/** What Meera's bank asked for on 14 December, with what the agent answered in the recorded run. */
const DEMANDS: { text: string; para: string; ok?: boolean; why: string }[] = [
  { text: 'Succession certificate from a court', para: '286', why: 'Meera is the registered nominee, so no court paper is needed.' },
  { text: 'Bond of indemnity on stamp paper', para: '286', why: 'A nominee doesn’t have to give one, whatever the amount.' },
  { text: 'Two guarantors', para: '286', why: 'A nominee doesn’t need anyone to stand guarantee.' },
  { text: 'Copy of ID and address proof', para: '286', ok: true, why: 'The bank is right. Every claim needs this.' },
  { text: '25 working days to process it', para: '319', why: 'The limit is 15 calendar days from the day it has every document.' },
];

function Demand({ d, i }: { d: (typeof DEMANDS)[number]; i: number }) {
  const ref = useReveal<HTMLLIElement>(.9), { t } = useT();
  return (
    <li ref={ref} className={d.ok ? 'fair' : 'refuse'}>
      <span className="label">(0{i + 1})</span>
      <h3><span>{t(d.text)}</span></h3>
      <div><p className="verdict">{t(d.ok ? 'Give it' : 'Refuse')}<span className="label">RBI {d.para}</span></p><p>{t(d.why)}</p></div>
    </li>
  );
}

export function LetterCheck({ onOpen }: { onOpen: () => void }) {
  const { t } = useT();
  return (
    <section className="demands pad" id="letter" aria-labelledby="letter-title">
      <div className="row-label"><span>({t('The bank’s letter')})</span><span className="spare">14 / 12 / 2026</span><button onClick={onOpen}>{t('Open Meera’s case')}<Arrow /></button></div>
      <div className="split-head">
        <Heading id="letter-title" text={t('Five demands.\nOne is fair.')} />
        <p>{t('Meera’s bank sent her this list. The agent checked each line against RBI’s rules and gave her the paragraph to quote back.')}</p>
      </div>
      <ol className="ruled">{DEMANDS.map((d, i) => <Demand key={d.text} d={d} i={i} />)}</ol>
    </section>
  );
}
