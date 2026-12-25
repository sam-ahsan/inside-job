import type { ReactNode } from 'react';
import { SUITS } from '@inside-job/engine';
import { SuitTag } from './cards';
import { Sheet } from './ui';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-4">
      <h3 className="text-lg text-lamp">{title}</h3>
      <div className="mt-1 space-y-2">{children}</div>
    </section>
  );
}

export function HelpSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="How to play" onClose={onClose}>
      <p>Agents work together to complete missions. One of you is secretly the Insider, who wants to win tricks and collect intel instead.</p>
      <Section title="Each trick">
        <ol className="list-decimal space-y-1 pl-6">
          <li>The leader draws two missions, picks one for everyone to see, and secretly discards the other.</li>
          <li>The leader plays any card. Its suit is the led suit.</li>
          <li>Everyone else plays one card in turn. Agents must follow the led suit if they can. The Insider never has to.</li>
          <li>The highest trump wins. If there is no trump, the highest card of the led suit wins.</li>
          <li>The winner takes 1 intel and leads next, whether or not the mission succeeded.</li>
        </ol>
        <p className="flex flex-wrap gap-1.5 pt-1">
          {SUITS.map((s) => (
            <SuitTag key={s} suit={s} />
          ))}
        </p>
      </Section>
      <Section title="Wagers">
        <p>Unless you lead, you may put 1 intel on the card you play. It then counts as trump, with the same number. You must still follow the printed suit. The trick's winner takes the intel.</p>
        <p>If two trumps have the same number, the later one wins.</p>
      </Section>
      <Section title="Winning">
        <p>Anyone who reaches the intel limit shows their role. If it's the Insider, they win at once. An Agent plays on, but can't wager or be voted for.</p>
        <p>The Agents win by completing enough missions. If nobody has won when the tricks run out, you talk it over and vote. The Agents win only if the Insider gets the most votes, with no tie.</p>
      </Section>
      <Section title="Table talk">
        <p>Talk as much as you like, and accuse anyone at any time. But:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>Don't say what is or isn't in your hand.</li>
          <li>Don't describe the mission you discarded.</li>
          <li>Played cards are gone. You can discuss them from memory only.</li>
        </ul>
      </Section>
    </Sheet>
  );
}
