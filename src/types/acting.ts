export const actingCountries = { KR: 'Corea del Sur', CN: 'China', TH: 'Tailandia', JP: 'Japón' } as const;
export type ActingCountry = keyof typeof actingCountries;
export type ActingCategory = 'male' | 'female';
export type ActingBallot = 'daily' | 'weekly' | 'ultimate' | 'monthly' | 'opening' | 'birthday' | 'holiday';
export type ActingHoliday = Pick<import('./specialEvents').SpecialEvent, 'title' | 'kind' | 'points' | 'maxPerCategory'>;
export type ActingActivity = 'country-discovery' | 'prediction';
export type ActingKind = Exclude<ActingBallot, 'holiday'> | 'watch' | 'dice' | 'match-pass' | 'duels' | 'bingo' | ActingActivity;
export const actingActivityPoints = { 'country-discovery': 25, prediction: 20 } as const;
export type ActingActivityStatus = {
  week: string;
  discovery: { country: ActingCountry; eligible: string[]; selected: string | null };
  prediction: { eligible: string[]; selected: string | null; previous: { id: string; week: string; won: boolean } | null };
};

export const actingCaps = {
  KR: { daily: [43, 24], weekly: [59, 33], monthly: [15, 10] },
  CN: { daily: [13, 11], weekly: [19, 15], monthly: [8, 6] },
  TH: { daily: [17, 6], weekly: [23, 8], monthly: [8, 2] },
  JP: { daily: [10, 7], weekly: [14, 10], monthly: [6, 3] },
} as const;

const actingPointRanges = {
  daily: { first: 45, last: 3 },
  ultimate: { first: 250, last: 100 },
  weekly: { first: 65, last: 9 },
  monthly: { first: 70, last: 30 },
} as const;

export function actingVotePoints(kind: ActingBallot, rank: number, orderedCap: number, holiday?: ActingHoliday | null) {
  if (kind === 'opening') return 5;
  if (kind === 'birthday') return 50;
  if (kind === 'holiday') return holiday?.points ?? 0;

  const { first, last } = actingPointRanges[kind];
  if (orderedCap <= 1) return first;

  // One point of separation per position is the minimum for integer scores.
  const highest = Math.max(first, last + orderedCap - 1);
  return highest - Math.round(rank * (highest - last) / (orderedCap - 1));
}

export function actingCap(country: ActingCountry, category: ActingCategory, kind: ActingBallot, holiday?: ActingHoliday | null) {
  if (kind === 'ultimate') return 10;
  if (kind === 'opening' || kind === 'birthday') return Infinity;
  if (kind === 'holiday') return holiday?.kind === 'gift' ? holiday.maxPerCategory ?? Infinity : 0;
  return actingCaps[country][kind][category === 'male' ? 0 : 1];
}

export function discoveryCap(cap: number) {
  return cap >= 7 ? 2 : cap >= 3 ? 1 : 0;
}

export type ActingPerson = {
  id: string; name: string; country: ActingCountry; category: ActingCategory;
  portrait: string | null; portraitSource: string | null;
  originCountry?: 'TW';
  // The same admission timestamp groups a catalog addition into one opening round.
  joinedAt?: string;
};
export function actingOriginLabel(person: Pick<ActingPerson, 'country' | 'originCountry'>) {
  return person.originCountry === 'TW' ? 'Taiwán · categoría China' : actingCountries[person.country];
}

export const actingWatchWindow = { start: '2026-10-01', end: '2027-10-31' } as const;
export const actingWatchPoints = { cast: 50, favorite: 25 } as const;
const actingUtcOffsets = { KR: 9, CN: 8, TH: 7, JP: 9 };

export function actingCountryDate(now: Date, country: ActingCountry) {
  return new Date(now.getTime() + actingUtcOffsets[country] * 3_600_000).toISOString().slice(0, 10);
}

export function actingWatchInWindow(date: string | null): date is string {
  return date !== null && date >= actingWatchWindow.start && date <= actingWatchWindow.end;
}

export type ActingWork = {
  id: string; title: string; year: number; country: ActingCountry;
  season: number | null; cast: string[]; source: string; weeklyRelease?: boolean | null; countedOn: string | null;
};
export type ActingSeason = { id: string; name: string; startedAt: string; closedAt: string | null };
export type ActingAward = { id: string; points: number };
export type ActingFrozenAward = ActingAward & { gala?: { closingClimb: import('./seasonGala').GalaClimb | null } };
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
  weekly?: import('./weeklyHighlights').WeeklyHighlights;
  available: boolean; season: ActingSeason | null; seasons: ActingSeason[]; people: ActingPerson[];
  closingClimb?: import('./seasonGala').GalaClimb | null;
  ranking: ActingAward[]; celebrations: { id: string; date: string }[]; works: ActingWork[];
};
export type ActingStatus = {
  date: string; week: string; month: string; seasonId: string | null; opening: boolean; birthday: boolean;
  holiday: ActingHoliday | null; extraHoliday?: ActingHoliday | null; holidayDice: ActingDice | null;
  openingRounds: { id: string; ids: string[] }[];
  submitted: string[]; ballots: Record<string, ActingAward[]>; watched: string[]; views: import('./watch').WatchRecord[]; dice: ActingDice | null;
  diceExcluded: string[]; discovery: string[];
  activities: ActingActivityStatus | null;
};
export type ActingAction = {
  kind: Exclude<ActingBallot, 'ultimate' | 'holiday'>; country: ActingCountry; category: ActingCategory; ids: string[]; discovery?: string[];
} | { kind: 'ultimate' | 'holiday'; category: ActingCategory; ids: string[] }
  | { kind: ActingActivity; id: string; week: string }
  | { kind: 'new-opening'; batch: string; ids: string[] }
  | { kind: 'roll'; festive?: boolean }
  | { kind: 'claim'; festive?: boolean; ids: string[] }
  | { kind: 'watch' | 'watch-update'; watchedOn: string; mode: import('./watch').WatchMode; followedWeekly?: boolean; workId: string; completed: true; favoriteId?: string };
