import type { Category } from './index';

type ArtistCategory = { category: string; artistType?: string; groupType?: string };

export function isMixedArtist(artist: ArtistCategory): boolean {
  return artist.artistType === 'group' && artist.groupType === 'mixed_group';
}

export function matchesArtistCategory(artist: ArtistCategory, category: Category): boolean {
  return artist.category === category || isMixedArtist(artist);
}
