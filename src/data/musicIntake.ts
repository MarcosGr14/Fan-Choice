import type { Category } from '../types';
import type { Idol } from '../types/idols';

type IntakeGroup = {
  id: string; name: string; spotifyId: string; category: Category; debut: string; firstSingle: string;
  members: readonly (readonly [name: string, birthday: string])[];
};

// Official lineups and portraits: https://www.soompi.com/article/1878391wpp/
const a2oGroups: readonly IntakeGroup[] = [
  { id: 'a2o-lite', name: 'A2O LITE', spotifyId: '0Vkn28k7P4K95Ce3knN0hQ', category: 'female', debut: '2026-10-13', firstSingle: 'NEON',
    members: [
      ['Young', '2008-10-27'], ['Himeki', '2009-10-05'], ['Vora', '2010-02-10'],
      ['Xili', '2010-11-06'], ['Rada', '2011-04-11'], ['Merci', '2011-05-31'],
      ['Ayune', '2013-01-29'], ['Oa', '2013-02-08'], ['Aijing', '2013-04-24'],
    ] },
  { id: 'a2o-soul', name: 'A2O SOUL', spotifyId: '1sqWFSwBcJ6eunJRrCsmYb', category: 'male', debut: '2026-10-13', firstSingle: 'SUPERSTAR',
    members: [
      ['Moon', '2007-04-07'], ['Sora', '2007-07-30'], ['Seoha', '2008-01-01'],
      ['Teo', '2009-07-30'], ['Gaku', '2009-09-04'], ['June', '2009-11-09'],
      ['Hansung', '2010-02-25'], ['Lucien', '2010-12-10'], ['See-one', '2011-02-10'],
      ['Alure', '2011-07-08'], ['Tai', '2011-08-09'], ['Sono', '2011-11-05'],
      ['Zai', '2012-01-06'], ['Ayden', '2012-03-27'], ['Zet', '2012-06-21'],
    ] },
];

export const musicIntakes = [{ id: 'a2o-lite-soul', groups: a2oGroups }] as const;
export const intakeGroups = musicIntakes.flatMap(batch => batch.groups);
export const intakeMembers = intakeGroups.flatMap(group => group.members.map(([name, birthday]) => ({
  idol: { id: `${group.id}-${name.toLowerCase()}`, name, group: group.name, category: group.category } satisfies Idol,
  birthday, spotifyId: group.spotifyId,
})));
