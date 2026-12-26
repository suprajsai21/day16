// The checks read English. This file turns dates, amounts and counts written in Hindi, Tamil, Telugu and Bengali into that form,
// and holds the words that say a bank has received the papers.

const INDIC = /[\u0900-\u097f\u0980-\u09ff\u0b80-\u0bff\u0c00-\u0c7f]/;
/** One spelling for letters that can be typed in more than one way. The dot below some Hindi and Bengali letters is often left out. */
export const even = (s: string) => s.normalize('NFC').replace(/[\u093c\u09bc\u200b-\u200d\ufeff]/g, '');
const START = '(?<![\\p{L}\\p{M}])', END = '(?![\\p{L}\\p{M}])', REST = '[\\p{L}\\p{M}]*', AFTER_NUMBER = '(?<=\\d[\\s-]{0,3})';
const words = (before: string, list: string, after: string) => new RegExp(`${before}(?:${even(list)})${after}`, 'gu');

/** The words may carry an ending, as in “in December”, so the rest of the word goes with them. “May” is too short for that: it also begins “we” and “daughter”. */
const SAME: [RegExp, string][] = [
  ...([
    ['January', 'जनवरी|ஜனவரி|జనవరి|জানুয়ারি|জানুয়ারী'], ['February', 'फरवरी|பிப்ரவரி|ఫిబ్రవరి|ফেব্রুয়ারি|ফেব্রুয়ারী'], ['March', 'मार्च|மார்ச்|మార్చి|মার্চ'], ['April', 'अप्रैल|ஏப்ரல்|ఏప్రిల్|এপ্রিল'],
    ['June', 'जून|ஜூன்|జూన్|জুন'], ['July', 'जुलाई|ஜூலை|జూలై|జులై|জুলাই'], ['August', 'अगस्त|ஆகஸ்ட்|ஆகஸ்டு|ఆగస్టు|ఆగస్ట్|আগস্ট|অগস্ট'], ['September', 'सितंबर|सितम्बर|செப்டம்பர்|சப்டம்பர்|సెప్టెంబర|సెప్టెంబరు|সেপ্টেম্বর'],
    ['October', 'अक्टूबर|अक्तूबर|அக்டோபர்|அக்டோபர்|అక్టోబర|అక్టోబరు|অক্টোবর'], ['November', 'नवंबर|नवम्बर|நவம்பர்|నవంబర|నవంబరు|নভেম্বর'], ['December', 'दिसंबर|दिसम्बर|டிசம்பர்|డిసెంబర|డిసెంబరు|ডিসেম্বর'],
  ] as const).map(([month, list]): [RegExp, string] => [words(START, list, REST), ` ${month} `]),
  [words(START, 'मई|மே|మే|মে', END), ' May '],
  [words(START, 'रु|रू|ரூ|రూ', `${END}\\.?`), ' Rs '],
  [words(AFTER_NUMBER, 'करोड़|கோடி|కోటి|కోట్ల|কোটি', REST), ' crore '],
  [words(AFTER_NUMBER, 'लाख|லட்ச|இலட்ச|లక్ష(?!్)|লাখ|লক্ষ(?!্)', REST), ' lakh '],
  [words(AFTER_NUMBER, 'हज़ार|ஆயிர|వేల|వేలు|వెయ్యి|হাজার', REST), ' thousand '],
  [words(AFTER_NUMBER, 'कार्य\\s?दिवस|कामकाजी\\s?दिन|வேலை\\s?நா|பணி\\s?நா|పని\\s?దిన|పని\\s?రోజు|কর্ম\\s?দিবস|কার্য\\s?দিবস', REST), ' working days '],
  [words(AFTER_NUMBER, 'दिन(?!ा)|दिवस|நாள்|நாட்|రోజు|దినా|দিন|দিবস', REST), ' days '],
  [words(AFTER_NUMBER, 'हफ्त|सप्ताह|வார|వార|সপ্তাহ', REST), ' weeks '],
  [words(AFTER_NUMBER, 'प्रतिशत|फ़ीसदी|சதவீத|சதவிகித|விழுக்காடு|శాతం|শতাংশ', REST), ' percent '],
  [words(START, 'पैराग्राफ|पैरा|अनुच्छेद|பாரா|பத்தி|పేరా|প্যারাগ্রাফ|প্যারা|অনুচ্ছেদ', `${END}(?=\\s*\\d)`), ' paragraph '],
  [words(START, 'पहले|முன்பு|முன்னர்|முன்|క్రితం|ముందు|আগে', END), ' ago '],
];
const MONTH = '(January|February|March|April|May|June|July|August|September|October|November|December)', MONTH_NAME = new RegExp(`^${MONTH}$`, 'i');

