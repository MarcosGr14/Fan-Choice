import { soloIntake } from './musicSoloIntake';

// Cross-listings identify people, not similar display names.
export const actingIdolLinks: Record<string, string> = {
  'kr-m-010': 'got7-jinyoung',
  'kr-m-024': 'exo-d-o',
  'kr-m-044': 'exo-chanyeol',
  'kr-m-054': 'exo-baekhyun',
  'kr-m-076': 'nct-127-jaehyun',
  'kr-m-091': 'seventeen-seungkwan',
  'kr-f-027': 'twice-jeongyeon',
  'kr-f-037': 'twice-dahyun',
  'kr-f-039': 'red-velvet-yeri',
  'kr-f-048': 'idle-miyeon',
  'cn-m-003': 'wayv-winwin',
  'cn-m-008': 'seventeen-jun',
  'jp-f-005': 'twice-sana',
  'jp-m-018': 'nct-127-yuta',
};

export const artistIdolLinks: Record<string, string> = {
  ...Object.fromEntries(soloIntake.map(entry => [entry.spotifyId, entry.idolId])),
  '0UntV1Bw2hk3fbRrm9eMP6': 'solista-b-i',
  '0qtqWLjAkheu9MaVCQ3FXa': 'twice-chaeyoung',
  '6jV25rzTKQ2zMgrqHha1V5': 'exo-chanyeol',
  '3olOSNzFWX5z21YMEFFVMw': 'solista-evan',
  '3kPEBSt7qgVoRZSbIXMr7W': 'solista-gray',
  '7bmYpVgQub656uNTu6qGNQ': 'solista-hwasa',
  '4XDi67ZENZcbfKnvMnTYsI': 'solista-jay-park',
  '7zYj9S9SdIunYCfSm7vzAR': 'solista-jeon-somi',
  '7F1iAHRYxR3MY7yAEuFqgL': 'twice-jihyo',
  '3pc0bOVB5whxmD50W79wwO': 'solista-keshi',
  '7cVZApDoQZpS447nHTsNqu': 'solista-lee-hi',
  '1VwDG9aBflQupaFNjUru9A': 'twice-nayeon',
  '5DIi2JWfQPTKffaVBlIYRn': 'solista-sik-k',
  '1arCVYXeStgCY2UazBNBLK': 'twice-tzuyu',
  '0FRUZvZNPzM3YJMABJxf2K': 'red-velvet-wendy',
  '6y9nlaoynxSvoTGY09Vdcy': 'solista-woodz',
  '4WndMgZGitK4uQdKcmVHua': 'nct-127-yuta',
  '6AkddQqEu75QRbsCo12zce': 'solista-yves',
};

export const misamoMembers = ['twice-mina', 'twice-sana', 'twice-momo'];
