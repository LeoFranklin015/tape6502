import { T } from '@/lib/client/i18n';

const STEPS = [
  ['tsT1', 'Enter for free', 'tsB1', 'The chain picks your random seed when you enter. No one can practise it in advance.'],
  ['tsT2', 'Play on the chip', 'tsB2', 'Every input is recorded by CPU cycle.'],
  ['tsT3', 'Submit with a bond', 'tsB3', 'Anyone can challenge the score during the window.'],
  ['tsT4', 'One cycle settles it', 'tsB4', 'A dispute narrows to one cycle, which the TapeOut circuit runs on X Layer.'],
] as const;

export function HowItWorksSteps() {
  return (
    <ol className="steps-h" aria-label="How it works">
      {STEPS.map(([tk, title, bk, body], i) => (
        <li key={tk}><span className="n" aria-hidden="true">{i + 1}</span><div><b><T k={tk}>{title}</T></b><p><T k={bk}>{body}</T></p></div></li>
      ))}
    </ol>
  );
}