export function plain(text: string): string {
  if (!INDIC.test(text)) return text;
  let out = even(text).replace(/[०-९০-৯௦-௯౦-౯]/g, d => String((d.charCodeAt(0) & 15) - 6)).replace(/(?<=\d)(?:লা|রা|ঠা|ই|শে)(?![\p{L}\p{M}])/gu, '');
  for (const [from, to] of SAME) out = out.replace(from, to);
  // “2026 December 5” is the usual order in Tamil and Telugu.
  return out.replace(new RegExp(`(?<!\\d)(\\d{4})\\s+${MONTH}\\s+(\\d{1,2})(?!\\d)`, 'g'), '$3 $2 $1').replace(/ {2,}/g, ' ');
}

/** papers: names them. got: says the bank has them. asked: enough for a question about it. no: takes it back. owed: “has not paid”, which says nothing about the papers. */
interface Says { papers: RegExp; got: RegExp; asked: RegExp; no: RegExp; owed: RegExp; but: RegExp }
const says = (papers: string, got: string, asked: string, no: string, owed: string, but: string): Says => {
  const re = (s: string, flags = 'u') => new RegExp(even(s), flags);
  return { papers: re(papers), got: re(got), asked: re(asked), no: re(no), owed: re(owed, 'gu'), but: re(`[,;।!?\\n]|\\.\\s|${START}(?:${but})${END}`, 'u') };
};
const W = '[\\p{L}\\p{M}]', FEW = `(?:\\s+${W}+){0,3}`;

