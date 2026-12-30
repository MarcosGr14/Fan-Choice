import type { Category, MusicScene } from '../types';

export type SoloIntake = { id: string; name: string; spotifyId: string; idolId: string; category: Category; country: string; scene: MusicScene; birthday?: string; batch?: string };

export const soloIntake: readonly SoloIntake[] = [
  { id: 'irene', name: 'Irene', spotifyId: '1FCug8HMxqearaZB5qwWQj', idolId: 'red-velvet-irene', category: 'female', country: 'KR', scene: 'kpop', batch: 'red-velvet-solo' },
  { id: 'seulgi', name: 'Seulgi', spotifyId: '2QM5S4yO6xHgnNvF0nbZZq', idolId: 'red-velvet-seulgi', category: 'female', country: 'KR', scene: 'kpop', batch: 'red-velvet-solo' },
  { id: 'joy', name: 'Joy', spotifyId: '0sYpJ0nCC8AlDrZFeAA7ub', idolId: 'red-velvet-joy', category: 'female', country: 'KR', scene: 'kpop', batch: 'red-velvet-solo' },
  { id: 'wendy', name: 'Wendy', spotifyId: '0FRUZvZNPzM3YJMABJxf2K', idolId: 'red-velvet-wendy', category: 'female', country: 'KR', scene: 'kpop', batch: 'red-velvet-solo' },
  { id: 'yeri', name: 'Yeri', spotifyId: '4xzwjGxzfKglU0cNW4q4l1', idolId: 'red-velvet-yeri', category: 'female', country: 'KR', scene: 'kpop', batch: 'red-velvet-solo' },

  { id: 'hoshi', name: 'HOSHI', spotifyId: '6nWKAdMv1BDq1zHfZzkdbR', idolId: 'seventeen-hoshi', category: 'male', country: 'KR', scene: 'kpop', batch: 'solo-intake-2027' },
  { id: 'joshua', name: 'Joshua', spotifyId: '74AwWFYdjQ3ER5vHO4H7b0', idolId: 'seventeen-joshua', category: 'male', country: 'KR', scene: 'kpop', batch: 'solo-intake-2027' },
  { id: 'dk', name: 'DK', spotifyId: '7G1kUsPtQCdolV6CPwHmh2', idolId: 'seventeen-dk', category: 'male', country: 'KR', scene: 'kpop', batch: 'solo-intake-2027' },
  { id: 'seungkwan', name: 'Seungkwan', spotifyId: '0Vb2DjojEYsasFpc3aTZb6', idolId: 'seventeen-seungkwan', category: 'male', country: 'KR', scene: 'kpop', batch: 'solo-intake-2027' },
  { id: 'vernon', name: 'Vernon', spotifyId: '2Y34b9AOK30zXgL7cAH4NG', idolId: 'seventeen-vernon', category: 'male', country: 'KR', scene: 'kpop', batch: 'solo-intake-2027' },
  { id: 'ryul', name: 'Ryul', spotifyId: '3fuWHcDaJIqCYoFWh29pCk', idolId: 'lngshot-ryul', category: 'male', country: 'KR', scene: 'kpop', batch: 'solo-intake-2027' },
  { id: 'woojin', name: 'Woojin', spotifyId: '03EbJpxyuSdoxVkaOr7gKY', idolId: 'lngshot-woojin', category: 'male', country: 'KR', scene: 'kpop', batch: 'solo-intake-2027' },

  { id: 'swetty', name: 'swetty', spotifyId: '1upcOMqQPeePrD1BmZV6vm',
    idolId: 'solista-swetty', category: 'male', country: 'JP', scene: 'jpop' },
  {
    "id": "mingi",
    "name": "Mingi",
    "spotifyId": "3ZHodgUsqkIUsek6ke65bO",
    "idolId": "ateez-mingi",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "hongjoong",
    "name": "Hongjoong",
    "spotifyId": "3MZLSgcd5kOdhrZasDMecx",
    "idolId": "ateez-hongjoong",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "minnie",
    "name": "Minnie",
    "spotifyId": "2pHkxVNynHBwQHhGaoBIXX",
    "idolId": "idle-minnie",
    "category": "female",
    "country": "TH",
    "scene": "kpop"
  },
  {
    "id": "yuqi",
    "name": "Yuqi",
    "spotifyId": "22aCD8IrQZjcPgZw728QT6",
    "idolId": "idle-yuqi",
    "category": "female",
    "country": "CN",
    "scene": "kpop"
  },
  {
    "id": "soyeon",
    "name": "Soyeon",
    "spotifyId": "2kDbB3BLI5yOgTsVRiLl9C",
    "idolId": "idle-soyeon",
    "category": "female",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "miyeon",
    "name": "Miyeon",
    "spotifyId": "779v40cWIJUUoIDtC1IGaF",
    "idolId": "idle-miyeon",
    "category": "female",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "jennie",
    "name": "Jennie",
    "spotifyId": "250b0Wlc5Vk0CoUsaCY84M",
    "idolId": "blackpink-jennie",
    "category": "female",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "yugyeom",
    "name": "Yugyeom",
    "spotifyId": "3ohXmy1PGdB3XgzhPqQ0tY",
    "idolId": "got7-yugyeom",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "yeonjun",
    "name": "Yeonjun",
    "spotifyId": "2Mo2yHjmrDRZW7yRuJwR2w",
    "idolId": "txt-yeonjun",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "jeonghan",
    "name": "Jeonghan",
    "spotifyId": "6KDLlQYeeqUe5OQ2JrdNzF",
    "idolId": "seventeen-jeonghan",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "wonwoo",
    "name": "Wonwoo",
    "spotifyId": "3rHcBT06Vb1XGVUWhDALZt",
    "idolId": "seventeen-wonwoo",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "woozi",
    "name": "Woozi",
    "spotifyId": "4TdiASPlU3QdZvGQBothcQ",
    "idolId": "seventeen-woozi",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "the8",
    "name": "The8",
    "spotifyId": "4DqFd6XE3dX4LWXHJVVpLk",
    "idolId": "seventeen-the8",
    "category": "male",
    "country": "CN",
    "scene": "kpop"
  },
  {
    "id": "mingyu",
    "name": "Mingyu",
    "spotifyId": "5gUpo0BRmo6EOTbyU3z5Ay",
    "idolId": "seventeen-mingyu",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "dino",
    "name": "Dino",
    "spotifyId": "5YaeXxzvqGNBCguELlKo6G",
    "idolId": "seventeen-dino",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "ohyul",
    "name": "Ohyul",
    "spotifyId": "19lETOCO5Jc7arA9DaLID8",
    "idolId": "lngshot-ohyul",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "louis",
    "name": "Louis",
    "spotifyId": "7dC5JED2uhOrtxILEGcecT",
    "idolId": "lngshot-louis",
    "category": "male",
    "country": "KR",
    "scene": "kpop"
  },
  {
    "id": "chuu",
    "name": "Chuu",
    "spotifyId": "1q86WVZhETqii5kKjEwYuB",
    "idolId": "solista-chuu",
    "category": "female",
    "country": "KR",
    "scene": "kpop",
    "birthday": "1999-10-20"
  },
  {
    "id": "haon",
    "name": "HAON",
    "spotifyId": "2krUNMgFZYm5s4Nn0g91W9",
    "idolId": "solista-haon",
    "category": "male",
    "country": "KR",
    "scene": "kpop",
    "birthday": "2000-07-07"
  },
  {
    "id": "osun",
    "name": "OSUN",
    "spotifyId": "5B0qfgiKQ1593oBKreR5Fb",
    "idolId": "solista-osun",
    "category": "male",
    "country": "KR",
    "scene": "kpop",
    "birthday": "2005-10-03"
  },
  {
    "id": "nowimyoung",
    "name": "NOWIMYOUNG",
    "spotifyId": "66LxteaHD7NvxCnkQoyw2G",
    "idolId": "solista-nowimyoung",
    "category": "male",
    "country": "KR",
    "scene": "kpop",
    "birthday": "2000-03-03"
  },
  {
    "id": "jungkook",
    "name": "Jung Kook",
    "spotifyId": "3xmJpJVeqmCIpcfwoFzNLD",
    "idolId": "bts-jungkook",
    "category": "male",
    "country": "KR",
    "scene": "kpop",
    "birthday": "1997-09-01"
  },
  {
    "id": "jimin",
    "name": "Jimin",
    "spotifyId": "1oSPZhvZMIrWW5I41kPkkY",
    "idolId": "bts-jimin",
    "category": "male",
    "country": "KR",
    "scene": "kpop",
    "birthday": "1995-10-13"
  },
  {
    "id": "bibi",
    "name": "BIBI",
    "spotifyId": "6UbmqUEgjLA6jAcXwbM1Z9",
    "idolId": "solista-bibi",
    "category": "female",
    "country": "KR",
    "scene": "kpop",
    "birthday": "1998-09-27"
  },
  {
    "id": "yuki-chiba",
    "name": "Yuki Chiba",
    "spotifyId": "6Qhgat07PNOdnJSnCXJigu",
    "idolId": "solista-yuki-chiba",
    "category": "male",
    "country": "JP",
    "scene": "jpop",
    "birthday": "1990-04-22"
  },
  {
    "id": "quaimo",
    "name": "QUAIMO",
    "spotifyId": "5hHvt7uLGM43gSr3MSFn8x",
    "idolId": "solista-quaimo",
    "category": "male",
    "country": "KR",
    "scene": "kpop",
    "birthday": "1995-10-09"
  },
  {
    "id": "majiko",
    "name": "majiko",
    "spotifyId": "6HX4Jrnb0WhEv9goeGoh6p",
    "idolId": "solista-majiko",
    "category": "female",
    "country": "JP",
    "scene": "jpop",
    "birthday": "1992-10-28"
  },
  {
    "id": "jmin",
    "name": "JMIN",
    "spotifyId": "6iXlk59DNP0FJWQPpUP4zo",
    "idolId": "solista-jmin",
    "category": "male",
    "country": "US",
    "scene": "kpop",
    "birthday": "2000-06-19"
  },
  {
    "id": "elle-teresa",
    "name": "Elle Teresa",
    "spotifyId": "3eP3EbQEnina3kh1UTNvbj",
    "idolId": "solista-elle-teresa",
    "category": "female",
    "country": "JP",
    "scene": "jpop",
    "birthday": "1997-07-30"
  },
  {
    "id": "lana",
    "name": "LANA",
    "spotifyId": "4dEHIhldHT2U8CMQ6nNgDT",
    "idolId": "solista-lana",
    "category": "female",
    "country": "RU",
    "scene": "kpop",
    "birthday": "1996-11-23"
  },
  {
    "id": "camo",
    "name": "CAMO",
    "spotifyId": "2YkhzcYyxJvtl5W6pY0PuF",
    "idolId": "solista-camo",
    "category": "female",
    "country": "KR",
    "scene": "kpop",
    "birthday": "1998-04-29"
  },
  {
    "id": "daichi-yamamoto",
    "birthday": "1993-03-14",
    "name": "Daichi Yamamoto",
    "spotifyId": "5jgE1ulvZ7sJpjlTwAOWPd",
    "idolId": "solista-daichi-yamamoto",
    "category": "male",
    "country": "JP",
    "scene": "jpop"
  },
  {
    "id": "nene",
    "birthday": "1994-06-21",
    "name": "NENE",
    "spotifyId": "1uNnKxEFiPfhNAIPCvGRhG",
    "idolId": "solista-nene",
    "category": "female",
    "country": "JP",
    "scene": "jpop"
  }
];
