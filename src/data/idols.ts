import { intakeMembers } from './musicIntake';
import { soloIntake } from './musicSoloIntake';
import type { Idol } from '../types/idols';

// Competition categories are curated independently of Spotify.
export const IDOLS: Idol[] = [
  ...intakeMembers.map(member => member.idol),
  ...soloIntake.filter(entry => entry.idolId.startsWith('solista-') || entry.idolId.startsWith('bts-'))
    .map(entry => ({ id: entry.idolId, name: entry.name, category: entry.category,
      group: entry.idolId.startsWith('bts-') ? 'BTS' : 'Solista' })),
  {
    "id": "twice-nayeon",
    "name": "Nayeon",
    "group": "TWICE",
    "category": "female"
  },
  {
    "id": "twice-jeongyeon",
    "name": "Jeongyeon",
    "group": "TWICE",
    "category": "female"
  },
  {
    "id": "twice-momo",
    "name": "Momo",
    "group": "TWICE",
    "category": "female"
  },
  {
    "id": "twice-sana",
    "name": "Sana",
    "group": "TWICE",
    "category": "female"
  },
  {
    "id": "twice-jihyo",
    "name": "Jihyo",
    "group": "TWICE",
    "category": "female"
  },
  {
    "id": "twice-mina",
    "name": "Mina",
    "group": "TWICE",
    "category": "female"
  },
  {
    "id": "twice-dahyun",
    "name": "Dahyun",
    "group": "TWICE",
    "category": "female"
  },
  {
    "id": "twice-chaeyoung",
    "name": "Chaeyoung",
    "group": "TWICE",
    "category": "female"
  },
  {
    "id": "twice-tzuyu",
    "name": "Tzuyu",
    "group": "TWICE",
    "category": "female"
  },
  {
    "id": "seventeen-s-coups",
    "name": "S.Coups",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-jeonghan",
    "name": "Jeonghan",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-joshua",
    "name": "Joshua",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-jun",
    "name": "Jun",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-hoshi",
    "name": "Hoshi",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-wonwoo",
    "name": "Wonwoo",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-woozi",
    "name": "Woozi",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-the8",
    "name": "The8",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-mingyu",
    "name": "Mingyu",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-dk",
    "name": "DK",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-seungkwan",
    "name": "Seungkwan",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-vernon",
    "name": "Vernon",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "seventeen-dino",
    "name": "Dino",
    "group": "SEVENTEEN",
    "category": "male"
  },
  {
    "id": "lngshot-ohyul",
    "name": "Ohyul",
    "group": "LNGSHOT",
    "category": "male"
  },
  {
    "id": "lngshot-ryul",
    "name": "Ryul",
    "group": "LNGSHOT",
    "category": "male"
  },
  {
    "id": "lngshot-woojin",
    "name": "Woojin",
    "group": "LNGSHOT",
    "category": "male"
  },
  {
    "id": "lngshot-louis",
    "name": "Louis",
    "group": "LNGSHOT",
    "category": "male"
  },
  {
    "id": "xdinary-heroes-jungsu",
    "name": "Jungsu",
    "group": "Xdinary Heroes",
    "category": "male"
  },
  {
    "id": "xdinary-heroes-gaon",
    "name": "Gaon",
    "group": "Xdinary Heroes",
    "category": "male"
  },
  {
    "id": "xdinary-heroes-o-de",
    "name": "O.de",
    "group": "Xdinary Heroes",
    "category": "male"
  },
  {
    "id": "xdinary-heroes-jun-han",
    "name": "Jun Han",
    "group": "Xdinary Heroes",
    "category": "male"
  },
  {
    "id": "xdinary-heroes-jooyeon",
    "name": "Jooyeon",
    "group": "Xdinary Heroes",
    "category": "male"
  },
  {
    "id": "nmixx-lily",
    "name": "Lily",
    "group": "NMIXX",
    "category": "female"
  },
  {
    "id": "nmixx-haewon",
    "name": "Haewon",
    "group": "NMIXX",
    "category": "female"
  },
  {
    "id": "nmixx-sullyoon",
    "name": "Sullyoon",
    "group": "NMIXX",
    "category": "female"
  },
  {
    "id": "nmixx-bae",
    "name": "Bae",
    "group": "NMIXX",
    "category": "female"
  },
  {
    "id": "nmixx-jiwoo",
    "name": "Jiwoo",
    "group": "NMIXX",
    "category": "female"
  },
  {
    "id": "nmixx-kyujin",
    "name": "Kyujin",
    "group": "NMIXX",
    "category": "female"
  },
  {
    "id": "treasure-choi-hyun-suk",
    "name": "Choi Hyun-suk",
    "group": "TREASURE",
    "category": "male"
  },
  {
    "id": "treasure-jihoon",
    "name": "Jihoon",
    "group": "TREASURE",
    "category": "male"
  },
  {
    "id": "treasure-yoshi",
    "name": "Yoshi",
    "group": "TREASURE",
    "category": "male"
  },
  {
    "id": "treasure-junkyu",
    "name": "Junkyu",
    "group": "TREASURE",
    "category": "male"
  },
  {
    "id": "treasure-yoon-jae-hyuk",
    "name": "Yoon Jae-hyuk",
    "group": "TREASURE",
    "category": "male"
  },
  {
    "id": "treasure-asahi",
    "name": "Asahi",
    "group": "TREASURE",
    "category": "male"
  },
  {
    "id": "treasure-doyoung",
    "name": "Doyoung",
    "group": "TREASURE",
    "category": "male"
  },
  {
    "id": "treasure-haruto",
    "name": "Haruto",
    "group": "TREASURE",
    "category": "male"
  },
  {
    "id": "treasure-park-jeong-woo",
    "name": "Park Jeong-woo",
    "group": "TREASURE",
    "category": "male"
  },
  {
    "id": "treasure-so-jung-hwan",
    "name": "So Jung-hwan",
    "group": "TREASURE",
    "category": "male"
  },
  {
    "id": "qwer-chodan",
    "name": "Chodan",
    "group": "QWER",
    "category": "female"
  },
  {
    "id": "qwer-magenta",
    "name": "Magenta",
    "group": "QWER",
    "category": "female"
  },
  {
    "id": "qwer-hina",
    "name": "Hina",
    "group": "QWER",
    "category": "female"
  },
  {
    "id": "qwer-siyeon",
    "name": "Siyeon",
    "group": "QWER",
    "category": "female"
  },
  {
    "id": "riize-shotaro",
    "name": "Shotaro",
    "group": "RIIZE",
    "category": "male"
  },
  {
    "id": "riize-eunseok",
    "name": "Eunseok",
    "group": "RIIZE",
    "category": "male"
  },
  {
    "id": "riize-sungchan",
    "name": "Sungchan",
    "group": "RIIZE",
    "category": "male"
  },
  {
    "id": "riize-wonbin",
    "name": "Wonbin",
    "group": "RIIZE",
    "category": "male"
  },
  {
    "id": "riize-sohee",
    "name": "Sohee",
    "group": "RIIZE",
    "category": "male"
  },
  {
    "id": "riize-anton",
    "name": "Anton",
    "group": "RIIZE",
    "category": "male"
  },
  {
    "id": "enhypen-jungwon",
    "name": "Jungwon",
    "group": "ENHYPEN",
    "category": "male"
  },
  {
    "id": "enhypen-jay",
    "name": "Jay",
    "group": "ENHYPEN",
    "category": "male"
  },
  {
    "id": "enhypen-jake",
    "name": "Jake",
    "group": "ENHYPEN",
    "category": "male"
  },
  {
    "id": "enhypen-sunghoon",
    "name": "Sunghoon",
    "group": "ENHYPEN",
    "category": "male"
  },
  {
    "id": "enhypen-sunoo",
    "name": "Sunoo",
    "group": "ENHYPEN",
    "category": "male"
  },
  {
    "id": "enhypen-ni-ki",
    "name": "Ni-ki",
    "group": "ENHYPEN",
    "category": "male"
  },
  {
    "id": "girlset-lexi",
    "name": "Lexi",
    "group": "GIRLSET",
    "category": "female"
  },
  {
    "id": "girlset-camila",
    "name": "Camila",
    "group": "GIRLSET",
    "category": "female"
  },
  {
    "id": "girlset-kendall",
    "name": "Kendall",
    "group": "GIRLSET",
    "category": "female"
  },
  {
    "id": "girlset-savanna",
    "name": "Savanna",
    "group": "GIRLSET",
    "category": "female"
  },
  {
    "id": "kiiikiii-jiyu",
    "name": "Jiyu",
    "group": "KiiiKiii",
    "category": "female"
  },
  {
    "id": "kiiikiii-leesol",
    "name": "Leesol",
    "group": "KiiiKiii",
    "category": "female"
  },
  {
    "id": "kiiikiii-sui",
    "name": "Sui",
    "group": "KiiiKiii",
    "category": "female"
  },
  {
    "id": "kiiikiii-haum",
    "name": "Haum",
    "group": "KiiiKiii",
    "category": "female"
  },
  {
    "id": "kiiikiii-kya",
    "name": "Kya",
    "group": "KiiiKiii",
    "category": "female"
  },
  {
    "id": "red-velvet-irene",
    "name": "Irene",
    "group": "Red Velvet",
    "category": "female"
  },
  {
    "id": "red-velvet-seulgi",
    "name": "Seulgi",
    "group": "Red Velvet",
    "category": "female"
  },
  {
    "id": "red-velvet-wendy",
    "name": "Wendy",
    "group": "Red Velvet",
    "category": "female"
  },
  {
    "id": "red-velvet-joy",
    "name": "Joy",
    "group": "Red Velvet",
    "category": "female"
  },
  {
    "id": "red-velvet-yeri",
    "name": "Yeri",
    "group": "Red Velvet",
    "category": "female"
  },
  {
    "id": "ikon-jay",
    "name": "Jay",
    "group": "iKON",
    "category": "male"
  },
  {
    "id": "ikon-song",
    "name": "Song",
    "group": "iKON",
    "category": "male"
  },
  {
    "id": "ikon-bobby",
    "name": "Bobby",
    "group": "iKON",
    "category": "male"
  },
  {
    "id": "ikon-dk",
    "name": "DK",
    "group": "iKON",
    "category": "male"
  },
  {
    "id": "ikon-ju-ne",
    "name": "Ju-ne",
    "group": "iKON",
    "category": "male"
  },
  {
    "id": "ikon-chan",
    "name": "Chan",
    "group": "iKON",
    "category": "male"
  },
  {
    "id": "nct-127-taeyong",
    "name": "Taeyong",
    "group": "NCT 127",
    "category": "male"
  },
  {
    "id": "nct-127-johnny",
    "name": "Johnny",
    "group": "NCT 127",
    "category": "male"
  },
  {
    "id": "nct-127-yuta",
    "name": "Yuta",
    "group": "NCT 127",
    "category": "male"
  },
  {
    "id": "nct-127-doyoung",
    "name": "Doyoung",
    "group": "NCT 127",
    "category": "male"
  },
  {
    "id": "nct-127-jaehyun",
    "name": "Jaehyun",
    "group": "NCT 127",
    "category": "male"
  },
  {
    "id": "nct-127-jungwoo",
    "name": "Jungwoo",
    "group": "NCT 127",
    "category": "male"
  },
  {
    "id": "nct-127-haechan",
    "name": "Haechan",
    "group": "NCT 127",
    "category": "male"
  },
  {
    "id": "hearts2hearts-jiwoo",
    "name": "Jiwoo",
    "group": "Hearts2Hearts",
    "category": "female"
  },
  {
    "id": "hearts2hearts-carmen",
    "name": "Carmen",
    "group": "Hearts2Hearts",
    "category": "female"
  },
  {
    "id": "hearts2hearts-yuha",
    "name": "Yuha",
    "group": "Hearts2Hearts",
    "category": "female"
  },
  {
    "id": "hearts2hearts-stella",
    "name": "Stella",
    "group": "Hearts2Hearts",
    "category": "female"
  },
  {
    "id": "hearts2hearts-juun",
    "name": "Juun",
    "group": "Hearts2Hearts",
    "category": "female"
  },
  {
    "id": "hearts2hearts-a-na",
    "name": "A-na",
    "group": "Hearts2Hearts",
    "category": "female"
  },
  {
    "id": "hearts2hearts-ian",
    "name": "Ian",
    "group": "Hearts2Hearts",
    "category": "female"
  },
  {
    "id": "hearts2hearts-ye-on",
    "name": "Ye-on",
    "group": "Hearts2Hearts",
    "category": "female"
  },
  {
    "id": "le-sserafim-sakura",
    "name": "Sakura",
    "group": "LE SSERAFIM",
    "category": "female"
  },
  {
    "id": "le-sserafim-kim-chaewon",
    "name": "Kim Chaewon",
    "group": "LE SSERAFIM",
    "category": "female"
  },
  {
    "id": "le-sserafim-huh-yunjin",
    "name": "Huh Yunjin",
    "group": "LE SSERAFIM",
    "category": "female"
  },
  {
    "id": "le-sserafim-kazuha",
    "name": "Kazuha",
    "group": "LE SSERAFIM",
    "category": "female"
  },
  {
    "id": "le-sserafim-hong-eunchae",
    "name": "Hong Eunchae",
    "group": "LE SSERAFIM",
    "category": "female"
  },
  {
    "id": "exo-suho",
    "name": "Suho",
    "group": "EXO",
    "category": "male"
  },
  {
    "id": "exo-xiumin",
    "name": "Xiumin",
    "group": "EXO",
    "category": "male"
  },
  {
    "id": "exo-lay",
    "name": "Lay",
    "group": "EXO",
    "category": "male"
  },
  {
    "id": "exo-baekhyun",
    "name": "Baekhyun",
    "group": "EXO",
    "category": "male"
  },
  {
    "id": "exo-chen",
    "name": "Chen",
    "group": "EXO",
    "category": "male"
  },
  {
    "id": "exo-chanyeol",
    "name": "Chanyeol",
    "group": "EXO",
    "category": "male"
  },
  {
    "id": "exo-d-o",
    "name": "D.O.",
    "group": "EXO",
    "category": "male"
  },
  {
    "id": "exo-kai",
    "name": "Kai",
    "group": "EXO",
    "category": "male"
  },
  {
    "id": "exo-sehun",
    "name": "Sehun",
    "group": "EXO",
    "category": "male"
  },
  {
    "id": "kickflip-kyehoon",
    "name": "Kyehoon",
    "group": "KickFlip",
    "category": "male"
  },
  {
    "id": "kickflip-amaru",
    "name": "Amaru",
    "group": "KickFlip",
    "category": "male"
  },
  {
    "id": "kickflip-donghwa",
    "name": "Donghwa",
    "group": "KickFlip",
    "category": "male"
  },
  {
    "id": "kickflip-juwang",
    "name": "Juwang",
    "group": "KickFlip",
    "category": "male"
  },
  {
    "id": "kickflip-minje",
    "name": "Minje",
    "group": "KickFlip",
    "category": "male"
  },
  {
    "id": "kickflip-keiju",
    "name": "Keiju",
    "group": "KickFlip",
    "category": "male"
  },
  {
    "id": "kickflip-donghyeon",
    "name": "Donghyeon",
    "group": "KickFlip",
    "category": "male"
  },
  {
    "id": "xg-jurin",
    "name": "Jurin",
    "group": "XG",
    "category": "female"
  },
  {
    "id": "xg-chisa",
    "name": "Chisa",
    "group": "XG",
    "category": "female"
  },
  {
    "id": "xg-hinata",
    "name": "Hinata",
    "group": "XG",
    "category": "female"
  },
  {
    "id": "xg-harvey",
    "name": "Harvey",
    "group": "XG",
    "category": "female"
  },
  {
    "id": "xg-juria",
    "name": "Juria",
    "group": "XG",
    "category": "female"
  },
  {
    "id": "xg-maya",
    "name": "Maya",
    "group": "XG",
    "category": "female"
  },
  {
    "id": "xg-cocona",
    "name": "Cocona",
    "group": "XG",
    "category": "female"
  },
  {
    "id": "rescene-woni",
    "name": "Woni",
    "group": "RESCENE",
    "category": "female"
  },
  {
    "id": "rescene-liv",
    "name": "Liv",
    "group": "RESCENE",
    "category": "female"
  },
  {
    "id": "rescene-minami",
    "name": "Minami",
    "group": "RESCENE",
    "category": "female"
  },
  {
    "id": "rescene-may",
    "name": "May",
    "group": "RESCENE",
    "category": "female"
  },
  {
    "id": "rescene-zena",
    "name": "Zena",
    "group": "RESCENE",
    "category": "female"
  },
  {
    "id": "alice-syndrome-taira",
    "name": "Taira",
    "group": "Alice Syndrome",
    "category": "female"
  },
  {
    "id": "alice-syndrome-awon",
    "name": "Awon",
    "group": "Alice Syndrome",
    "category": "female"
  },
  {
    "id": "alice-syndrome-sebeen",
    "name": "Sebeen",
    "group": "Alice Syndrome",
    "category": "female"
  },
  {
    "id": "alice-syndrome-jeongmin",
    "name": "Jeongmin",
    "group": "Alice Syndrome",
    "category": "female"
  },
  {
    "id": "young-posse-sunhye",
    "name": "Sunhye",
    "group": "YOUNG POSSE",
    "category": "female"
  },
  {
    "id": "young-posse-yeonjung",
    "name": "Yeonjung",
    "group": "YOUNG POSSE",
    "category": "female"
  },
  {
    "id": "young-posse-jiana",
    "name": "Jiana",
    "group": "YOUNG POSSE",
    "category": "female"
  },
  {
    "id": "young-posse-doeun",
    "name": "Doeun",
    "group": "YOUNG POSSE",
    "category": "female"
  },
  {
    "id": "young-posse-jieun",
    "name": "Jieun",
    "group": "YOUNG POSSE",
    "category": "female"
  },
  {
    "id": "day6-sungjin",
    "name": "Sungjin",
    "group": "DAY6",
    "category": "male"
  },
  {
    "id": "day6-young-k",
    "name": "Young K",
    "group": "DAY6",
    "category": "male"
  },
  {
    "id": "day6-wonpil",
    "name": "Wonpil",
    "group": "DAY6",
    "category": "male"
  },
  {
    "id": "day6-dowoon",
    "name": "Dowoon",
    "group": "DAY6",
    "category": "male"
  },
  {
    "id": "allday-project-tarzzan",
    "name": "Tarzzan",
    "group": "ALLDAY PROJECT",
    "category": "male"
  },
  {
    "id": "allday-project-woochan",
    "name": "Woochan",
    "group": "ALLDAY PROJECT",
    "category": "male"
  },
  {
    "id": "allday-project-annie",
    "name": "Annie",
    "group": "ALLDAY PROJECT",
    "category": "female"
  },
  {
    "id": "allday-project-bailey",
    "name": "Bailey",
    "group": "ALLDAY PROJECT",
    "category": "female"
  },
  {
    "id": "allday-project-youngseo",
    "name": "Youngseo",
    "group": "ALLDAY PROJECT",
    "category": "female"
  },
  {
    "id": "solista-yves",
    "name": "Yves",
    "group": "Solista",
    "category": "female"
  },
  {
    "id": "solista-evan",
    "name": "EVAN",
    "group": "Solista",
    "category": "male"
  },
  {
    "id": "solista-b-i",
    "name": "B.I",
    "group": "Solista",
    "category": "male"
  },
  {
    "id": "solista-woodz",
    "name": "WOODZ",
    "group": "Solista",
    "category": "male"
  },
  {
    "id": "solista-sik-k",
    "name": "Sik-K",
    "group": "Solista",
    "category": "male"
  },
  {
    "id": "solista-keshi",
    "name": "keshi",
    "group": "Solista",
    "category": "male"
  },
  {
    "id": "ateez-hongjoong",
    "name": "Hongjoong",
    "group": "ATEEZ",
    "category": "male"
  },
  {
    "id": "ateez-seonghwa",
    "name": "Seonghwa",
    "group": "ATEEZ",
    "category": "male"
  },
  {
    "id": "ateez-yunho",
    "name": "Yunho",
    "group": "ATEEZ",
    "category": "male"
  },
  {
    "id": "ateez-yeosang",
    "name": "Yeosang",
    "group": "ATEEZ",
    "category": "male"
  },
  {
    "id": "ateez-san",
    "name": "San",
    "group": "ATEEZ",
    "category": "male"
  },
  {
    "id": "ateez-mingi",
    "name": "Mingi",
    "group": "ATEEZ",
    "category": "male"
  },
  {
    "id": "ateez-wooyoung",
    "name": "Wooyoung",
    "group": "ATEEZ",
    "category": "male"
  },
  {
    "id": "ateez-jongho",
    "name": "Jongho",
    "group": "ATEEZ",
    "category": "male"
  },
  {
    "id": "and-team-k",
    "name": "K",
    "group": "&TEAM",
    "category": "male"
  },
  {
    "id": "and-team-fuma",
    "name": "Fuma",
    "group": "&TEAM",
    "category": "male"
  },
  {
    "id": "and-team-nicholas",
    "name": "Nicholas",
    "group": "&TEAM",
    "category": "male"
  },
  {
    "id": "and-team-ej",
    "name": "EJ",
    "group": "&TEAM",
    "category": "male"
  },
  {
    "id": "and-team-yuma",
    "name": "Yuma",
    "group": "&TEAM",
    "category": "male"
  },
  {
    "id": "and-team-jo",
    "name": "Jo",
    "group": "&TEAM",
    "category": "male"
  },
  {
    "id": "and-team-harua",
    "name": "Harua",
    "group": "&TEAM",
    "category": "male"
  },
  {
    "id": "and-team-taki",
    "name": "Taki",
    "group": "&TEAM",
    "category": "male"
  },
  {
    "id": "and-team-maki",
    "name": "Maki",
    "group": "&TEAM",
    "category": "male"
  },
  {
    "id": "txt-soobin",
    "name": "Soobin",
    "group": "TOMORROW X TOGETHER (TXT)",
    "category": "male"
  },
  {
    "id": "txt-yeonjun",
    "name": "Yeonjun",
    "group": "TOMORROW X TOGETHER (TXT)",
    "category": "male"
  },
  {
    "id": "txt-beomgyu",
    "name": "Beomgyu",
    "group": "TOMORROW X TOGETHER (TXT)",
    "category": "male"
  },
  {
    "id": "txt-taehyun",
    "name": "Taehyun",
    "group": "TOMORROW X TOGETHER (TXT)",
    "category": "male"
  },
  {
    "id": "txt-huening-kai",
    "name": "Huening Kai",
    "group": "TOMORROW X TOGETHER (TXT)",
    "category": "male"
  },
  {
    "id": "blackpink-jisoo",
    "name": "Jisoo",
    "group": "BLACKPINK",
    "category": "female"
  },
  {
    "id": "blackpink-jennie",
    "name": "Jennie",
    "group": "BLACKPINK",
    "category": "female"
  },
  {
    "id": "blackpink-rose",
    "name": "Rosé",
    "group": "BLACKPINK",
    "category": "female"
  },
  {
    "id": "blackpink-lisa",
    "name": "Lisa",
    "group": "BLACKPINK",
    "category": "female"
  },
  {
    "id": "stray-kids-bang-chan",
    "name": "Bang Chan",
    "group": "Stray Kids",
    "category": "male"
  },
  {
    "id": "stray-kids-lee-know",
    "name": "Lee Know",
    "group": "Stray Kids",
    "category": "male"
  },
  {
    "id": "stray-kids-changbin",
    "name": "Changbin",
    "group": "Stray Kids",
    "category": "male"
  },
  {
    "id": "stray-kids-hyunjin",
    "name": "Hyunjin",
    "group": "Stray Kids",
    "category": "male"
  },
  {
    "id": "stray-kids-han",
    "name": "Han",
    "group": "Stray Kids",
    "category": "male"
  },
  {
    "id": "stray-kids-felix",
    "name": "Felix",
    "group": "Stray Kids",
    "category": "male"
  },
  {
    "id": "stray-kids-seungmin",
    "name": "Seungmin",
    "group": "Stray Kids",
    "category": "male"
  },
  {
    "id": "stray-kids-in",
    "name": "I.N",
    "group": "Stray Kids",
    "category": "male"
  },
  {
    "id": "cortis-martin",
    "name": "Martin",
    "group": "CORTIS",
    "category": "male"
  },
  {
    "id": "cortis-james",
    "name": "James",
    "group": "CORTIS",
    "category": "male"
  },
  {
    "id": "cortis-juhoon",
    "name": "Juhoon",
    "group": "CORTIS",
    "category": "male"
  },
  {
    "id": "cortis-seonghyeon",
    "name": "Seonghyeon",
    "group": "CORTIS",
    "category": "male"
  },
  {
    "id": "cortis-keonho",
    "name": "Keonho",
    "group": "CORTIS",
    "category": "male"
  },
  {
    "id": "wayv-kun",
    "name": "Kun",
    "group": "WayV",
    "category": "male"
  },
  {
    "id": "wayv-ten",
    "name": "Ten",
    "group": "WayV",
    "category": "male"
  },
  {
    "id": "wayv-winwin",
    "name": "Winwin",
    "group": "WayV",
    "category": "male"
  },
  {
    "id": "wayv-xiaojun",
    "name": "Xiaojun",
    "group": "WayV",
    "category": "male"
  },
  {
    "id": "wayv-hendery",
    "name": "Hendery",
    "group": "WayV",
    "category": "male"
  },
  {
    "id": "wayv-yangyang",
    "name": "Yangyang",
    "group": "WayV",
    "category": "male"
  },
  {
    "id": "got7-jay-b",
    "name": "Jay B",
    "group": "GOT7",
    "category": "male"
  },
  {
    "id": "got7-mark",
    "name": "Mark",
    "group": "GOT7",
    "category": "male"
  },
  {
    "id": "got7-jackson",
    "name": "Jackson",
    "group": "GOT7",
    "category": "male"
  },
  {
    "id": "got7-jinyoung",
    "name": "Jinyoung",
    "group": "GOT7",
    "category": "male"
  },
  {
    "id": "got7-youngjae",
    "name": "Youngjae",
    "group": "GOT7",
    "category": "male"
  },
  {
    "id": "got7-bambam",
    "name": "BamBam",
    "group": "GOT7",
    "category": "male"
  },
  {
    "id": "got7-yugyeom",
    "name": "Yugyeom",
    "group": "GOT7",
    "category": "male"
  },
  {
    "id": "monsta-x-shownu",
    "name": "Shownu",
    "group": "MONSTA X",
    "category": "male"
  },
  {
    "id": "monsta-x-minhyuk",
    "name": "Minhyuk",
    "group": "MONSTA X",
    "category": "male"
  },
  {
    "id": "monsta-x-kihyun",
    "name": "Kihyun",
    "group": "MONSTA X",
    "category": "male"
  },
  {
    "id": "monsta-x-hyungwon",
    "name": "Hyungwon",
    "group": "MONSTA X",
    "category": "male"
  },
  {
    "id": "monsta-x-joohoney",
    "name": "Joohoney",
    "group": "MONSTA X",
    "category": "male"
  },
  {
    "id": "monsta-x-im",
    "name": "I.M",
    "group": "MONSTA X",
    "category": "male"
  },
  {
    "id": "illit-yunah",
    "name": "Yunah",
    "group": "ILLIT",
    "category": "female"
  },
  {
    "id": "illit-minju",
    "name": "Minju",
    "group": "ILLIT",
    "category": "female"
  },
  {
    "id": "illit-moka",
    "name": "Moka",
    "group": "ILLIT",
    "category": "female"
  },
  {
    "id": "illit-wonhee",
    "name": "Wonhee",
    "group": "ILLIT",
    "category": "female"
  },
  {
    "id": "illit-iroha",
    "name": "Iroha",
    "group": "ILLIT",
    "category": "female"
  },
  {
    "id": "solista-jeon-somi",
    "name": "Jeon Somi",
    "group": "Solista",
    "category": "female"
  },
  {
    "id": "idle-miyeon",
    "name": "Miyeon",
    "group": "i-dle",
    "category": "female"
  },
  {
    "id": "idle-minnie",
    "name": "Minnie",
    "group": "i-dle",
    "category": "female"
  },
  {
    "id": "idle-soyeon",
    "name": "Soyeon",
    "group": "i-dle",
    "category": "female"
  },
  {
    "id": "idle-yuqi",
    "name": "Yuqi",
    "group": "i-dle",
    "category": "female"
  },
  {
    "id": "idle-shuhua",
    "name": "Shuhua",
    "group": "i-dle",
    "category": "female"
  },
  {
    "id": "aespa-karina",
    "name": "Karina",
    "group": "aespa",
    "category": "female"
  },
  {
    "id": "aespa-giselle",
    "name": "Giselle",
    "group": "aespa",
    "category": "female"
  },
  {
    "id": "aespa-winter",
    "name": "Winter",
    "group": "aespa",
    "category": "female"
  },
  {
    "id": "aespa-ningning",
    "name": "Ningning",
    "group": "aespa",
    "category": "female"
  },
  {
    "id": "ive-yujin",
    "name": "Yujin",
    "group": "IVE",
    "category": "female"
  },
  {
    "id": "ive-gaeul",
    "name": "Gaeul",
    "group": "IVE",
    "category": "female"
  },
  {
    "id": "ive-rei",
    "name": "Rei",
    "group": "IVE",
    "category": "female"
  },
  {
    "id": "ive-wonyoung",
    "name": "Wonyoung",
    "group": "IVE",
    "category": "female"
  },
  {
    "id": "ive-liz",
    "name": "Liz",
    "group": "IVE",
    "category": "female"
  },
  {
    "id": "ive-leeseo",
    "name": "Leeseo",
    "group": "IVE",
    "category": "female"
  },
  {
    "id": "newjeans-minji",
    "name": "Minji",
    "group": "NewJeans",
    "category": "female"
  },
  {
    "id": "newjeans-hanni",
    "name": "Hanni",
    "group": "NewJeans",
    "category": "female"
  },
  {
    "id": "newjeans-haerin",
    "name": "Haerin",
    "group": "NewJeans",
    "category": "female"
  },
  {
    "id": "newjeans-hyein",
    "name": "Hyein",
    "group": "NewJeans",
    "category": "female"
  },
  {
    "id": "tuide-seohee",
    "name": "Seohee",
    "group": "TUIDE",
    "category": "female"
  },
  {
    "id": "tuide-seoyeon",
    "name": "Seoyeon",
    "group": "TUIDE",
    "category": "female"
  },
  {
    "id": "tuide-elena",
    "name": "Elena",
    "group": "TUIDE",
    "category": "female"
  },
  {
    "id": "tuide-jia",
    "name": "Jia",
    "group": "TUIDE",
    "category": "female"
  },
  {
    "id": "tuide-saki",
    "name": "Saki",
    "group": "TUIDE",
    "category": "female"
  },
  {
    "id": "tuide-seah",
    "name": "Seah",
    "group": "TUIDE",
    "category": "female"
  },
  {
    "id": "tuide-yi-hani",
    "name": "Yi Hani",
    "group": "TUIDE",
    "category": "female"
  },
  {
    "id": "babymonster-ruka",
    "name": "Ruka",
    "group": "BABYMONSTER",
    "category": "female"
  },
  {
    "id": "babymonster-pharita",
    "name": "Pharita",
    "group": "BABYMONSTER",
    "category": "female"
  },
  {
    "id": "babymonster-asa",
    "name": "Asa",
    "group": "BABYMONSTER",
    "category": "female"
  },
  {
    "id": "babymonster-ahyeon",
    "name": "Ahyeon",
    "group": "BABYMONSTER",
    "category": "female"
  },
  {
    "id": "babymonster-rami",
    "name": "Rami",
    "group": "BABYMONSTER",
    "category": "female"
  },
  {
    "id": "babymonster-rora",
    "name": "Rora",
    "group": "BABYMONSTER",
    "category": "female"
  },
  {
    "id": "babymonster-chiquita",
    "name": "Chiquita",
    "group": "BABYMONSTER",
    "category": "female"
  },
  {
    "id": "niziu-mako",
    "name": "Mako",
    "group": "NiziU",
    "category": "female"
  },
  {
    "id": "niziu-rio",
    "name": "Rio",
    "group": "NiziU",
    "category": "female"
  },
  {
    "id": "niziu-maya",
    "name": "Maya",
    "group": "NiziU",
    "category": "female"
  },
  {
    "id": "niziu-riku",
    "name": "Riku",
    "group": "NiziU",
    "category": "female"
  },
  {
    "id": "niziu-ayaka",
    "name": "Ayaka",
    "group": "NiziU",
    "category": "female"
  },
  {
    "id": "niziu-mayuka",
    "name": "Mayuka",
    "group": "NiziU",
    "category": "female"
  },
  {
    "id": "niziu-rima",
    "name": "Rima",
    "group": "NiziU",
    "category": "female"
  },
  {
    "id": "niziu-miihi",
    "name": "Miihi",
    "group": "NiziU",
    "category": "female"
  },
  {
    "id": "niziu-nina",
    "name": "Nina",
    "group": "NiziU",
    "category": "female"
  },
  {
    "id": "tws-shinyu",
    "name": "Shinyu",
    "group": "TWS",
    "category": "male"
  },
  {
    "id": "tws-dohoon",
    "name": "Dohoon",
    "group": "TWS",
    "category": "male"
  },
  {
    "id": "tws-youngjae",
    "name": "Youngjae",
    "group": "TWS",
    "category": "male"
  },
  {
    "id": "tws-hanjin",
    "name": "Hanjin",
    "group": "TWS",
    "category": "male"
  },
  {
    "id": "tws-jihoon",
    "name": "Jihoon",
    "group": "TWS",
    "category": "male"
  },
  {
    "id": "tws-kyungmin",
    "name": "Kyungmin",
    "group": "TWS",
    "category": "male"
  },
  {
    "id": "kard-j-seph",
    "name": "J.Seph",
    "group": "KARD",
    "category": "male"
  },
  {
    "id": "kard-bm",
    "name": "BM",
    "group": "KARD",
    "category": "male"
  },
  {
    "id": "kard-somin",
    "name": "Somin",
    "group": "KARD",
    "category": "female"
  },
  {
    "id": "kard-jiwoo",
    "name": "Jiwoo",
    "group": "KARD",
    "category": "female"
  },
  {
    "id": "solista-gray",
    "name": "GRAY",
    "group": "Solista",
    "category": "male"
  },
  {
    "id": "solista-jay-park",
    "name": "Jay Park",
    "group": "Solista",
    "category": "male"
  },
  {
    "id": "solista-lee-hi",
    "name": "Lee Hi",
    "group": "Solista",
    "category": "female"
  },
  {
    "id": "the-boyz-sangyeon",
    "name": "Sangyeon",
    "group": "THE BOYZ",
    "category": "male"
  },
  {
    "id": "the-boyz-jacob",
    "name": "Jacob",
    "group": "THE BOYZ",
    "category": "male"
  },
  {
    "id": "the-boyz-younghoon",
    "name": "Younghoon",
    "group": "THE BOYZ",
    "category": "male"
  },
  {
    "id": "the-boyz-hyunjae",
    "name": "Hyunjae",
    "group": "THE BOYZ",
    "category": "male"
  },
  {
    "id": "the-boyz-juyeon",
    "name": "Juyeon",
    "group": "THE BOYZ",
    "category": "male"
  },
  {
    "id": "the-boyz-kevin",
    "name": "Kevin",
    "group": "THE BOYZ",
    "category": "male"
  },
  {
    "id": "the-boyz-q",
    "name": "Q",
    "group": "THE BOYZ",
    "category": "male"
  },
  {
    "id": "the-boyz-sunwoo",
    "name": "Sunwoo",
    "group": "THE BOYZ",
    "category": "male"
  },
  {
    "id": "the-boyz-eric",
    "name": "Eric",
    "group": "THE BOYZ",
    "category": "male"
  },
  {
    "id": "solista-hwasa",
    "name": "Hwasa",
    "group": "Solista",
    "category": "female"
  }
];
