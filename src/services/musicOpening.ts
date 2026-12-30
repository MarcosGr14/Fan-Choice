import { intakeMembers, musicIntakes } from '../data/musicIntake';
import { soloIntake } from '../data/musicSoloIntake';
import type { Artist, Season } from '../types';
import type { IdolSubmission, MusicOpeningRound } from '../types/idols';

export function pendingMusicOpenings(artists: Artist[], season: Season | undefined, date: string,
  submissions: IdolSubmission[]): MusicOpeningRound[] {
  if (!season || date < season.startDate) return [];
  const favorites = submissions.filter(submission => submission.kind === 'favorites');
  // The normal season ballot already covers the full roster for a new account.
  if (!favorites.some(favorite => !favorite.openingBatch)) return [];
  const selected = new Set(favorites.flatMap(favorite => favorite.idolIds));
  const answered = new Set(favorites.map(favorite => favorite.openingBatch));
  const newArtists = new Map(artists.filter(artist => artist.isEligible &&
    artist.status === 'approved' && artist.eligibilityEffectiveDate > season.startDate &&
    artist.eligibilityEffectiveDate <= date).map(artist => [artist.spotifyArtistId, artist]));
  const rounds: MusicOpeningRound[] = musicIntakes.flatMap(batch => {
    if (answered.has(batch.id)) return [];
    const groups = batch.groups.map(group => newArtists.get(group.spotifyId)).filter(artist => !!artist);
    if (groups.length !== batch.groups.length) return [];
    const spotifyIds = new Set(groups.map(group => group.spotifyArtistId));
    return [{ id: batch.id, groups: groups.map(group => ({ id: group.id, name: group.displayName, portrait: group.imageUrl })),
      idolIds: intakeMembers.filter(member => spotifyIds.has(member.spotifyId) && !selected.has(member.idol.id)).map(member => member.idol.id) }];
  });
  for (const batch of ['solo-intake-2026-12', 'solo-intake-2027', 'red-velvet-solo']) {
    const entries = soloIntake.filter(entry => (entry.batch ?? 'solo-intake-2026-12') === batch);
    const solos = entries.map(entry => newArtists.get(entry.spotifyId)).filter(artist => !!artist);
    if (answered.has(batch) || !solos.length) continue;
    const soloSpotifyIds = new Set(solos.map(artist => artist.spotifyArtistId));
    rounds.push({ id: batch, groups: solos.map(artist => ({ id: artist.id, name: artist.displayName, portrait: artist.imageUrl })),
      idolIds: entries.filter(entry => soloSpotifyIds.has(entry.spotifyId) && (entry.idolId.startsWith('solista-') || entry.idolId.startsWith('bts-')) && !selected.has(entry.idolId))
        .map(entry => entry.idolId) });
  }
  return rounds;
}
