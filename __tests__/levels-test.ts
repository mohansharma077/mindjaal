import { countCrossings } from '../src/game/geometry';
import { chapters, levels } from '../src/levels';
import { isOddLevelNumber } from '../src/levels/ch2/L13OddOneOut';
import { cakePieces, cutAngleGap, topCutAngle } from '../src/levels/ch2/L14BirthdayCake';
import { spellsCat } from '../src/levels/ch2/L16HiddenCat';
import { arrival, firstGlass, GLASS_NODES } from '../src/levels/ch2/L17WhichGlass';
import { restingTilt } from '../src/levels/ch2/L18FeathersIron';
import { without, WORD } from '../src/levels/ch2/L19MakeSevenEven';
import { LOOP_MIN, LOOP_START, nextLoopLength, TAIL_LEN } from '../src/levels/ch2/L20TightKnot';
import { STAR_ANSWER } from '../src/levels/ch2/L12CountStars';
import { canStack } from '../src/levels/ch1/L08Snowman';
import { cutsCage } from '../src/levels/ch1/L09CagedBird';
import { EDGES, SOLUTION, START } from '../src/levels/ch1/L10UntangleWeb';

describe('level content', () => {
  it('has unique ids 1–30 in order, ten per chapter', () => {
    expect(levels.map((l) => l.id)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    levels.forEach((l) => expect(l.chapter).toBe(Math.ceil(l.id / 10)));
  });

  it('every chapter has a 2–3 line Spindle intro', () => {
    expect(chapters).toHaveLength(5);
    chapters.forEach((c) => {
      expect(c.intro.length).toBeGreaterThanOrEqual(2);
      expect(c.intro.length).toBeLessThanOrEqual(3);
      c.intro.forEach((line) => {
        expect(line.length).toBeGreaterThan(0);
      });
    });
  });

  it.each(levels.map((l) => [l.id, l] as const))('level %i follows the content rules', (_id, l) => {
    expect(l.title.length).toBeGreaterThan(0);
    expect(l.prompt.length).toBeGreaterThan(0);
    expect(l.hints).toHaveLength(3);
    expect(l.wrongLines.length).toBeGreaterThanOrEqual(3);
    expect(l.wrongLines.length).toBeLessThanOrEqual(5);
    expect(l.idle.length).toBeGreaterThan(10);
    expect(l.flourish.length).toBeGreaterThan(10);
    // tier 3 states the touch-only path or flags the level as visual-only
    expect(/touch only|visual-only/i.test(l.hints[2])).toBe(true);
    if (l.visualOnly) expect(l.hints[2]).toMatch(/visual-only/i);
  });
});

const DEVICE_CAPS = ['accelerometer', 'light', 'proximity', 'mic', 'lifecycle', 'charger', 'airplaneMode', 'darkMode', 'volumeKeys', 'orientation', 'screenshot', 'notifications'];

describe('accessibility rule', () => {
  it.each(levels.map((l) => [l.id, l] as const))('level %i offers a touch-only path if it needs a device feature', (_id, l) => {
    const needsDevice = l.capabilities.some((c) => DEVICE_CAPS.includes(c));
    if (needsDevice) expect(l.hints[2]).toMatch(/touch only/i);
  });
});

describe('level mechanics', () => {
  it('Snowman only stacks biggest to smallest', () => {
    expect(canStack(0, 0)).toBe(true);
    expect(canStack(0, 1)).toBe(false);
    expect(canStack(1, 1)).toBe(true);
    expect(canStack(1, 2)).toBe(false);
    expect(canStack(2, 2)).toBe(true);
  });

  it('Caged Bird needs the rectangle over the bars', () => {
    expect(cutsCage({ x: 130, y: 280, w: 60, h: 90 })).toBe(true);
    expect(cutsCage({ x: 10, y: 20, w: 60, h: 90 })).toBe(false); // in the sky
    expect(cutsCage({ x: 140, y: 280, w: 12, h: 90 })).toBe(false); // too narrow to cut 2 bars
  });

  it('Untangle the Web starts tangled and is solvable', () => {
    expect(countCrossings(START.map((p) => p[0]), START.map((p) => p[1]), EDGES)).toBeGreaterThan(5);
    expect(countCrossings(SOLUTION.map((p) => p[0]), SOLUTION.map((p) => p[1]), EDGES)).toBe(0);
  });
});

describe('chapter 2 mechanics', () => {
  it('Count the Stars counts the badge star too', () => {
    expect(STAR_ANSWER).toBe(8);
  });

  it('Odd One Out: the odd thing is the level number', () => {
    expect(isOddLevelNumber(13)).toBe(true);
    expect(isOddLevelNumber(12)).toBe(false);
  });

  it('Birthday Cake: two diameter cuts plus one layer cut make 8 pieces', () => {
    const a = topCutAngle(40, 270, 320, 270); // horizontal, through the centre
    const b = topCutAngle(180, 130, 180, 410); // vertical
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(cutAngleGap(a!, b!)).toBeCloseTo(Math.PI / 2);
    expect(topCutAngle(40, 170, 320, 170)).toBeNull(); // misses the centre
    expect(topCutAngle(150, 270, 210, 270)).toBeNull(); // too short
    expect(cakePieces(2, 1)).toBe(8);
    expect(cakePieces(3, 0)).toBe(6);
  });

  it('Hidden Cat: only C, A, T in order spell it', () => {
    const w = 'LOCATION';
    expect(spellsCat(w, [2, 3, 4])).toBe(true);
    expect(spellsCat(w, [2, 3])).toBe(false);
    expect(spellsCat(w, [0, 1, 2])).toBe(false);
  });

  it('Which Glass: water reaches glass C first', () => {
    expect(firstGlass()).toBe(2);
    const t = arrival();
    const times = GLASS_NODES.map((n) => t[n]);
    expect(times[2]).toBeLessThan(times[0]);
    expect(times[2]).toBeLessThan(Number.isFinite(times[1]) ? times[1] : Infinity);
  });

  it('Feathers or Iron: equal weights rest level', () => {
    expect(restingTilt(1, 1)).toBe(0);
    expect(restingTilt(1, 2)).toBeGreaterThan(0);
  });

  it('Make Seven Even: removing the S leaves EVEN', () => {
    expect(without(WORD, 0)).toBe('EVEN');
    expect(without(WORD, 1)).toBe('SVEN');
  });

  it('Tight Knot: pulling tightens, pushing the ends in loosens', () => {
    const far = 2 * TAIL_LEN; // fully stretched
    expect(nextLoopLength(LOOP_START, far, [200, 200], 0.1)).toBeLessThan(LOOP_START);
    expect(nextLoopLength(LOOP_START, 60, [40, 40], 0.1)).toBeGreaterThan(LOOP_START);
    expect(nextLoopLength(LOOP_START, 60, [200, 40], 0.1)).toBe(LOOP_START); // one end only
    expect(nextLoopLength(LOOP_MIN, far, [200, 200], 1)).toBe(LOOP_MIN); // never below the knot
  });
});

describe('English-only content', () => {
  // MindJaal is an English-only international brand: no other scripts in player-facing text
  const nonLatin = /[^\u0000-\u024F\u2000-\u206F\u2190-\u21FF\u2026\u00B7\u2022\u2192]/;
  it('levels and chapters contain only English text', () => {
    levels.forEach((l) => {
      [l.title, l.prompt, ...l.hints, ...l.wrongLines].forEach((s) => expect(s).not.toMatch(nonLatin));
    });
    chapters.forEach((c) => [c.name, c.theme, ...c.intro].forEach((s) => expect(s).not.toMatch(nonLatin)));
  });
});