const LANGUAGES: Says[] = [
  says('कागज|दस्तावेज|डॉक्यूमेंट|डाक्यूमेंट|सब\\s?कुछ',
    `मिल (?:गए|गये|गई|गयी|गया|चुके|चुकी)${END}|मिले${END}|(?:प्राप्त|जमा|स्वीकार) (?:हुए|हुई|हो गए|हो गये|हो चुके|हैं|थे|किए|किये|कर लिए|कर लिये|कर दिए|कर दिये|कर दिया|करा दिए|करा दिये|करवा दिए|करवा दिये)${END}|(?:दे|सौंप|ले) (?:दिए|दिये|दिया|लिए|लिये|चुके|चुका|चुकी)${END}|${START}(?:दिए|दिये)${END}|सौंपे${END}|(?:पहुँच|पहुंच) (?:गए|गये)${END}|(?:बैंक|उन|उस)${W}*(?: के)? पास${END}.*${START}(?:हैं|थे|है)${END}`,
    'मिल|प्राप्त|जमा|दिए|दिये|सौंप|पास|पहुँच|पहुंच', `नही|${START}(?:न|मत|अगर|यदि|जब|कृपया|चाहिए|वापस|वापिस|भेज|सिवाय|अलावा|बाकी|मेरे पास)${END}|छोड़कर|अधूर|माँग|मांग|होंगे|होगा|होगी|${W}ेंगे${END}|${W}ेगा${END}`,
    `(?:पैसा|पैसे|भुगतान|रकम|राशि|जवाब|उत्तर)${FEW}?\\s+नही${W}*${FEW}`, 'लेकिन|मगर|परंतु|परन्तु|किंतु|किन्तु'),
  says('ஆவண|காகித|பத்திர|டாக்குமெ|எல்லாவற்ற',
    `கிடைத்த(?:ன|து)${END}|கிடைத்து\\s?விட்ட|கிடைத்துள்ள|பெற்ற(?:து|ோம்|ார்கள்|ார்)${END}|பெற்றுக்\\s?கொண்ட|பெற்றுள்ள|பெற்று\\s?விட்ட|பெறப்பட்ட(?:ன|து)${END}|(?:சமர்ப்பித்த|கொடுத்த|ஒப்படைத்த|தந்த)(?:ேன்|ோம்)${END}|(?:சமர்ப்பித்து|கொடுத்து|ஒப்படைத்து|தந்து)\\s?விட்ட|(?:சமர்ப்பித்து|கொடுத்து)ள்ள|சமர்ப்பிக்கப்பட்ட(?:ன|து)${END}|(?:வங்கியிடம்|அவர்களிடம்).*(?:உள்ளன|உள்ளது|இருக்கின்றன|இருக்கிறது)${END}`,
    'கிடை|பெற்|பெற|சமர்ப்பி|கொடு|ஒப்படை', `ல்லை${END}|வேண்டும்|வேண்டிய|கேட்ட|தயவு|தவிர|மீதி|மீதமுள்ள|திருப்பி|அனுப்பி|என்றால்|எனில்`,
    `(?:பணம்|பணத்தை|தொகை|பதில்)${FEW}?\\s+${W}*ல்லை${END}`, 'ஆனால்|ஆனாலும்|இருந்தாலும்|எனினும்'),
  says('పత్రా|పత్రం|కాగిత|దస్తావేజ|డాక్యుమెంట',
    `అందాయ|అందింది|అందుకుంది|అందుకున్నా|అందినట్|(?:సమర్పించా|ఇచ్చా|ఇచ్చేశా)(?:ను|ం|ము)${END}|(?:దాఖలు|జమ|సబ్మిట్) చేశా(?:ను|ం|ము)${END}|తీసుకుంది|తీసుకున్నారు|స్వీకరించింది|స్వీకరించారు|చేరాయి|(?:బ్యాంకు|బ్యాంక్|వారి)${W}* (?:దగ్గర|వద్ద).*ఉన్నాయి`,
    'అంద|సమర్పి|ఇచ్చ|దాఖలు|జమ|తీసుకు|స్వీకరి|చేరా', `లేదు${END}|లేవు${END}|ఒకవేళ|దయచేసి|ాలి${END}|అడిగ|కోరింది|తప్ప|మిగతా|మిగిలిన|తిరిగి|పంప`,
    `(?:డబ్బు|డబ్బులు|సొమ్ము|చెల్లింపు|జవాబు|సమాధానం)${FEW}?\\s+${W}*(?:లేదు|లేవు)${END}`, 'కానీ|కాని|అయినా|అయితే'),
  says('কাগজ|নথি|দলিল|ডকুমেন্ট|সব\\s?কিছু',
    `পেয়েছ|পেয়ে গ|জমা (?:দিয়েছ|দিলাম|করেছ|দেওয়া হয়েছ|হয়েছ|পড়েছ)|${START}দিয়েছি(?:লাম)?${END}|${START}দিলাম${END}|গ্রহণ করেছ|(?:ব্যাংকের|ব্যাঙ্কের|তাদের|ওদের) কাছে.*(?:আছে|ছিল|রয়েছে)`,
    'পেয়ে|পেল|পাও|জমা|দিয়ে|দিলা|গ্রহণ', `(?<!${START}(?:আপ|তি|উ|ই|যি))নি${END}|${START}(?:না|নেই|যদি|দয়া|অনুগ্রহ|হবে|ছাড়া|বাকি|ফেরত)${END}|চেয়ে|পাঠি|অসম্পূর্ণ`,
    `(?:টাকা|অর্থ|উত্তর|জবাব)${FEW}?\\s+${W}*(?:নি|না|নেই)${END}`, 'কিন্তু|তবে|তবুও|অথচ'),
  // Hindi typed in English letters. The English words in “asked” and “no” are for questions and answers.
  says('\\b(?:documents?|papers?|docs?|kaa?ga[zj]\\w*|sab ?kuch)\\b',
    '\\bmil (?:gaye|gaya|gayi|gae|chuke)\\b|\\b(?:jama|submit) (?:kiye|(?:kar|kara|karwa) (?:diye|diya|di))\\b|\\bde (?:diye|diya|di|chuke)\\b|\\ble liye\\b',
    '\\b(?:mil|mile|jama|submit(?:ted)?|de|diye|receive[ds]?|has|have|had|got|get|handed|gave|given?|confirm(?:ed)?|accept(?:ed)?)\\b',
    "\\b(?:nahi|nahin|nhi|agar|jab|karo|karein|karna|karne|chahiye|please|wapas|bhej|no|not|yet|still|more|if|once|until|except|missing)\\b|n't\\b",
    '\\b(?:pais[ae]|payment|jawab|reply)(?:\\s+\\w+){0,3}?\\s+(?:nahi|nahin|nhi)(?:\\s+\\w+){0,2}', 'lekin|magar|but'),
];

