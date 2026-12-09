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
import { level10 } from './ch1/L10UntangleWeb';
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

/** Chapter metadata for the map and Spindle's chapter intros (2–3 lines each, skippable). */
export const chapters = [
  {
    id: 1,
    name: 'Thread',
    theme: 'Touch and drag',
    intro: [
      'Oh! A visitor in my net. I’m Spindle. I wove all of this.',
      'Every knot here is a riddle. Pull, push, poke: the thread will tell you.',
      'If a knot won’t give, don’t pull harder. Think sideways.',
    ],
  },
  {
    id: 2,
    name: 'Knot',
    theme: 'Read carefully',
    intro: [
      'You untied my first threads. Not bad at all.',
      'These knots are tied with words. Read every one, slowly.',
      'And look at everything. Even the corners. Even the very top.',
    ],
  },
  {
    id: 3,
    name: 'Machine',
    theme: 'The phone is the puzzle',
    intro: [
      'This part of my net is strung right through your phone.',
      'Tilt it, turn it, shake it. The machine is the puzzle now.',
      'No sensor? Don’t worry. Every knot also opens to touch alone.',
    ],
  },
  {
    id: 4,
    name: 'Illusion',
    theme: 'Time and illusion',
    intro: [
      'Shh. Here, nothing is quite what it seems.',
      'Some knots loosen only with patience. Some only for sharp eyes.',
    ],
  },
  {
    id: 5,
    name: 'The Net',
    theme: 'The game is the puzzle',
    intro: [
      'The heart of my net. You’ve come so far.',
      'Here the game itself is the trap: every button, every word.',
      'Find the last knot, and I’ll tell you a secret.',
    ],
  },
] as const;
