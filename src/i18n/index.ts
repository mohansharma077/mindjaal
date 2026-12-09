import { useGame, type Language } from '../state/store';

export type Localized = { en: string; hi: string };

const ui = {
  continue: { en: 'Continue', hi: 'जारी रखें' },
  start: { en: 'Begin', hi: 'शुरू करें' },
  levelMap: { en: 'The Net', hi: 'जाल' },
  settings: { en: 'Settings', hi: 'सेटिंग्स' },
  dailyTrap: { en: 'Daily Trap', hi: 'आज का फंदा' },
  dailySolved: { en: 'Solved today. Back tomorrow.', hi: 'आज हल हो गया। कल फिर आइए।' },
  dailyPlay: { en: 'A fresh knot awaits', hi: 'एक नई गाँठ इंतज़ार में है' },
  streak: { en: 'day streak', hi: 'दिन लगातार' },
  dhaage: { en: 'Dhaage', hi: 'धागे' },
  level: { en: 'Level', hi: 'स्तर' },
  chapter: { en: 'Chapter', hi: 'अध्याय' },
  locked: { en: 'Solve 7 knots in the previous chapter to open', hi: 'खोलने के लिए पिछले अध्याय की 7 गाँठें सुलझाएँ' },
  comingSoon: { en: 'Still being woven…', hi: 'अभी बुना जा रहा है…' },
  solved: { en: 'Solved', hi: 'सुलझ गया' },
  triesOne: { en: 'Solved on the first try', hi: 'पहली ही बार में सुलझा' },
  tries: { en: 'Solved in {n} tries', hi: '{n} कोशिशों में सुलझा' },
  earned: { en: '+{n} Dhaage', hi: '+{n} धागे' },
  next: { en: 'Next', hi: 'अगला' },
  share: { en: 'Share', hi: 'साझा करें' },
  map: { en: 'Map', hi: 'नक्शा' },
  hints: { en: 'Hints', hi: 'संकेत' },
  hintTier1: { en: 'A nudge', hi: 'हल्का इशारा' },
  hintTier2: { en: 'A strong hint', hi: 'पक्का संकेत' },
  hintTier3: { en: 'The answer', hi: 'उत्तर' },
  reveal: { en: 'Reveal', hi: 'देखें' },
  notEnough: { en: 'Not enough Dhaage. Solve knots to earn more.', hi: 'धागे कम हैं। और पाने के लिए गाँठें सुलझाएँ।' },
  unlockPrev: { en: 'Reveal the previous hint first', hi: 'पहले पिछला संकेत देखें' },
  close: { en: 'Close', hi: 'बंद करें' },
  paused: { en: 'Paused', hi: 'रुका हुआ' },
  resume: { en: 'Resume', hi: 'जारी रखें' },
  restart: { en: 'Restart level', hi: 'स्तर फिर से' },
  home: { en: 'Home', hi: 'होम' },
  sound: { en: 'Sound effects', hi: 'ध्वनि प्रभाव' },
  music: { en: 'Music', hi: 'संगीत' },
  hapticsLabel: { en: 'Haptics', hi: 'कंपन' },
  reducedMotion: { en: 'Reduced motion', hi: 'कम गति' },
  language: { en: 'Language', hi: 'भाषा' },
  playerName: { en: 'Your name', hi: 'आपका नाम' },
  playerNamePlaceholder: { en: 'Wanderer', hi: 'पथिक' },
  resetProgress: { en: 'Reset progress', hi: 'प्रगति मिटाएँ' },
  resetConfirmTitle: { en: 'Untie everything?', hi: 'सब कुछ खोल दें?' },
  resetConfirmBody: {
    en: 'All solved knots, hints and Dhaage will be lost. This cannot be undone.',
    hi: 'सभी सुलझी गाँठें, संकेत और धागे मिट जाएँगे। यह वापस नहीं होगा।',
  },
  cancel: { en: 'Cancel', hi: 'रद्द करें' },
  reset: { en: 'Reset', hi: 'मिटाएँ' },
  wrongCounter: { en: 'Missteps', hi: 'चूकें' },
  tapToSkip: { en: 'Tap to skip', hi: 'छोड़ने के लिए टैप करें' },
  back: { en: 'Back', hi: 'वापस' },
  mute: { en: 'Mute', hi: 'आवाज़ बंद' },
  unmute: { en: 'Unmute', hi: 'आवाज़ चालू' },
  pause: { en: 'Pause', hi: 'रोकें' },
  hint: { en: 'Hint', hi: 'संकेत' },
  shareText: {
    en: 'I untangled "{title}" in MindJaal in {n} {tries}. Can you escape the net?',
    hi: 'मैंने MindJaal में "{title}" {n} कोशिशों में सुलझाया। क्या आप जाल से निकल पाएँगे?',
  },
  tryWord: { en: 'try', hi: 'कोशिश' },
  triesWord: { en: 'tries', hi: 'कोशिशें' },
  allCaughtUp: { en: 'All knots so far are untied. More are being woven.', hi: 'अब तक की सभी गाँठें सुलझ गईं। और बुनी जा रही हैं।' },
  star: { en: 'star', hi: 'तारा' },
  skip: { en: 'Skip', hi: 'छोड़ें' },
  statusPlane: { en: 'Airplane mode icon', hi: 'हवाई जहाज़ मोड आइकन' },
  statusBattery: { en: 'Battery icon', hi: 'बैटरी आइकन' },
  statusDragHint: { en: 'Can be dragged into the scene', hi: 'इसे दृश्य में खींचा जा सकता है' },
  micAskTitle: { en: 'May I listen?', hi: 'क्या मैं सुन सकती हूँ?' },
  micAskBody: {
    en: 'This candle listens for your breath. I only measure how loud it is, right here on your phone. Nothing is recorded or sent anywhere.',
    hi: 'यह मोमबत्ती तुम्हारी साँस सुनती है। मैं सिर्फ़ आवाज़ कितनी तेज़ है, यह तुम्हारे फ़ोन पर ही मापती हूँ। कुछ भी रिकॉर्ड या कहीं भेजा नहीं जाता।',
  },
  micAllow: { en: 'Allow microphone', hi: 'माइक्रोफ़ोन चालू करें' },
  micNotNow: { en: 'Not now', hi: 'अभी नहीं' },
  micDenied: {
    en: 'No microphone? No problem. There is another way to put out a flame.',
    hi: 'माइक्रोफ़ोन नहीं? कोई बात नहीं। लौ बुझाने का एक और तरीका है।',
  },
  tapToContinue: { en: 'Tap to continue', hi: 'आगे बढ़ने के लिए टैप करें' },
  chapterIntroCta: { en: 'Into the knot', hi: 'गाँठ में चलें' },
  mapRecenter: { en: 'Find my knot', hi: 'मेरी गाँठ' },
  mapHelp: { en: 'Drag to explore. Pinch to zoom.', hi: 'घुमाने के लिए खींचें, ज़ूम के लिए चुटकी।' },
} satisfies Record<string, Localized>;

export type UiKey = keyof typeof ui;

export function translate(lang: Language, key: UiKey, vars?: Record<string, string | number>): string {
  let s = ui[key][lang] ?? ui[key].en;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

export function pick(lang: Language, text: Localized): string {
  return text[lang] || text.en;
}

export function useT() {
  const lang = useGame((s) => s.settings.language);
  return {
    lang,
    t: (key: UiKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    pick: (text: Localized) => pick(lang, text),
  };
}