const SCRIPTS: Record<string, RegExp> = { English: /[a-z]/gi, Hindi: /[\u0900-\u097f]/g, Tamil: /[\u0b80-\u0bff]/g, Telugu: /[\u0c00-\u0c7f]/g, Bengali: /[\u0980-\u09ff]/g };
/** Whether a text is written in a language's own script. Names such as SBI may stay in English, so half is enough. */
export function isWrittenIn(language: string, text: string): boolean {
  const script = SCRIPTS[language];
  return !script || (text.match(script)?.length ?? 0) * 2 >= (text.match(/[\p{L}\p{M}]/gu)?.length ?? 0);
}

const SCRIPT: Record<string, string> = { English: 'Latin', Hindi: 'Devanagari', Tamil: 'Tamil', Telugu: 'Telugu', Bengali: 'Bengali' };
const notIn = (scripts: string[]) => new RegExp(`(?![${['Common', 'Inherited', 'Latin', ...scripts].map(s => `\\p{Script=${s}}`).join('')}])\\p{L}`, 'u');
const UNRELATED = notIn(Object.values(SCRIPT)), OTHER = Object.fromEntries(Object.entries(SCRIPT).map(([language, script]) => [language, notIn([script])]));
const wordsIn = (text: string): string[] => text.match(/[\p{L}\p{M}]+/gu) ?? [];

/** Whether a text holds letters that none of the five languages use. A model slips into Chinese or Japanese now and then. */
export const hasUnrelated = (text: string) => UNRELATED.test(text);
/** Words that do not belong in this language: another script, or an English word or month in a Hindi sentence. Names such as SBI, web addresses, “paragraph 286” and what stands in quotes or brackets may stay. */
export function strayWords(language: string, text: string): string[] {
  const other = OTHER[language];
  if (!other) return [];
  const loose = text.replace(/\([^()]*\)|“[^“”]*”|"[^"]*"/g, ' ').split(/\s+/).filter(token => !/[a-z\d][.@/][a-z\d]/i.test(token)).join(' ');
  const english = (w: string) => language !== 'English' && (/[a-z]{4}/.test(w) && !/[A-Z]|^para(?:graph)?s?$/.test(w) || MONTH_NAME.test(w));
  return [...new Set([...wordsIn(text).filter(w => UNRELATED.test(w)), ...wordsIn(loose).filter(w => other.test(w) || english(w))])];
}

/** True when one part of the sentence names the papers and says the bank has them, with nothing in it that takes that back. */
export function saysReceivedIn(quote: string): boolean {
  const q = even(quote).toLowerCase();
  return LANGUAGES.some(l => q.replace(l.owed, ' ').split(l.but).some(part => l.papers.test(part) && l.got.test(part) && !l.no.test(part)));
}
/** The same for a question the agent asked about the papers and a short answer to it, such as a date alone. */
export function answersReceived(question: string, answer: string): boolean {
  if (question.length > 1_000 || answer.length > 300) return false;
  const q = even(question).toLowerCase(), a = even(answer).toLowerCase();
  return a.split(/\s+/).length <= 12 && LANGUAGES.some(l => l.papers.test(q) && l.asked.test(q)) && !LANGUAGES.some(l => l.no.test(a));
}
