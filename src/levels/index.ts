import type { LevelDef } from '../engine/types';
import { level1 } from './ch1/L01SleepyOwl';
import { level2 } from './ch1/L02LostAnt';
import { level3 } from './ch1/L03DarkLantern';
import { level4 } from './ch1/L04StubbornRock';
import { level5 } from './ch1/L05Balloon';
import { level6 } from './ch1/L06GoneFishing';
import { level7 } from './ch1/L07ThirstyFlower';
import { level8 } from './ch1/L08Snowman';
import { level9 } from './ch1/L09CagedBird';
import { level10 } from './ch1/L10UntangleJaal';
import { level11 } from './ch2/L11BiggestNumber';
import { level12 } from './ch2/L12CountStars';
import { level13 } from './ch2/L13OddOneOut';
import { level14 } from './ch2/L14BirthdayCake';
import { level15 } from './ch2/L15GreenButton';
import { level16 } from './ch2/L16HiddenCat';
import { level17 } from './ch2/L17WhichGlass';
import { level18 } from './ch2/L18FeathersIron';
import { level19 } from './ch2/L19MakeSevenEven';
import { level20 } from './ch2/L20TightKnot';
import { level21 } from './ch3/L21ShyGhost';
import { level22 } from './ch3/L22LandPlane';
import { level23 } from './ch3/L23Twins';
import { level24 } from './ch3/L24Hourglass';
import { level25 } from './ch3/L25PourTea';
import { level26 } from './ch3/L26AppleTree';
import { level27 } from './ch3/L27Vampire';
import { level28 } from './ch3/L28BirthdayCandle';
import { level29 } from './ch3/L29SleepyRobot';
import { level30 } from './ch3/L30WakeCity';

/** Every implemented level, in play order. */
export const levels: LevelDef[] = [level1, level2, level3, level4, level5, level6, level7, level8, level9, level10,
  level11, level12, level13, level14, level15, level16, level17, level18, level19, level20,
  level21, level22, level23, level24, level25, level26, level27, level28, level29, level30,
];

export const availableLevelIds: number[] = levels.map((l) => l.id);

export function getLevel(id: number): LevelDef | undefined {
  return levels.find((l) => l.id === id);
}

/** Chapter metadata for the map and Makdi's chapter intros (2–3 lines each, skippable). */
export const chapters = [
  {
    id: 1,
    name: { en: 'Dhaaga', hi: 'धागा' },
    subtitle: { en: 'Thread', hi: 'धागा' },
    theme: { en: 'Touch and drag', hi: 'छुओ और खींचो' },
    intro: [
      { en: 'Oh! A visitor in my net. I’m Makdi. I wove all of this.', hi: 'अरे! मेरे जाल में कोई मेहमान। मैं मकड़ी हूँ। यह सब मैंने बुना है।' },
      { en: 'Every knot here is a riddle. Pull, push, poke: the thread will tell you.', hi: 'यहाँ हर गाँठ एक पहेली है। खींचो, धकेलो, छुओ: धागा ख़ुद बताएगा।' },
      { en: 'If a knot won’t give, don’t pull harder. Think sideways.', hi: 'अगर गाँठ न खुले, तो ज़ोर मत लगाओ। तिरछा सोचो।' },
    ],
  },
  {
    id: 2,
    name: { en: 'Gaanth', hi: 'गाँठ' },
    subtitle: { en: 'Knot', hi: 'गाँठ' },
    theme: { en: 'Read carefully', hi: 'ध्यान से पढ़ो' },
    intro: [
      { en: 'You untied my first threads. Not bad at all.', hi: 'तुमने मेरे पहले धागे खोल दिए। बिल्कुल बुरा नहीं।' },
      { en: 'These knots are tied with words. Read every one, slowly.', hi: 'ये गाँठें शब्दों से बंधी हैं। हर शब्द धीरे-धीरे पढ़ो।' },
      { en: 'And look at everything. Even the corners. Even the very top.', hi: 'और सब कुछ देखो। कोने भी। सबसे ऊपर भी।' },
    ],
  },
  {
    id: 3,
    name: { en: 'Yantra', hi: 'यंत्र' },
    subtitle: { en: 'Machine', hi: 'यंत्र' },
    theme: { en: 'The phone is the puzzle', hi: 'फ़ोन ही पहेली है' },
    intro: [
      { en: 'This part of my net is strung right through your phone.', hi: 'मेरे जाल का यह हिस्सा सीधे तुम्हारे फ़ोन से होकर गुज़रता है।' },
      { en: 'Tilt it, turn it, shake it. The machine is the puzzle now.', hi: 'झुकाओ, घुमाओ, हिलाओ। अब मशीन ही पहेली है।' },
      { en: 'No sensor? Don’t worry. Every knot also opens to touch alone.', hi: 'सेंसर नहीं है? चिंता मत करो। हर गाँठ सिर्फ़ छूने से भी खुलती है।' },
    ],
  },
  {
    id: 4,
    name: { en: 'Maya', hi: 'माया' },
    subtitle: { en: 'Illusion', hi: 'भ्रम' },
    theme: { en: 'Time and illusion', hi: 'समय और भ्रम' },
    intro: [
      { en: 'Shh. In Maya, nothing is quite what it seems.', hi: 'श्श। माया में कुछ भी वैसा नहीं जैसा दिखता है।' },
      { en: 'Some knots loosen only with patience. Some only for sharp eyes.', hi: 'कुछ गाँठें सिर्फ़ धैर्य से खुलती हैं। कुछ सिर्फ़ तेज़ नज़र से।' },
    ],
  },
  {
    id: 5,
    name: { en: 'Jaal', hi: 'जाल' },
    subtitle: { en: 'The Net', hi: 'जाल' },
    theme: { en: 'The game is the puzzle', hi: 'खेल ही पहेली है' },
    intro: [
      { en: 'The heart of my net. You’ve come so far.', hi: 'मेरे जाल का दिल। तुम बहुत दूर आ गए हो।' },
      { en: 'Here the game itself is the trap: every button, every word.', hi: 'यहाँ खेल ही फंदा है: हर बटन, हर शब्द।' },
      { en: 'Find the last knot, and I’ll tell you a secret.', hi: 'आख़िरी गाँठ ढूँढो, फिर मैं तुम्हें एक राज़ बताऊँगी।' },
    ],
  },
] as const;
