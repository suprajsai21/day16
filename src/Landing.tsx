import { SAMPLES, type Sample } from '../shared/samples.ts';
import type { Doc } from '../shared/types.ts';
import { Bar, Pointer, Quick } from './landing/Bar.tsx';
import { Cases } from './landing/Cases.tsx';
import { Clock } from './landing/Clock.tsx';
import { Hero } from './landing/Hero.tsx';
import { LetterCheck } from './landing/Letter.tsx';
import { Method } from './landing/Method.tsx';
import { Foot, Limits, Questions, Start, Statement } from './landing/Rest.tsx';

export function Landing({ live, onSample, onOwn, onLanguage }: {
  live: boolean | null;
  onSample: (s: Sample, mode: 'live' | 'recorded') => void;
  onOwn: (i: { date: string; title: string; story: string; docs: Doc[] }) => void;
  onLanguage: (l: string) => void;
}) {
  const tryOne = () => onSample(SAMPLES[0]!, live === false ? 'recorded' : 'live');
  return (
    <>
      <Bar onLanguage={onLanguage} />
      <main id="main">
        <Hero onTry={tryOne} onLanguage={onLanguage} />
        <Cases live={live} onSample={onSample} />
        <Statement />
        <LetterCheck onOpen={tryOne} />
        <Clock />
        <Method onTry={tryOne} />
        <Limits />
        <Questions />
        <Start live={live} onSubmit={onOwn} />
      </main>
      <Foot onLanguage={onLanguage} />
      <Quick onTry={tryOne} />
      <Pointer />
    </>
  );
}
