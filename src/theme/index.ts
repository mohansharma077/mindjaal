/**
 * MindJaal design system: "The Luminous Net".
 *
 * One night-ink world lit by golden thread. Everything on screen is built from
 * these tokens: layered glass surfaces over a deep gradient, gold for the one
 * thing you should do next, chapter hues for place, and springy motion.
 * Single source of truth for colour, type, depth, motion and spacing.
 */
export const colors = {
  // night
  inkDeep: '#070A16', // deepest background, behind gradients
  ink: '#0B0F1E', // app background
  indigo: '#161B33', // solid surfaces (dialogs, sheets)
  indigoHi: '#1F2547', // raised solid surfaces
  // glass surfaces (sit over the animated background)
  surface: 'rgba(23,28,56,0.72)',
  surfaceHi: 'rgba(34,40,78,0.82)',
  surfacePressed: 'rgba(44,51,96,0.9)',
  stroke: 'rgba(255,255,255,0.07)', // hairline borders
  strokeHi: 'rgba(255,255,255,0.14)', // top-light edge on raised cards
  // thread gold: primary action, progress, reward
  gold: '#F2C14E',
  goldHi: '#FFDD80',
  goldDeep: '#D9962E',
  goldSoft: 'rgba(242,193,78,0.35)',
  goldWash: 'rgba(242,193,78,0.12)',
  // accents
  rose: '#FF6B8B', // wrong taps, danger
  roseWash: 'rgba(255,107,139,0.14)',
  mint: '#5EE6C0', // success
  mintWash: 'rgba(94,230,192,0.14)',
  violet: '#A88BFF',
  teal: '#4ED8E0',
  // text
  mist: '#EDEAF6', // primary text
  mistDim: 'rgba(237,234,246,0.64)', // secondary text
  mistFaint: 'rgba(237,234,246,0.32)', // tertiary text, disabled
  line: 'rgba(237,234,246,0.12)', // dividers
  onGold: '#1A1405', // text and icons on gold
} as const;

export type ChapterId = 1 | 2 | 3 | 4 | 5;

/** Per-chapter hue: background tints, the card accent and a glow. */
export const chapterHues: Record<ChapterId, { top: string; bottom: string; glow: string; deep: string }> = {
  1: { top: '#2A1E2E', bottom: '#0B0F1E', glow: '#F2A94E', deep: '#5A3A1C' }, // warm gold dusk
  2: { top: '#231C44', bottom: '#0B0F1E', glow: '#A88BFF', deep: '#3A2C78' }, // violet
  3: { top: '#0F2A33', bottom: '#0B0F1E', glow: '#4ED8E0', deep: '#174A55' }, // teal
  4: { top: '#33162A', bottom: '#0B0F1E', glow: '#FF7FA8', deep: '#5E1F42' }, // deep rose
  5: { top: '#1A1A2C', bottom: '#07090F', glow: '#F2C14E', deep: '#3A3220' }, // midnight gold
};

/** CSS gradients (React Native's built-in `backgroundImage`, no native module needed). */
export const gradients = {
  gold: 'linear-gradient(135deg, #FFE38E 0%, #F2C14E 48%, #E0A03A 100%)',
  goldPressed: 'linear-gradient(135deg, #F5D272 0%, #E5B140 48%, #CC8D2C 100%)',
  surface: 'linear-gradient(165deg, rgba(41,48,92,0.86) 0%, rgba(20,24,50,0.86) 100%)',
  surfaceSoft: 'linear-gradient(165deg, rgba(34,40,78,0.7) 0%, rgba(18,22,44,0.7) 100%)',
  /** A card tinted by a chapter's hue. */
  chapter: (id: ChapterId) => `linear-gradient(150deg, ${chapterHues[id].deep} 0%, rgba(22,26,52,0.92) 62%, rgba(14,17,36,0.95) 100%)`,
  rose: 'linear-gradient(135deg, #FF8FA6 0%, #FF6B8B 55%, #E0476A 100%)',
} as const;

/** Depth: soft, low shadows (React Native's built-in `boxShadow`). */
export const shadows = {
  card: '0px 10px 30px rgba(2,4,12,0.45)',
  float: '0px 16px 44px rgba(2,4,12,0.6)',
  soft: '0px 4px 14px rgba(2,4,12,0.35)',
  gold: '0px 8px 26px rgba(242,193,78,0.38)',
  goldSoft: '0px 4px 16px rgba(242,193,78,0.22)',
  glow: (color: string, a = 0.35) => `0px 8px 28px ${hexA(color, a)}`,
} as const;

/** `#RRGGBB` + alpha → `rgba()`. */
export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export const fonts = {
  displayHeavy: 'Sora_800ExtraBold',
  display: 'Sora_700Bold',
  displaySemi: 'Sora_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

/** Spring used for all UI motion (stiffness ~300, damping ratio ~0.8). */
export const spring = {
  stiffness: 300,
  damping: 28, // ≈ 0.8 damping ratio for mass 1 (2*sqrt(300)*0.8 ≈ 27.7)
  mass: 1,
} as const;

/** Slower, bouncier spring for things arriving on screen. */
export const springSoft = { stiffness: 160, damping: 20, mass: 1 } as const;

/** Snappy spring for presses. */
export const springPress = { stiffness: 520, damping: 34, mass: 1 } as const;

/** Stagger between items entering a screen, in ms. */
export const stagger = 70;

export const space = { xxs: 2, xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { xs: 8, sm: 12, md: 16, lg: 24, xl: 30, pill: 999 } as const;

/** Content never grows wider than this on tablets and desktop. */
export const maxContentWidth = 560;

/** Absolute fill as a plain object (spreadable in StyleSheet.create). */
export const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;
