export const actingCountries = { KR: 'Corea del Sur', CN: 'China', TH: 'Tailandia', JP: 'Japón' } as const;
export type ActingCountry = keyof typeof actingCountries;
export type ActingCategory = 'male' | 'female';
export type ActingBallot = 'daily' | 'weekly' | 'monthly' | 'opening' | 'birthday';
export type ActingKind = ActingBallot | 'watch' | 'dice';

export const actingCaps = {
  KR: { daily: [35, 20], weekly: [48, 28], monthly: [12, 8] },
  CN: { daily: [7, 2], weekly: [10, 2], monthly: [4, 1] },
  TH: { daily: [10, 5], weekly: [14, 7], monthly: [5, 2] },
  JP: { daily: [7, 4], weekly: [10, 6], monthly: [4, 2] },
} as const;

export const actingBands = {
  daily: [12, 10, 8],
  weekly: [28, 24, 20],
  monthly: [65, 55, 45],
} as const;

export function actingCap(country: ActingCountry, category: ActingCategory, kind: ActingBallot) {
  if (kind === 'opening') return Infinity;
  return actingCaps[country][kind === 'birthday' ? 'monthly' : kind][category === 'male' ? 0 : 1];
}

export function discoveryCap(cap: number) {
  return cap >= 7 ? 2 : cap >= 3 ? 1 : 0;
}

export type ActingPerson = {
  id: string; name: string; country: ActingCountry; category: ActingCategory;
  portrait: string | null; portraitSource: string | null;
};
export type ActingWork = {
  id: string; title: string; year: number; country: ActingCountry;
  season: number | null; cast: string[]; source: string;
};
export type ActingSeason = { id: string; name: string; startedAt: string; closedAt: string | null };
export type ActingAward = { id: string; points: number };
export type ActingDiceScope = { country: ActingCountry; category: ActingCategory; quota: number };
export type ActingDice = { face: number; awards: ActingAward[]; pending: boolean } &
  (ActingDiceScope | { scopes: ActingDiceScope[] });

export function actingDiceScopes(dice: ActingDice): ActingDiceScope[] {
  return 'scopes' in dice ? dice.scopes : [dice];
}

export function actingDicePool(people: ActingPerson[], scope: ActingDiceScope, excluded: string[], allowReuse: boolean) {
  const pool = people.filter(person => person.country === scope.country && person.category === scope.category);
  const fresh = pool.filter(person => !excluded.includes(person.id));
  return allowReuse && fresh.length < scope.quota ? pool : fresh;
}
export type ActingOverview = {
  available: boolean; season: ActingSeason | null; seasons: ActingSeason[]; people: ActingPerson[];
  ranking: ActingAward[]; celebrations: { id: string; date: string }[]; works: ActingWork[];
};
export type ActingStatus = {
  date: string; week: string; month: string; seasonId: string | null; opening: boolean; birthday: boolean;
  submitted: string[]; ballots: Record<string, ActingAward[]>; watched: string[]; watchRemaining: number; dice: ActingDice | null;
  diceExcluded: string[]; discovery: string[];
};
export type ActingAction = {
  kind: ActingBallot; country: ActingCountry; category: ActingCategory; ids: string[]; discovery?: string[];
} | { kind: 'roll' }
  | { kind: 'claim'; ids: string[] }
  | { kind: 'watch'; workId: string; ids: string[] };
