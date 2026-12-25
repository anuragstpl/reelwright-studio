// Languages: from what someone types in the brief ("Hindi", "español", "en-GB") to a
// language code, and from a voice's language tag to a readable name.

const NAMES = {
  en: ['english'], hi: ['hindi', 'हिन्दी', 'हिंदी', 'hinglish'], es: ['spanish', 'español', 'espanol', 'castilian'],
  fr: ['french', 'français', 'francais'], de: ['german', 'deutsch'], pt: ['portuguese', 'português', 'portugues'],
  it: ['italian', 'italiano'], id: ['indonesian', 'bahasa indonesia', 'bahasa'], ms: ['malay', 'bahasa melayu', 'melayu'],
  ja: ['japanese', '日本語'], ko: ['korean', '한국어'], zh: ['chinese', 'mandarin', '中文', '普通话'], yue: ['cantonese', '粵語'],
  ar: ['arabic', 'العربية'], ru: ['russian', 'русский'], bn: ['bengali', 'bangla', 'বাংলা'], ta: ['tamil', 'தமிழ்'],
  te: ['telugu', 'తెలుగు'], mr: ['marathi', 'मराठी'], gu: ['gujarati', 'ગુજરાતી'], kn: ['kannada', 'ಕನ್ನಡ'],
  ml: ['malayalam', 'മലയാളം'], pa: ['punjabi', 'panjabi', 'ਪੰਜਾਬੀ'], ur: ['urdu', 'اردو'], or: ['odia', 'oriya'],
  as: ['assamese'], ne: ['nepali', 'नेपाली'], si: ['sinhala', 'sinhalese'], tr: ['turkish', 'türkçe'],
  vi: ['vietnamese', 'tiếng việt'], th: ['thai', 'ไทย'], fil: ['filipino', 'tagalog'], nl: ['dutch', 'nederlands'],
  pl: ['polish', 'polski'], sv: ['swedish', 'svenska'], nb: ['norwegian', 'norsk', 'bokmål'], da: ['danish', 'dansk'],
  fi: ['finnish', 'suomi'], el: ['greek', 'ελληνικά'], he: ['hebrew', 'עברית'], uk: ['ukrainian', 'українська'],
  cs: ['czech', 'čeština'], ro: ['romanian', 'română'], hu: ['hungarian', 'magyar'], fa: ['persian', 'farsi', 'فارسی'],
  sw: ['swahili', 'kiswahili'], af: ['afrikaans'], bg: ['bulgarian'], hr: ['croatian'], sr: ['serbian'], sk: ['slovak'],
  sl: ['slovenian'], lt: ['lithuanian'], lv: ['latvian'], et: ['estonian'], ca: ['catalan'], km: ['khmer'], lo: ['lao'],
  my: ['burmese', 'myanmar'], am: ['amharic'], zu: ['zulu'], ha: ['hausa'], yo: ['yoruba'], ig: ['igbo'], so: ['somali'],
};
// A few codes that go by more than one spelling.
const SAME = { cmn: 'zh', tl: 'fil', no: 'nb', nn: 'nb', iw: 'he', in: 'id' };

/** The language part of a tag, lower case: "hi-IN" → "hi", "en_US" → "en", "cmn" → "zh". */
export function baseOf(tag) {
  const b = String(tag || '').trim().toLowerCase().split(/[-_]/)[0];
  return SAME[b] || b;
}

/** Best guess at the language code for what the brief says, or '' when it cannot tell. */
export function languageCode(text) {
  const t = String(text || '').trim().toLowerCase();
  if (!t) return '';
  for (const [code, names] of Object.entries(NAMES)) if (names.includes(t)) return code;
  if (/^[a-z]{2,3}([-_][a-z0-9]{2,8})*$/.test(t) && (NAMES[baseOf(t)] || t.length <= 3 || /[-_]/.test(t))) return baseOf(t);
  // "Hindi (India)", "simple English", "Hindi and English": the first language named wins.
  let best = null;
  for (const [code, names] of Object.entries(NAMES)) {
    for (const name of names) {
      const at = t.indexOf(name);
      if (at >= 0 && (best === null || at < best.at)) best = { at, code };
    }
  }
  return best ? best.code : '';
}

let display = null;
/** "hi-IN" → "Hindi (India)". Falls back to the tag itself. */
export function languageName(tag) {
  const clean = String(tag || '').trim().replace(/_/g, '-');
  if (!clean) return 'Any language';
  try {
    display = display || new Intl.DisplayNames(['en'], { type: 'language' });
    const name = display.of(clean);
    if (name && name.toLowerCase() !== clean.toLowerCase()) return name;
  } catch (_) { /* not a tag the browser knows */ }
  const b = baseOf(clean);
  const known = NAMES[b] && NAMES[b][0];
  return known ? known[0].toUpperCase() + known.slice(1) + (clean.includes('-') ? ` (${clean.split('-').slice(1).join('-').toUpperCase()})` : '') : clean;
}

/** A short line to listen to when there is no script yet. */
const LINES = {
  en: 'This is how your story will sound.', hi: 'आपकी कहानी कुछ इस तरह सुनाई देगी।', es: 'Así sonará tu historia.',
  fr: 'Voici comment votre histoire sonnera.', de: 'So wird deine Geschichte klingen.', pt: 'É assim que a sua história vai soar.',
  it: 'Ecco come suonerà la tua storia.', id: 'Beginilah cerita Anda akan terdengar.',
};
export const sampleLine = (tag) => LINES[baseOf(tag)] || '';
