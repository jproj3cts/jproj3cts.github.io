import { ELEC, SLOW_HZ, slowHz } from '../engines/elec.js';
import { benchView, CLOCK } from '../state/clock.js';
import { driveFrom, drivesHeld } from './drives.js';
import { playing } from './sweeps.js';

/* Of which moment a reading is, one word for its heading, where drives move the bench's light: 'mean', over their cycle
   (in the Steady state, and where every drive is too quick to be seen); 'now', as the bench stands while it is seen moving;
   'paused', the same with its drives held and no sweep playing. '' where nothing drives the light: there is one reading. */
const still = () => (drivesHeld() && !playing.size ? 'paused' : 'now');
export function readingWhen() {
  const v = benchView(), A = ELEC.driveAll();
  if (v !== 'steady' && CLOCK.run) return still();       // (a servo's lock played: the light goes by its run)
  if (!A.length) return '';
  return v === 'steady' || !A.some(g => g.f * CLOCK.rate <= SLOW_HZ * (1 + 1e-9)) ? 'mean' : still();
}
/* does a part stand at the mean of what drives it (Steady state, or drives too quick to be seen moving)? */
export const drivesAtMean = el => { const D = ELEC.drivesOf(el); return D.length > 0 && (benchView() === 'steady' || !D.some(d => d.S.tones.some(t => t.f > 0 && t.f <= slowHz()))); };
/* a detector's (sr, its shownReading): a mean where all that moves its light is quicker than can be seen; one that moves with a
   slow drive too is of this moment, what is quick averaged over (whenTip names it) */
export const readingWhenOf = sr => { const w = readingWhen(); return w === 'paused' ? w : sr.steady || sr.avg && !sr.moves ? 'mean' : w; };
/* the word as it goes on the end of a figure, and what it means, for a tooltip */
export const whenSaid = w => (w ? ', ' + w : '');
const WHEN_TIP = { now: 'now: at this moment of the drives on the bench', paused: 'paused: at the moment the drives were paused' };
/* the drives too quick to be seen as the bench is shown: "Generator, 20 MHz" */
const quickOnes = () => { if (benchView() === 'steady') return ''; const S = new Set(ELEC.driveGroups().map(g => g.id)); return ELEC.driveAll().filter(g => !S.has(g.id)).map(driveFrom).join(' and '); };
export const whenTip = line => {
  const m = /, (mean|now|paused)(?= \u00b7|,|$|\. )/.exec(line), w = m && m[1], quick = m ? quickOnes() : '';
  return !m ? '' : w === 'mean' ? 'mean: over the cycle of ' + (quick || 'the drives on the bench') : WHEN_TIP[w] + (quick ? ', averaged over ' + quick + ', too quick to be seen' : '');
};
/* a scope's traces: rolling they end now, or where they were paused; else they are the waveform the drives settle to, which is no
   mean of it. late: a servo's loop they come by is not solved yet, driven or not (what is drawn is dimmed, and may be a flat 0) */
export const tracesWhen = (roll, late = false) => { if (late) return 'being worked out'; const w = readingWhen(); return !w ? '' : roll && w !== 'mean' ? w : 'settled'; };
