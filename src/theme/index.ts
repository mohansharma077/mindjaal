/**
 * MindJaal visual identity: "The Luminous Net".
 * Single source of truth for colour, type, motion and spacing.
 */
export const colors = {
  ink: '#0B0F1E', // night ink background
  indigo: '#161B33', // surfaces
  indigoHi: '#1F2547', // raised surfaces
  gold: '#F2C14E', // thread gold, primary
  goldSoft: 'rgba(242,193,78,0.35)',
  rose: '#FF6B8B', // accent, wrong taps
  mint: '#5EE6C0', // success
  mist: '#EDEAF6', // text
  mistDim: 'rgba(237,234,246,0.62)',
  mistFaint: 'rgba(237,234,246,0.28)',
  line: 'rgba(237,234,246,0.12)',
} as const;

export type ChapterId = 1 | 2 | 3 | 4 | 5;

/** Ambient hue per chapter: a top and bottom tint layered over night ink. */
export const chapterHues: Record<ChapterId, { top: string; bottom: string; glow: string }> = {
  1: { top: '#2A1E2E', bottom: '#0B0F1E', glow: '#F2A94E' }, // warm gold dusk
  2: { top: '#231C44', bottom: '#0B0F1E', glow: '#A88BFF' }, // violet
  3: { top: '#0F2A33', bottom: '#0B0F1E', glow: '#4ED8E0' }, // teal
  4: { top: '#33162A', bottom: '#0B0F1E', glow: '#FF7FA8' }, // deep rose
  5: { top: '#1A1A2C', bottom: '#07090F', glow: '#F2C14E' }, // midnight gold
};

export const fonts = {
  display: 'Sora_700Bold',
  displaySemi: 'Sora_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  deva: 'NotoSansDevanagari_400Regular',
  devaSemi: 'NotoSansDevanagari_600SemiBold',
} as const;

/** Spring used for all UI motion (stiffness ~300, damping ratio ~0.8). */
export const spring = {
  stiffness: 300,
  damping: 28, // ≈ 0.8 damping ratio for mass 1 (2*sqrt(300)*0.8 ≈ 27.7)
  mass: 1,
} as const;

export const springSoft = { stiffness: 160, damping: 20, mass: 1 } as const;

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

/** Absolute fill as a plain object (spreadable in StyleSheet.create). */
export const fill = { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } as const;
