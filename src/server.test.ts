// ==============================================================================
// K-POP / J-POP RANKINGS LEAGUE: REST API INTEGRATION TEST SUITE
// ==============================================================================

import { app } from './server';
import { leagueStore } from './repositories/leagueStore';
import http from 'http';
import { gzipSync } from 'node:zlib';
import { dailyLuckGroups, type DailyLuckStatus, type LuckSelections } from './types/dailyLuck';

export async function runApiIntegrationTests(): Promise<{ passed: number; failed: number; errors: string[] }> {
  let passed = 0;
  let failed = 0;
  const errors: string[] = [];

  function assert(condition: boolean, testName: string) {
    if (condition) {
      passed++;
    } else {
      failed++;
      errors.push(`Assertion failed: ${testName}`);
    }
  }

  // Spin up an ephemeral HTTP server on random available port
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const rootRes = await fetch(`${baseUrl}/`);
    assert(rootRes.status === 200, 'GET / must show API entry page');
    assert(rootRes.headers.get('content-type')?.includes('text/html') === true, 'Root must return HTML');
    const missingRes = await fetch(`${baseUrl}/api/v1/not-found`);
    assert(missingRes.status === 404, 'Unknown API endpoint must still return 404');

    // 1. Health check
    const healthRes = await fetch(`${baseUrl}/api/v1/health`);
    assert(healthRes.status === 200, 'GET /api/v1/health must return 200');
    const healthData = await healthRes.json();
    assert(healthData.status === 'ok', 'Health status must be ok');

    assert(rootRes.headers.get('content-security-policy')?.includes("script-src 'self'") === true &&
      !rootRes.headers.has('x-powered-by'), 'Browser script policy and minimal server headers');
    const malformed = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
    });
    assert(malformed.status === 400 && (await malformed.json()).errorCode === 'INVALID_BODY',
      'Invalid JSON returns a stable error code');
    const oversized = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ padding: 'x'.repeat(33_000) }),
    });
    assert(oversized.status === 413 && (await oversized.json()).errorCode === 'BODY_TOO_LARGE',
      'Requests above the supported body size are rejected early');
    const encoded = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
      body: new Uint8Array(gzipSync('{}')),
    });
    assert(encoded.status === 415 && (await encoded.json()).errorCode === 'UNSUPPORTED_ENCODING',
      'The API rejects compressed request bodies');

    // 2. Auth Login - Valid Admin (Alex)
    const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alex', password: 'LeaguePass2026!' }),
    });
    assert(loginRes.status === 200, 'POST /api/v1/auth/login with valid credentials must return 200');
    const loginData = await loginRes.json();
    assert(loginData.success === true, 'Login response success must be true');
    assert(typeof loginData.token === 'string' && loginData.token.length > 20, 'Login must issue JWT token');
    const adminToken = loginData.token;

    // 3. Auth Login - Valid Participant (Sam)
    const samLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'sam', password: 'LeaguePass2026!' }),
    });
    const samToken = (await samLoginRes.json()).token;

    // A private activity must release the shared request queue for the next one.
    const activityHeaders = { Authorization: `Bearer ${samToken}` };
    const activity = await fetch(`${baseUrl}/api/v1/music-engagement`, {
      headers: activityHeaders, signal: AbortSignal.timeout(5000),
    });
    assert(activity.status === 200, 'Music engagement returns without blocking the request queue');
    const activityData = await activity.json();
    const presenceBody = { seasonId: activityData.seasonId, period: activityData.day, kind: 'presence',
      artists: [], idols: activityData.idols.slice(0, 3).map((idol: { id: string }) => idol.id),
      idolOfDay: activityData.idols[3].id };
    const presenceSave = await fetch(`${baseUrl}/api/v1/music-engagement`, {
      method: 'POST', headers: { ...activityHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify(presenceBody),
    });
    assert(presenceSave.status === 200, 'Presence saves successfully');
    await presenceSave.json();
    const presenceReload = await fetch(`${baseUrl}/api/v1/music-engagement`, { headers: activityHeaders });
    const reloadedPresence = (await presenceReload.json()).presence;
    assert(JSON.stringify(reloadedPresence.idols) === JSON.stringify(presenceBody.idols) &&
      reloadedPresence.idolOfDay === presenceBody.idolOfDay &&
      JSON.stringify(reloadedPresence.awards.map((award: { points: number }) => award.points)) === '[50,50,50,150]',
      'Presence and special idol persist after reloading');
    const nextLuck = await fetch(`${baseUrl}/api/v1/daily-luck`, {
      headers: activityHeaders, signal: AbortSignal.timeout(5000),
    });
    assert(nextLuck.status === 200, 'Daily luck responds after music engagement');
    await nextLuck.json();

    // Slow background work must not delay read-only activity screens.
    let releaseBackground!: () => void;
    let markStarted!: () => void;
    const gate = new Promise<void>(resolve => { releaseBackground = resolve; });
    const started = new Promise<void>(resolve => { markStarted = resolve; });
    const background = leagueStore.withFreshState(async () => { markStarted(); await gate; });
    await started;
    try {
      const readStarted = performance.now();
      const reads = await Promise.all(['/daily-luck', '/music-engagement', '/votes/today',
        '/idols/me', '/periodic/me', '/special-events'].map(path =>
        fetch(`${baseUrl}/api/v1${path}`, { headers: activityHeaders, signal: AbortSignal.timeout(3000) })));
      assert(reads.every(response => response.status === 200), 'Activity reads do not wait for background work');
      await Promise.all(reads.map(response => response.json()));
      console.log(`Lecturas locales en paralelo durante una espera de fondo: ${Math.round(performance.now() - readStarted)} ms.`);
    } finally {
      releaseBackground();
      await background;
    }



    // 4. Auth Login - Invalid Credentials
    const badLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'alex', password: 'WrongPassword' }),
    });
    assert(badLoginRes.status === 401, 'POST /api/v1/auth/login with invalid password must return 401');

    // 5. Auth Me - With and without token
    const unauthMeRes = await fetch(`${baseUrl}/api/v1/auth/me`);
    assert(unauthMeRes.status === 401, 'GET /api/v1/auth/me without token must return 401');

    const authMeRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(authMeRes.status === 200, 'GET /api/v1/auth/me with Bearer token must return 200');
    const meData = await authMeRes.json();
    assert(meData.user.username === 'alex', 'Profile must match authenticated user');

    // 6. League Overview
    const overviewRes = await fetch(`${baseUrl}/api/v1/league/overview`);
    assert(overviewRes.status === 200, 'GET /api/v1/league/overview must return 200');
    const overview = await overviewRes.json();
    assert(overview.season !== null, 'Season overview must be present');
    assert(Array.isArray(overview.maleTop10), 'Male Top 10 must be an array');
    assert(Array.isArray(overview.femaleTop10), 'Female Top 10 must be an array');
    assert(overview.absoluteChampion !== null, 'Absolute Champion must be present');

    // 7. League Artists Catalog
    const catalogRes = await fetch(`${baseUrl}/api/v1/league/artists`);
    assert(catalogRes.status === 200, 'GET /api/v1/league/artists must return 200');
    const catalog = await catalogRes.json();
    assert(catalog.total >= 24, 'Artists catalog must contain at least 24 artists');

    // Periodic vote API: authentication, catalog, validation, persistence and one-vote rule.
    const periodicPublicRes=await fetch(`${baseUrl}/api/v1/periodic`);
    assert(periodicPublicRes.status===200,'Periodic catalog is public');
    const periodicCatalog=await periodicPublicRes.json();
    assert(periodicCatalog.periods.weekly_artists===periodicCatalog.periods.weekly_idols,'Weekly categories share one Monday period');
    const periodicNoAuth=await fetch(`${baseUrl}/api/v1/periodic/me`);
    assert(periodicNoAuth.status===401,'Periodic personal status requires authentication');
    const maleArtists=periodicCatalog.artists.filter((a:any)=>a.category==='male'&&a.artistType==='group').slice(0,10).map((a:any)=>a.id);
    const femaleArtists=periodicCatalog.artists.filter((a:any)=>a.category==='female'&&a.artistType==='group').slice(0,10).map((a:any)=>a.id);
    const maleIdols=periodicCatalog.idols.filter((a:any)=>a.category==='male').slice(0,35).map((a:any)=>a.id);
    const femaleIdols=periodicCatalog.idols.filter((a:any)=>a.category==='female').slice(0,35).map((a:any)=>a.id);
    const weeklyArtistBody={kind:'weekly_artists',seasonId:periodicCatalog.season.id,periodKey:periodicCatalog.periods.weekly_artists,selections:{male:maleArtists,female:femaleArtists}};
    const invalidPeriodic=await fetch(`${baseUrl}/api/v1/periodic/votes`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${adminToken}`},body:JSON.stringify({...weeklyArtistBody,selections:{male:maleArtists.slice(0,9),female:femaleArtists}})});
    assert(invalidPeriodic.status===400,'Periodic API rejects incomplete Top 10');
    const validPeriodic=await fetch(`${baseUrl}/api/v1/periodic/votes`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${adminToken}`},body:JSON.stringify(weeklyArtistBody)});
    assert(validPeriodic.status===201,'Periodic API records a valid weekly artist ballot');
    const refreshedStandings=await (await fetch(`${baseUrl}/api/v1/league/overview`)).json();
    const newlyScored=refreshedStandings.standings.maleStats.find((row:any)=>row.artist.id===maleArtists[0]);
    const baselineArtist=overview.standings.maleStats.find((row:any)=>row.artist.id===maleArtists[0]);
    assert(newlyScored.cumulativePoints===baselineArtist.cumulativePoints+100,'Weekly artist first-place points enter the season standings');
    const duplicatePeriodic=await fetch(`${baseUrl}/api/v1/periodic/votes`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${adminToken}`},body:JSON.stringify(weeklyArtistBody)});
    assert(duplicatePeriodic.status===409,'Periodic API prevents a second vote in the same period');
    const myPeriodic=await fetch(`${baseUrl}/api/v1/periodic/me`,{headers:{Authorization:`Bearer ${adminToken}`}});
    assert((await myPeriodic.json()).periods.weekly_artists.submission!==null,'Personal periodic status returns saved selections');
    const weeklyIdolBody={kind:'weekly_idols',seasonId:periodicCatalog.season.id,periodKey:periodicCatalog.periods.weekly_idols,selections:{male:maleIdols,female:femaleIdols}};
    const journey = async (token: string) => fetch(`${baseUrl}/api/v1/journey/music`, { headers: { Authorization: `Bearer ${token}` } });
    assert((await fetch(`${baseUrl}/api/v1/journey/music`)).status === 401, 'Journey requires authentication');
    const myDay = await journey(adminToken);
    assert(myDay.ok && !!myDay.headers.get('cache-control')?.includes('no-store'), 'Personal journey is private');
    if (myDay.ok) {
      const adminDay = await myDay.json();
      const otherDay = await (await journey(samToken)).json();
      const mega = (day: {tasks: {path:string; done:number}[]}) => day.tasks.find(task => task.path === '/musica/mega-voto/weekly_artists');
      assert(mega(adminDay)?.done === 1 && mega(otherDay)?.done === 0, 'Journey reflects saved votes per user');
      assert(!JSON.stringify(adminDay).includes('cards') && adminDay.tasks.some((task: {total:number;done:number}) => task.total === 50 && !task.done), 'Journey shows new games without cards');
    }
    const dashboard = await fetch(`${baseUrl}/api/v1/acting/dashboard`, {headers: {Authorization:`Bearer ${samToken}`}});
    assert(dashboard.ok && (await dashboard.json()).overview.people.length > 0, 'Acting dashboard contains the roster');
    const validWeeklyIdols=await fetch(`${baseUrl}/api/v1/periodic/votes`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${samToken}`},body:JSON.stringify(weeklyIdolBody)});
    assert(validWeeklyIdols.status===201,'Periodic API records a valid weekly idol ballot');
    const monthlyIdolBody={kind:'monthly_idols',seasonId:periodicCatalog.season.id,periodKey:periodicCatalog.periods.monthly_idols,selections:{male:maleIdols.slice(0,2),female:femaleIdols.slice(0,2)}};
    const validMonthlyIdols=await fetch(`${baseUrl}/api/v1/periodic/votes`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${samToken}`},body:JSON.stringify(monthlyIdolBody)});
    assert(validMonthlyIdols.status===201,'Periodic API records bias and bias-wrecker selections');
    const monthlyArtistBody={kind:'monthly_artists',seasonId:periodicCatalog.season.id,periodKey:periodicCatalog.periods.monthly_artists,selections:{male:maleArtists.slice(0,1),female:femaleArtists.slice(0,1)}};
    const validMonthlyArtists=await fetch(`${baseUrl}/api/v1/periodic/votes`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${adminToken}`},body:JSON.stringify(monthlyArtistBody)});
    assert(validMonthlyArtists.status===201,'Periodic API records monthly artist favorites');
    const afterMonthlyStandings=await (await fetch(`${baseUrl}/api/v1/league/overview`)).json();
    const totalSpecial=afterMonthlyStandings.standings.maleStats.find((row:any)=>row.artist.id===maleArtists[0]).cumulativePoints-baselineArtist.cumulativePoints;
    assert(totalSpecial===250,'Weekly and monthly artist points add to season totals');
    const leaderboard=await (await fetch(`${baseUrl}/api/v1/periodic`)).json();
    assert(leaderboard.results.weekly_artists.male.length>0,'Periodic results show the current vote leaderboard');
    assert(leaderboard.results.weekly_idols.male[0].points===75,'Weekly idol winner receives 75 points');
    const idolRankings=await (await fetch(`${baseUrl}/api/v1/idols`)).json();
    assert(idolRankings.rankings.female.some((row:any)=>row.periodicPoints===225),'Monthly bias combines 150 monthly points with the 75-point weekly idol win');

    assert(idolRankings.rankings.female.find((row:any)=>row.id===femaleIdols[34])?.periodicPoints===12,
      'The 35th weekly idol scores 12 season points');
    const idolHeaders = {'Content-Type':'application/json',Authorization:`Bearer ${samToken}`};
    const dailyIdolBody = {seasonId:periodicCatalog.season.id,competitionDate:idolRankings.competitionDate};
    const postIdols = (body: object) => fetch(`${baseUrl}/api/v1/idols/votes`, {
      method:'POST', headers:idolHeaders, body:JSON.stringify({...dailyIdolBody,...body}),
    });
    assert((await postIdols({kind:'favorites',category:'all',idolIds:[femaleIdols[0]]})).status===201,
      'Season favorites remain available');
    assert((await postIdols({kind:'daily',category:'female',idolIds:femaleIdols.slice(0,25)})).status===201,
      'Daily idol API accepts 25 selections');
    const dailyRanks = await (await fetch(`${baseUrl}/api/v1/idols`)).json();
    const dailyIdolPoints = [30,25,25,25,25,20,20,20,20,20,15,15,15,15,15,14,13,12,11,10,9,8,7,6,5];
    assert(femaleIdols.slice(0,25).every((id:string,index:number)=>dailyRanks.rankings.female.find((row:any)=>row.id===id)?.votePoints===dailyIdolPoints[index]),
      'All 25 daily idol positions match the new points');
    const savedIdols = await (await fetch(`${baseUrl}/api/v1/idols/me`,{headers:idolHeaders})).json();
    assert(savedIdols.dailyScoringVersions.female===2,'The saved idol ballot reports its scoring version');

    // 8. Votes Today Status
    const votesRes = await fetch(`${baseUrl}/api/v1/votes/today`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(votesRes.status === 200, 'GET /api/v1/votes/today must return 200');
    const votesData = await votesRes.json();
    assert(votesData.timezone === 'America/Panama', 'Votes today must reflect America/Panama timezone');

    // 9. Submit Valid Ballot
    const submitRes = await fetch(`${baseUrl}/api/v1/votes/ballot`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        category: 'female',
        items: [
          { rankPosition: 1, artistId: 'art-newjeans' },
          { rankPosition: 2, artistId: 'art-aespa' },
          { rankPosition: 3, artistId: 'art-twice' },
          { rankPosition: 4, artistId: 'art-ive' },
          { rankPosition: 5, artistId: 'art-yoasobi' },
        ],
      }),
    });
    assert(submitRes.status === 200, 'PUT /api/v1/votes/ballot with valid 5 items must return 200');
    const savedArtists = await submitRes.json();
    assert(savedArtists.ballot.items.map((item:any)=>item.pointsAwarded).join(',')==='50,45,40,35,30',
      'New artist ballots save the increased points');

    // 10. Submit Invalid Ballot (Duplicate Artist)
    const dupSubmitRes = await fetch(`${baseUrl}/api/v1/votes/ballot`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        category: 'female',
        items: [
          { rankPosition: 1, artistId: 'art-nj' },
          { rankPosition: 2, artistId: 'art-nj' }, // duplicate
          { rankPosition: 3, artistId: 'art-twice' },
          { rankPosition: 4, artistId: 'art-ive' },
          { rankPosition: 5, artistId: 'art-lsf' },
        ],
      }),
    });
    assert(dupSubmitRes.status === 400, 'PUT /api/v1/votes/ballot with duplicate artist must return 400');

    const luckUrl = `${baseUrl}/api/v1/daily-luck`;
    const luckHeaders = {'Content-Type':'application/json', Authorization:`Bearer ${samToken}`};
    assert((await fetch(luckUrl)).status === 401, 'Daily luck requires authentication');
    const status: DailyLuckStatus = await (await fetch(luckUrl, {headers:luckHeaders})).json();
    assert(status.canRoll && !status.roll, 'The participant starts with one unplayed daily roll');
    function postLuck(action: string, body: object) {
      return fetch(`${luckUrl}/${action}`, {method:'POST', headers:luckHeaders, body:JSON.stringify(body)});
    }
    const ticket = {date:status.date, seasonId:status.seasonId};
    assert((await postLuck('roll', {...ticket,date:'2000-01-01'})).status === 409, 'Yesterday’s form cannot roll today');
    const simultaneous = await Promise.all([postLuck('roll',ticket),postLuck('roll',ticket)]);
    const plays: DailyLuckStatus[] = await Promise.all(simultaneous.map(res=>res.json()));
    assert(simultaneous.every(res=>res.ok) && Boolean(plays[0].roll) &&
      JSON.stringify(plays[0].roll)===JSON.stringify(plays[1].roll), 'Concurrent rolls return the same stored result');
    const chosen = Object.fromEntries(dailyLuckGroups.map(({key,count}) =>
      [key,status.catalog[key].slice(0,count).map(item=>item.id)])) as LuckSelections;
    if (plays[0].canChoose) {
      assert((await postLuck('choose', {...ticket,selections:{...chosen,maleIdols:[chosen.maleIdols[0],chosen.maleIdols[0]]}})).status === 400,
        'Winning selection rejects duplicate idols');
      const claims = await Promise.all([postLuck('choose',{...ticket,selections:chosen}),postLuck('choose',{...ticket,selections:chosen})]);
      assert(claims.map(res=>res.status).sort().join(',')==='200,409','Only one concurrent claim is accepted');
    } else {
      assert(Boolean(plays[0].roll?.selections),'A losing roll assigns its points immediately');
      assert((await postLuck('choose',{...ticket,selections:chosen})).status===409,'A losing roll cannot choose recipients');
    }
    const finalLuck: DailyLuckStatus = await (await fetch(luckUrl,{headers:luckHeaders})).json();
    const awarded = finalLuck.roll?.selections;
    assert(!finalLuck.canRoll && !finalLuck.canChoose && dailyLuckGroups.every(({key,count})=>
      awarded?.[key].length===count && new Set(awarded[key]).size===count &&
      awarded[key].every(id=>status.catalog[key].some(item=>item.id===id))),
      'Reload shows six unique eligible selections in the correct categories');
    const [scoresAfterLuck,idolsAfterLuck] = await Promise.all([
      fetch(`${baseUrl}/api/v1/league/overview`).then(res=>res.json()),
      fetch(`${baseUrl}/api/v1/idols`).then(res=>res.json()),
    ]);
    assert(Boolean(awarded) && dailyLuckGroups.every(({key,kind,category})=>
      awarded?.[key].every(id=>kind==='artist'
        ? scoresAfterLuck.standings[`${category}Stats`].find((row:any)=>row.artist.id===id)?.luckPoints===20
        : idolsAfterLuck.rankings[category].find((row:any)=>row.id===id)?.luckPoints===10)),
      'Daily luck points are credited exactly once in both rankings');

    const beforeMixed = await fetch(`${baseUrl}/api/v1/league/overview`).then(res=>res.json());
    const artistCatalog = await fetch(`${baseUrl}/api/v1/league/artists`).then(res=>res.json());
    const kard = artistCatalog.artists.find((artist:any)=>artist.displayName==='KARD');
    const allday = artistCatalog.artists.find((artist:any)=>artist.displayName==='ALLDAY PROJECT');
    assert(kard?.groupType==='mixed_group' && allday?.groupType==='mixed_group','KARD and ALLDAY PROJECT each have one mixed catalog identity');
    const mixedHeaders = {'Content-Type':'application/json',Authorization:`Bearer ${adminToken}`};
    for (const category of ['male','female'] as const) {
      const other = artistCatalog.artists.filter((artist:any)=>artist.category===category && artist.groupType!=='mixed_group' && artist.isEligible && artist.status==='approved').slice(0,3);
      const items = [kard,allday,...other].map((artist:any,index)=>({artistId:artist.id,rankPosition:index+1}));
      const response = await fetch(`${baseUrl}/api/v1/votes/ballot`, {
        method:'PUT',headers:mixedHeaders,body:JSON.stringify({category,items}),
      });
      assert(response.ok,`Both mixed groups can be selected in the ${category} daily ballot`);
      const current = await fetch(`${baseUrl}/api/v1/league/overview`).then(res=>res.json());
      for (const [artist,award] of [[kard,50],[allday,45]] as const) {
        const baseline = beforeMixed.standings.maleStats.find((item:any)=>item.artist.id===artist.id).cumulativePoints;
        const expected = baseline + award * (category==='male'?1:2);
        assert(['maleStats','femaleStats'].every(key=>current.standings[key].find((item:any)=>item.artist.id===artist.id)?.cumulativePoints===expected),
          `${artist.displayName} totals are identical after the ${category} ballot and each award is counted once`);
      }
    }
    const secondWeekly = await fetch(`${baseUrl}/api/v1/periodic/votes`, {
      method:'POST',headers:{...mixedHeaders,Authorization:`Bearer ${samToken}`},
      body:JSON.stringify({...weeklyArtistBody,selections:{male:[kard.id,...maleArtists.slice(0,9)],female:[kard.id,...femaleArtists.slice(0,9)]}}),
    });
    assert(secondWeekly.ok,'A weekly ballot may include the same mixed group in both categories');
    const weeklyMixed = (await fetch(`${baseUrl}/api/v1/periodic`).then(res=>res.json())).results.weekly_artists;
    assert(['male','female'].every(category=>weeklyMixed[category].find((row:any)=>row.item.id===kard.id)?.points===200),
      'The mixed group has the same weekly total in both category results');

    // 11. Archive List
    const archiveRes = await fetch(`${baseUrl}/api/v1/archive/seasons`);
    assert(archiveRes.status === 200, 'GET /api/v1/archive/seasons must return 200');
    const archiveData = await archiveRes.json();
    assert(archiveData.total >= 1, 'Archive list must contain sample historical season');

    // 12. Admin RBAC Guard: Sam (participant role) cannot trigger admin sync
    const samSyncRes = await fetch(`${baseUrl}/api/v1/admin/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${samToken}`,
      },
      body: JSON.stringify({ date: '2026-10-18' }),
    });
    assert(samSyncRes.status === 403, 'Participant role must receive 403 on admin endpoints');

    // 13. Admin Trigger Sync: Alex (admin role) can trigger sync
    const adminSyncRes = await fetch(`${baseUrl}/api/v1/admin/sync/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ date: '2026-10-18' }),
    });
    assert(adminSyncRes.status === 200, 'Admin role can trigger listening data sync');
    const syncData = await adminSyncRes.json();
    assert(syncData.success === true, 'Sync result success must be true');
    assert(syncData.syncResult.recordsProcessed >= 20, 'Sync should process sample records');

    const emptyLogin = () => fetch(`${baseUrl}/api/v1/auth/login`, { method: 'POST' });
    for (let attempt = 0; attempt < 4; attempt++) {
      const response = await emptyLogin();
      await response.body?.cancel();
    }
    const limitedLogin = await emptyLogin();
    assert(limitedLogin.status === 429 && Number(limitedLogin.headers.get('retry-after')) > 0 &&
      (await limitedLogin.json()).errorCode === 'RATE_LIMIT', 'Login applies its own rate limit and retry interval');
    assert((await fetch(`${baseUrl}/api/v1/league/overview`)).status === 200, 'Login throttling leaves rankings available');


  } catch (err: any) {
    errors.push(`Network or unhandled error: ${err.message}`);
    failed++;
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  return { passed, failed, errors };
}
