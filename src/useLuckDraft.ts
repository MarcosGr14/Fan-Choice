import { useBallotDraft } from './useBallotDraft';
import type { LuckGroup, LuckSelections } from './types/dailyLuck';

export function useLuckDraft(key: string | null, fixedSlots = false) {
  const maleArtists = useBallotDraft(key && key + ':maleArtists', fixedSlots ? 1 : 0);
  const femaleArtists = useBallotDraft(key && key + ':femaleArtists', fixedSlots ? 1 : 0);
  const maleIdols = useBallotDraft(key && key + ':maleIdols', fixedSlots ? 2 : 0);
  const femaleIdols = useBallotDraft(key && key + ':femaleIdols', fixedSlots ? 2 : 0);
  const groups = { maleArtists, femaleArtists, maleIdols, femaleIdols };
  const selections: LuckSelections = { maleArtists: maleArtists.picks, femaleArtists: femaleArtists.picks,
    maleIdols: maleIdols.picks, femaleIdols: femaleIdols.picks };
  return {
    selections,
    present: Object.values(selections).some(ids => ids.some(Boolean)),
    stored: Object.values(groups).every(draft => !draft.picks.some(Boolean) || draft.stored),
    set: (group: LuckGroup, update: (old: string[]) => string[]) => groups[group].set(update),
    clear: () => { Object.values(groups).forEach(draft => draft.set([])); },
  };
}
