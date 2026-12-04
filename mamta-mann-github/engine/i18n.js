// Mamta Mann — multilingual voice script (English, Hindi, Bengali, Odia, Tamil).
// The 10 screening questions are conversational adaptations of the domains of the
// Edinburgh Postnatal Depression Scale (Cox, Holden & Sagovsky, Br J Psychiatry 1987;150:782-786).
// They are NOT the validated EPDS wording. Production deployments must use the licensed,
// validated EPDS translations; non-English text here is a draft pending native-speaker review.

export const LANGS = {
  en: { name: 'English', native: 'English', bcp47: 'en-IN', key: '1' },
  hi: { name: 'Hindi', native: 'हिन्दी', bcp47: 'hi-IN', key: '2' },
  bn: { name: 'Bengali', native: 'বাংলা', bcp47: 'bn-IN', key: '3' },
  or: { name: 'Odia', native: 'ଓଡ଼ିଆ', bcp47: 'or-IN', key: '4' },
  ta: { name: 'Tamil', native: 'தமிழ்', bcp47: 'ta-IN', key: '5' },
};
export const LANG_BY_KEY = Object.fromEntries(Object.entries(LANGS).map(([k, v]) => [v.key, k]));

export const LANG_MENU = {
  en: 'For English, press 1.',
  hi: 'हिन्दी के लिए 2 दबाएँ।',
  bn: 'বাংলার জন্য 3 টিপুন।',
  or: 'ଓଡ଼ିଆ ପାଇଁ 4 ଦବାନ୍ତୁ।',
  ta: 'தமிழுக்கு 5 ஐ அழுத்தவும்.',
};

// Spoken in English when a device has no voice for that language, so the menu is never silent.
export const LANG_MENU_EN = { en: 'For English, press 1.', hi: 'For Hindi, press 2.', bn: 'For Bengali, press 3.', or: 'For Odia, press 4.', ta: 'For Tamil, press 5.' };

// Domain metadata (English labels used in clinician dashboards). LOINC codes from the EPDS panel 71354-5.
export const QUESTIONS = [
  { id: 'q1', domain: 'Enjoyment (laughter)', set: 'less', loinc: '71344-6' },
  { id: 'q2', domain: 'Looking forward', set: 'less', loinc: '71345-3' },
  { id: 'q3', domain: 'Self-blame', set: 'blame', loinc: '71346-1', anxiety: true },
  { id: 'q4', domain: 'Worry / anxiety', set: 'freq', loinc: '71347-9', anxiety: true },
  { id: 'q5', domain: 'Fear / panic', set: 'freq', loinc: '71348-7', anxiety: true },
  { id: 'q6', domain: 'Not coping', set: 'cope', loinc: '71349-5' },
  { id: 'q7', domain: 'Sleep (unhappiness)', set: 'freq', loinc: '71350-3' },
  { id: 'q8', domain: 'Sadness', set: 'freq', loinc: '71351-1' },
  { id: 'q9', domain: 'Crying', set: 'cry', loinc: '71352-9' },
  { id: 'q10', domain: 'Thoughts of self-harm', set: 'harm', loinc: '71353-7', safety: true },
];

const S = {};

S.en = {
  greet: 'Namaste. This is Mamta Mann, the mother-care call from your health centre. I am calling for {name}.',
  identity: 'If you are {name}, press 1. If not, press 2.',
  cover: 'Thank you. This was a reminder about the baby\'s next vaccination. We will call again later. Have a good day.',
  pin: 'Please enter the 2-digit Mamta code you chose with your ASHA didi.',
  pin_wrong: 'That code did not match. Please try once more.',
  cantalk: 'Is this a good time to talk for 4 minutes? Press 1 for yes. Press 2 and I will call you at another time.',
  later: 'No problem. I will call you again tomorrow at the time you prefer. Take care.',
  privacy: 'Before we start: your answers stay private. Only your ASHA didi and your doctor can see them. If you cannot speak freely at any time, press 9 and I will end the call politely. Press 0 at any time to talk to a person. Press 1 to begin.',
  voice_consent: 'May I also take a few measurements of how your voice sounds, only to help your care? The recording is not saved. Press 1 for yes, 2 for no.',
  intro: 'I will ask 10 short questions about the last 7 days. There are no right or wrong answers.',
  q1: 'In the last 7 days, could you laugh and enjoy light moments the way you used to?',
  q2: 'Have you looked forward to things with pleasure, the way you used to?',
  q3: 'When something went wrong, did you blame yourself more than you should?',
  q4: 'Have you felt worried or anxious without a clear reason?',
  q5: 'Have you felt scared or panicky without a clear reason?',
  q6: 'Have things felt like too much for you to handle?',
  q7: 'Have you been so unhappy that it was hard to sleep, even when the baby was sleeping?',
  q8: 'Have you felt sad or miserable?',
  q9: 'Have you been so unhappy that you were crying?',
  q10: 'Has the thought of harming yourself come to your mind?',
  opt_less: ['Yes, as much as before', 'A little less', 'Much less', 'Not at all'],
  opt_blame: ['No, never', 'Not very often', 'Yes, sometimes', 'Yes, most of the time'],
  opt_freq: ['Not at all', 'Rarely', 'Sometimes', 'Most of the time'],
  opt_cope: ['No, I have managed well', 'Mostly managed', 'Sometimes not managing', 'Most of the time, not managing at all'],
  opt_cry: ['Never', 'Only occasionally', 'Quite often', 'Most of the time'],
  opt_harm: ['Never', 'Hardly ever', 'Sometimes', 'Quite often'],
  press: 'For {opt}, press {n}.',
  open_q: 'Is there anything else you would like to tell me about how you are feeling? Speak after the beep, or press hash to skip.',
  close_green: 'Thank you, {name}. It sounds like you are coping. Rest when the baby sleeps, and ask your family for help. I will call you again in 2 weeks.',
  close_amber: 'Thank you for sharing honestly. Many new mothers feel this way, and it gets better with support. Your ASHA didi {asha} will visit you this week. I will call again in 2 weeks.',
  close_red: 'Thank you for telling me. What you are feeling is real, and it is treatable. A counsellor will call you within 24 hours, and {asha} didi will visit within 2 days. If you feel worse, call 14416 at any time. It is free.',
  crisis: 'Thank you for telling me. You are not alone, and this is not your fault. I want you to be safe right now. I am connecting you to a trained counsellor at Tele-MANAS. Please stay on the line.',
  crisis_busy: 'The counsellor line is busy. A counsellor will call you back within 10 minutes, and I have informed {asha} didi. Press 1 to hear the support numbers again.',
  helplines: 'Tele-MANAS, 14416, free, day and night. Women helpline, 181. Emergency, 112.',
  connecting: 'Connecting you now.',
  safe_exit: 'Okay. This was a reminder about the baby\'s vaccination. Goodbye.',
  operator: 'Connecting you to a person from your health centre.',
  invalid: 'Sorry, please press a number from 1 to 4.',
  noinput: 'I did not hear anything. Let me repeat.',
  giveup: 'It seems this is not a good time. I will call again later, or your ASHA didi will visit. Take care.',
  withdraw: 'You have stopped these calls. Your data will be deleted within 7 days, except a small legal record. You can restart at any time through your ASHA didi.',
  resume: 'Welcome back, {name}. Let us continue from where we stopped.',
  dv: 'If anyone is hurting you, you can call 181, the women helpline, at any time. It is free and confidential.',
  confirm: 'I heard: {opt}. If that is right, press 1. Otherwise, answer again.',
  ack: ['Okay.', 'I understand.', 'Thank you.'],
};

S.hi = {
  greet: 'नमस्ते। मैं ममता मन हूँ, आपके स्वास्थ्य केंद्र की माँ-देखभाल कॉल। मैं {name} जी के लिए कॉल कर रही हूँ।',
  identity: 'अगर आप {name} हैं, तो 1 दबाएँ। अगर नहीं, तो 2 दबाएँ।',
  cover: 'धन्यवाद। यह बच्चे के अगले टीके की याद दिलाने के लिए कॉल थी। हम बाद में फिर कॉल करेंगे। आपका दिन शुभ हो।',
  pin: 'कृपया अपना 2 अंकों का ममता कोड डालें, जो आपने आशा दीदी के साथ चुना था।',
  pin_wrong: 'यह कोड मेल नहीं खाया। कृपया एक बार फिर कोशिश करें।',
  cantalk: 'क्या अभी 4 मिनट बात करना ठीक है? हाँ के लिए 1 दबाएँ। किसी और समय कॉल के लिए 2 दबाएँ।',
  later: 'कोई बात नहीं। मैं कल आपके पसंद के समय पर फिर कॉल करूँगी। अपना ध्यान रखिए।',
  privacy: 'शुरू करने से पहले: आपके जवाब निजी रहेंगे। इन्हें सिर्फ़ आपकी आशा दीदी और डॉक्टर देख सकते हैं। अगर किसी भी समय आप खुलकर बात न कर पाएँ, तो 9 दबाएँ, मैं विनम्रता से कॉल खत्म कर दूँगी। किसी इंसान से बात करने के लिए कभी भी 0 दबाएँ। शुरू करने के लिए 1 दबाएँ।',
  voice_consent: 'क्या मैं आपकी आवाज़ के कुछ माप भी ले सकती हूँ, सिर्फ़ आपकी देखभाल के लिए? रिकॉर्डिंग सेव नहीं होगी। हाँ के लिए 1, नहीं के लिए 2 दबाएँ।',
  intro: 'मैं पिछले 7 दिनों के बारे में 10 छोटे सवाल पूछूँगी। कोई जवाब सही या गलत नहीं है।',
  q1: 'पिछले 7 दिनों में, क्या आप पहले की तरह हँस पाईं और हल्के-फुल्के पलों का आनंद ले पाईं?',
  q2: 'क्या आप चीज़ों का पहले की तरह खुशी से इंतज़ार कर पाईं?',
  q3: 'जब कुछ गलत हुआ, तो क्या आपने ज़रूरत से ज़्यादा खुद को दोष दिया?',
  q4: 'क्या आप बिना किसी साफ़ वजह के चिंतित या परेशान महसूस करती रहीं?',
  q5: 'क्या आपको बिना किसी साफ़ वजह के डर या घबराहट हुई?',
  q6: 'क्या चीज़ें इतनी ज़्यादा लगीं कि आप उन्हें संभाल नहीं पा रहीं?',
  q7: 'क्या आप इतनी दुखी रहीं कि सोना मुश्किल हुआ, बच्चे के सोते समय भी?',
  q8: 'क्या आपने उदास या बहुत दुखी महसूस किया?',
  q9: 'क्या आप इतनी दुखी रहीं कि रोना आ गया?',
  q10: 'क्या आपके मन में खुद को नुकसान पहुँचाने का विचार आया?',
  opt_less: ['हाँ, पहले जितना', 'थोड़ा कम', 'काफ़ी कम', 'बिल्कुल नहीं'],
  opt_blame: ['नहीं, कभी नहीं', 'बहुत कम', 'हाँ, कभी-कभी', 'हाँ, ज़्यादातर समय'],
  opt_freq: ['बिल्कुल नहीं', 'बहुत कम', 'कभी-कभी', 'ज़्यादातर समय'],
  opt_cope: ['नहीं, मैंने अच्छे से संभाला', 'ज़्यादातर संभाल लिया', 'कभी-कभी नहीं संभाल पाई', 'ज़्यादातर समय बिल्कुल नहीं'],
  opt_cry: ['कभी नहीं', 'कभी-कभार', 'अक्सर', 'ज़्यादातर समय'],
  opt_harm: ['कभी नहीं', 'शायद ही कभी', 'कभी-कभी', 'काफ़ी बार'],
  press: '{opt} के लिए {n} दबाएँ।',
  open_q: 'क्या आप अपने मन की कोई और बात बताना चाहेंगी? बीप के बाद बोलिए, या छोड़ने के लिए हैश दबाएँ।',
  close_green: 'धन्यवाद, {name} जी। लगता है आप संभाल रही हैं। जब बच्चा सोए तब आराम करें, और परिवार से मदद माँगें। मैं 2 हफ़्ते बाद फिर कॉल करूँगी।',
  close_amber: 'ईमानदारी से बताने के लिए धन्यवाद। बहुत सी नई माँएँ ऐसा महसूस करती हैं, और सहारे से यह बेहतर होता है। आपकी आशा दीदी {asha} इस हफ़्ते आपसे मिलने आएँगी। मैं 2 हफ़्ते बाद फिर कॉल करूँगी।',
  close_red: 'बताने के लिए धन्यवाद। आप जो महसूस कर रही हैं वह असली है, और इसका इलाज है। 24 घंटे के अंदर एक काउंसलर आपको कॉल करेंगे, और {asha} दीदी 2 दिन में मिलने आएँगी। अगर तबीयत ज़्यादा खराब लगे, तो कभी भी 14416 पर मुफ़्त कॉल करें।',
  crisis: 'मुझे बताने के लिए धन्यवाद। आप अकेली नहीं हैं, और यह आपकी गलती नहीं है। मैं चाहती हूँ कि आप अभी सुरक्षित रहें। मैं आपको टेली-मानस के प्रशिक्षित काउंसलर से जोड़ रही हूँ। कृपया लाइन पर बनी रहें।',
  crisis_busy: 'काउंसलर की लाइन अभी व्यस्त है। 10 मिनट के अंदर एक काउंसलर आपको वापस कॉल करेंगे, और मैंने {asha} दीदी को बता दिया है। सहायता नंबर फिर से सुनने के लिए 1 दबाएँ।',
  helplines: 'टेली-मानस, 14416, मुफ़्त, दिन-रात। महिला हेल्पलाइन, 181। आपातकाल, 112।',
  connecting: 'अब जोड़ रही हूँ।',
  safe_exit: 'ठीक है। यह बच्चे के टीके की याद दिलाने की कॉल थी। नमस्ते।',
  operator: 'आपको स्वास्थ्य केंद्र के एक व्यक्ति से जोड़ रही हूँ।',
  invalid: 'माफ़ कीजिए, कृपया 1 से 4 के बीच कोई नंबर दबाएँ।',
  noinput: 'मुझे कुछ सुनाई नहीं दिया। मैं फिर से दोहराती हूँ।',
  giveup: 'लगता है अभी सही समय नहीं है। मैं बाद में फिर कॉल करूँगी, या आपकी आशा दीदी मिलने आएँगी। अपना ध्यान रखिए।',
  withdraw: 'आपने ये कॉल बंद कर दी हैं। आपका डेटा 7 दिनों में मिटा दिया जाएगा, सिर्फ़ एक छोटा कानूनी रिकॉर्ड रहेगा। आप अपनी आशा दीदी के ज़रिए कभी भी फिर से शुरू कर सकती हैं।',
  resume: 'फिर से स्वागत है, {name} जी। जहाँ रुके थे, वहीं से शुरू करते हैं।',
  dv: 'अगर कोई आपको चोट पहुँचा रहा है, तो आप कभी भी 181 महिला हेल्पलाइन पर कॉल कर सकती हैं। यह मुफ़्त और गोपनीय है।',
  confirm: 'मैंने सुना: {opt}। सही है तो 1 दबाएँ, नहीं तो फिर से जवाब दें।',
  ack: ['ठीक है।', 'समझ गई।', 'धन्यवाद।'],
};

S.bn = {
  greet: 'নমস্কার। আমি মমতা মন, আপনার স্বাস্থ্যকেন্দ্রের মা-যত্ন কল। আমি {name}-এর জন্য ফোন করছি।',
  identity: 'আপনি যদি {name} হন, 1 টিপুন। না হলে 2 টিপুন।',
  cover: 'ধন্যবাদ। এটি শিশুর পরের টিকার কথা মনে করিয়ে দেওয়ার কল ছিল। আমরা পরে আবার ফোন করব। আপনার দিন ভালো কাটুক।',
  pin: 'অনুগ্রহ করে আপনার 2 অঙ্কের মমতা কোডটি দিন, যেটা আপনি আশা দিদির সঙ্গে ঠিক করেছিলেন।',
  pin_wrong: 'কোডটি মেলেনি। অনুগ্রহ করে আর একবার চেষ্টা করুন।',
  cantalk: 'এখন কি 4 মিনিট কথা বলা যাবে? হ্যাঁ হলে 1 টিপুন। অন্য সময়ে ফোনের জন্য 2 টিপুন।',
  later: 'কোনো সমস্যা নেই। আমি কাল আপনার সুবিধামতো সময়ে আবার ফোন করব। ভালো থাকবেন।',
  privacy: 'শুরু করার আগে: আপনার উত্তর গোপন থাকবে। শুধু আপনার আশা দিদি আর ডাক্তার এগুলো দেখতে পারবেন। যদি কখনো খোলাখুলি কথা বলতে না পারেন, 9 টিপুন, আমি ভদ্রভাবে কল শেষ করব। যেকোনো সময় একজন মানুষের সঙ্গে কথা বলতে 0 টিপুন। শুরু করতে 1 টিপুন।',
  voice_consent: 'শুধু আপনার যত্নের জন্য, আমি কি আপনার কণ্ঠস্বরের কিছু মাপ নিতে পারি? রেকর্ডিং সংরক্ষণ করা হবে না। হ্যাঁ হলে 1, না হলে 2 টিপুন।',
  intro: 'আমি গত 7 দিন নিয়ে 10টি ছোট প্রশ্ন করব। কোনো উত্তর ঠিক বা ভুল নয়।',
  q1: 'গত 7 দিনে, আপনি কি আগের মতো হাসতে আর হালকা মুহূর্তগুলো উপভোগ করতে পেরেছেন?',
  q2: 'আপনি কি আগের মতো আনন্দ নিয়ে কোনো কিছুর অপেক্ষা করতে পেরেছেন?',
  q3: 'কিছু ভুল হলে, আপনি কি প্রয়োজনের চেয়ে বেশি নিজেকে দোষ দিয়েছেন?',
  q4: 'স্পষ্ট কোনো কারণ ছাড়াই কি আপনি দুশ্চিন্তা বা উদ্বেগ অনুভব করেছেন?',
  q5: 'স্পষ্ট কোনো কারণ ছাড়াই কি আপনি ভয় পেয়েছেন বা আতঙ্কিত হয়েছেন?',
  q6: 'সবকিছু কি এত বেশি মনে হয়েছে যে আপনি সামলাতে পারছেন না?',
  q7: 'আপনি কি এতটাই অসুখী ছিলেন যে ঘুমোতে কষ্ট হয়েছে, এমনকি শিশু ঘুমোলেও?',
  q8: 'আপনার কি মন খারাপ বা খুব কষ্ট লেগেছে?',
  q9: 'আপনি কি এতটাই অসুখী ছিলেন যে কান্না পেয়েছে?',
  q10: 'আপনার মনে কি নিজের ক্ষতি করার চিন্তা এসেছে?',
  opt_less: ['হ্যাঁ, আগের মতোই', 'একটু কম', 'অনেক কম', 'একেবারেই না'],
  opt_blame: ['না, কখনো না', 'খুব কম', 'হ্যাঁ, মাঝে মাঝে', 'হ্যাঁ, বেশিরভাগ সময়'],
  opt_freq: ['একেবারেই না', 'খুব কম', 'মাঝে মাঝে', 'বেশিরভাগ সময়'],
  opt_cope: ['না, ভালোভাবেই সামলেছি', 'বেশিরভাগটা সামলেছি', 'মাঝে মাঝে সামলাতে পারিনি', 'বেশিরভাগ সময় একেবারেই পারিনি'],
  opt_cry: ['কখনো না', 'কদাচিৎ', 'প্রায়ই', 'বেশিরভাগ সময়'],
  opt_harm: ['কখনো না', 'খুব কমই', 'মাঝে মাঝে', 'বেশ কয়েকবার'],
  press: '{opt} হলে {n} টিপুন।',
  open_q: 'আপনার মনের আর কোনো কথা কি বলতে চান? বিপের পরে বলুন, অথবা বাদ দিতে হ্যাশ টিপুন।',
  close_green: 'ধন্যবাদ, {name}। মনে হচ্ছে আপনি সামলে নিচ্ছেন। শিশু ঘুমোলে বিশ্রাম নিন, আর পরিবারের কাছে সাহায্য চান। আমি 2 সপ্তাহ পরে আবার ফোন করব।',
  close_amber: 'সৎভাবে জানানোর জন্য ধন্যবাদ। অনেক নতুন মা এমন অনুভব করেন, আর সাহায্য পেলে এটা ভালো হয়। আপনার আশা দিদি {asha} এই সপ্তাহে আপনার সঙ্গে দেখা করবেন। আমি 2 সপ্তাহ পরে আবার ফোন করব।',
  close_red: 'জানানোর জন্য ধন্যবাদ। আপনি যা অনুভব করছেন তা সত্যি, আর এর চিকিৎসা আছে। 24 ঘণ্টার মধ্যে একজন কাউন্সেলর আপনাকে ফোন করবেন, আর {asha} দিদি 2 দিনের মধ্যে দেখা করবেন। খারাপ লাগলে যেকোনো সময় বিনামূল্যে 14416-এ ফোন করুন।',
  crisis: 'আমাকে জানানোর জন্য ধন্যবাদ। আপনি একা নন, আর এটা আপনার দোষ নয়। আমি চাই আপনি এখন নিরাপদে থাকুন। আমি আপনাকে টেলি-মানসের একজন প্রশিক্ষিত কাউন্সেলরের সঙ্গে যুক্ত করছি। অনুগ্রহ করে লাইনে থাকুন।',
  crisis_busy: 'কাউন্সেলরের লাইন এখন ব্যস্ত। 10 মিনিটের মধ্যে একজন কাউন্সেলর আপনাকে ফোন করবেন, আর আমি {asha} দিদিকে জানিয়ে দিয়েছি। সাহায্যের নম্বরগুলো আবার শুনতে 1 টিপুন।',
  helplines: 'টেলি-মানস, 14416, বিনামূল্যে, দিনরাত। মহিলা হেল্পলাইন, 181। জরুরি, 112।',
  connecting: 'এখন যুক্ত করছি।',
  safe_exit: 'ঠিক আছে। এটি শিশুর টিকার কথা মনে করানোর কল ছিল। নমস্কার।',
  operator: 'আপনাকে স্বাস্থ্যকেন্দ্রের একজন মানুষের সঙ্গে যুক্ত করছি।',
  invalid: 'দুঃখিত, অনুগ্রহ করে 1 থেকে 4-এর মধ্যে একটি নম্বর টিপুন।',
  noinput: 'আমি কিছু শুনতে পাইনি। আবার বলছি।',
  giveup: 'মনে হচ্ছে এখন ঠিক সময় নয়। আমি পরে আবার ফোন করব, অথবা আপনার আশা দিদি দেখা করবেন। ভালো থাকবেন।',
  withdraw: 'আপনি এই কলগুলো বন্ধ করেছেন। আপনার তথ্য 7 দিনের মধ্যে মুছে ফেলা হবে, শুধু একটি ছোট আইনি রেকর্ড থাকবে। আশা দিদির মাধ্যমে যেকোনো সময় আবার শুরু করতে পারেন।',
  resume: 'আবার স্বাগত, {name}। যেখানে থেমেছিলাম, সেখান থেকে শুরু করি।',
  dv: 'কেউ যদি আপনাকে আঘাত করে, যেকোনো সময় 181 মহিলা হেল্পলাইনে ফোন করতে পারেন। এটা বিনামূল্যে এবং গোপন।',
  confirm: 'আমি শুনলাম: {opt}। ঠিক হলে 1 টিপুন, না হলে আবার উত্তর দিন।',
  ack: ['ঠিক আছে।', 'বুঝেছি।', 'ধন্যবাদ।'],
};

S.or = {
  greet: 'ନମସ୍କାର। ମୁଁ ମମତା ମନ, ଆପଣଙ୍କ ସ୍ୱାସ୍ଥ୍ୟ କେନ୍ଦ୍ରର ମା-ଯତ୍ନ କଲ୍। ମୁଁ {name}ଙ୍କ ପାଇଁ କଲ୍ କରୁଛି।',
  identity: 'ଆପଣ ଯଦି {name} ଅଟନ୍ତି, 1 ଦବାନ୍ତୁ। ନହେଲେ 2 ଦବାନ୍ତୁ।',
  cover: 'ଧନ୍ୟବାଦ। ଏହା ଶିଶୁର ପରବର୍ତ୍ତୀ ଟୀକା ବିଷୟରେ ମନେ ପକାଇବା ପାଇଁ କଲ୍ ଥିଲା। ଆମେ ପରେ ପୁଣି କଲ୍ କରିବୁ। ଆପଣଙ୍କ ଦିନ ଶୁଭ ହେଉ।',
  pin: 'ଦୟାକରି ଆପଣଙ୍କ 2 ଅଙ୍କର ମମତା କୋଡ୍ ଦିଅନ୍ତୁ, ଯାହା ଆପଣ ଆଶା ଦିଦିଙ୍କ ସହ ବାଛିଥିଲେ।',
  pin_wrong: 'କୋଡ୍ ମେଳ ଖାଇଲା ନାହିଁ। ଦୟାକରି ଆଉ ଥରେ ଚେଷ୍ଟା କରନ୍ତୁ।',
  cantalk: 'ଏବେ 4 ମିନିଟ୍ କଥା ହେବା ଠିକ୍ ଅଛି କି? ହଁ ପାଇଁ 1 ଦବାନ୍ତୁ। ଅନ୍ୟ ସମୟରେ କଲ୍ ପାଇଁ 2 ଦବାନ୍ତୁ।',
  later: 'କିଛି ଅସୁବିଧା ନାହିଁ। ମୁଁ କାଲି ଆପଣଙ୍କ ସୁବିଧା ସମୟରେ ପୁଣି କଲ୍ କରିବି। ନିଜର ଯତ୍ନ ନିଅନ୍ତୁ।',
  privacy: 'ଆରମ୍ଭ କରିବା ପୂର୍ବରୁ: ଆପଣଙ୍କ ଉତ୍ତର ଗୋପନ ରହିବ। କେବଳ ଆପଣଙ୍କ ଆଶା ଦିଦି ଓ ଡାକ୍ତର ଏହା ଦେଖିପାରିବେ। ଯଦି କୌଣସି ସମୟରେ ଖୋଲାଖୋଲି କଥା ହୋଇପାରୁନାହାନ୍ତି, 9 ଦବାନ୍ତୁ, ମୁଁ ଭଦ୍ରତାର ସହ କଲ୍ ଶେଷ କରିବି। ଜଣେ ମଣିଷଙ୍କ ସହ କଥା ହେବା ପାଇଁ ଯେକୌଣସି ସମୟରେ 0 ଦବାନ୍ତୁ। ଆରମ୍ଭ କରିବାକୁ 1 ଦବାନ୍ତୁ।',
  voice_consent: 'କେବଳ ଆପଣଙ୍କ ଯତ୍ନ ପାଇଁ, ମୁଁ କ\'ଣ ଆପଣଙ୍କ ସ୍ୱରର କିଛି ମାପ ନେଇପାରିବି? ରେକର୍ଡିଂ ସଞ୍ଚୟ ହେବ ନାହିଁ। ହଁ ପାଇଁ 1, ନା ପାଇଁ 2 ଦବାନ୍ତୁ।',
  intro: 'ମୁଁ ଗତ 7 ଦିନ ବିଷୟରେ 10ଟି ଛୋଟ ପ୍ରଶ୍ନ ପଚାରିବି। କୌଣସି ଉତ୍ତର ଠିକ୍ କିମ୍ବା ଭୁଲ୍ ନୁହେଁ।',
  q1: 'ଗତ 7 ଦିନରେ, ଆପଣ କ\'ଣ ଆଗ ପରି ହସି ପାରିଲେ ଓ ହାଲୁକା ମୁହୂର୍ତ୍ତଗୁଡ଼ିକ ଉପଭୋଗ କରିପାରିଲେ?',
  q2: 'ଆପଣ କ\'ଣ ଆଗ ପରି ଆନନ୍ଦର ସହ କୌଣସି ଜିନିଷକୁ ଅପେକ୍ଷା କରିପାରିଲେ?',
  q3: 'କିଛି ଭୁଲ୍ ହେଲେ, ଆପଣ କ\'ଣ ଦରକାରଠାରୁ ଅଧିକ ନିଜକୁ ଦୋଷ ଦେଲେ?',
  q4: 'କୌଣସି ସ୍ପଷ୍ଟ କାରଣ ବିନା ଆପଣ କ\'ଣ ଚିନ୍ତିତ କିମ୍ବା ବ୍ୟସ୍ତ ଅନୁଭବ କଲେ?',
  q5: 'କୌଣସି ସ୍ପଷ୍ଟ କାରଣ ବିନା ଆପଣଙ୍କୁ କ\'ଣ ଡର କିମ୍ବା ଆତଙ୍କ ଲାଗିଲା?',
  q6: 'ସବୁକିଛି କ\'ଣ ଏତେ ଅଧିକ ଲାଗିଲା ଯେ ଆପଣ ସମ୍ଭାଳି ପାରୁନଥିଲେ?',
  q7: 'ଆପଣ କ\'ଣ ଏତେ ଦୁଃଖୀ ଥିଲେ ଯେ ଶୋଇବା କଷ୍ଟକର ହେଲା, ଶିଶୁ ଶୋଇଥିବା ବେଳେ ମଧ୍ୟ?',
  q8: 'ଆପଣ କ\'ଣ ଉଦାସ କିମ୍ବା ବହୁତ ଦୁଃଖୀ ଅନୁଭବ କଲେ?',
  q9: 'ଆପଣ କ\'ଣ ଏତେ ଦୁଃଖୀ ଥିଲେ ଯେ କାନ୍ଦି ପକାଇଲେ?',
  q10: 'ଆପଣଙ୍କ ମନରେ କ\'ଣ ନିଜର କ୍ଷତି କରିବାର ଚିନ୍ତା ଆସିଛି?',
  opt_less: ['ହଁ, ଆଗ ପରି', 'ଟିକେ କମ୍', 'ବହୁତ କମ୍', 'ଆଦୌ ନୁହେଁ'],
  opt_blame: ['ନା, କେବେ ନୁହେଁ', 'ବହୁତ କମ୍', 'ହଁ, ବେଳେବେଳେ', 'ହଁ, ଅଧିକାଂଶ ସମୟ'],
  opt_freq: ['ଆଦୌ ନୁହେଁ', 'ବହୁତ କମ୍', 'ବେଳେବେଳେ', 'ଅଧିକାଂଶ ସମୟ'],
  opt_cope: ['ନା, ଭଲ ଭାବେ ସମ୍ଭାଳିଲି', 'ଅଧିକାଂଶ ସମ୍ଭାଳିଲି', 'ବେଳେବେଳେ ସମ୍ଭାଳି ପାରିଲି ନାହିଁ', 'ଅଧିକାଂଶ ସମୟ ଆଦୌ ପାରିଲି ନାହିଁ'],
  opt_cry: ['କେବେ ନୁହେଁ', 'କ୍ୱଚିତ୍', 'ପ୍ରାୟତଃ', 'ଅଧିକାଂଶ ସମୟ'],
  opt_harm: ['କେବେ ନୁହେଁ', 'ବହୁତ କମ୍', 'ବେଳେବେଳେ', 'ଅନେକ ଥର'],
  press: '{opt} ପାଇଁ {n} ଦବାନ୍ତୁ।',
  open_q: 'ଆପଣ ମନର ଆଉ କିଛି କଥା କହିବାକୁ ଚାହାନ୍ତି କି? ବିପ୍ ପରେ କୁହନ୍ତୁ, କିମ୍ବା ଛାଡ଼ିବାକୁ ହ୍ୟାସ୍ ଦବାନ୍ତୁ।',
  close_green: 'ଧନ୍ୟବାଦ, {name}। ଲାଗୁଛି ଆପଣ ସମ୍ଭାଳି ନେଉଛନ୍ତି। ଶିଶୁ ଶୋଇଲେ ବିଶ୍ରାମ ନିଅନ୍ତୁ, ଓ ପରିବାରଠାରୁ ସାହାଯ୍ୟ ମାଗନ୍ତୁ। ମୁଁ 2 ସପ୍ତାହ ପରେ ପୁଣି କଲ୍ କରିବି।',
  close_amber: 'ସଚ୍ଚୋଟ ଭାବେ କହିଥିବାରୁ ଧନ୍ୟବାଦ। ଅନେକ ନୂଆ ମା\' ଏପରି ଅନୁଭବ କରନ୍ତି, ଓ ସହାୟତା ପାଇଲେ ଏହା ଭଲ ହୁଏ। ଆପଣଙ୍କ ଆଶା ଦିଦି {asha} ଏହି ସପ୍ତାହରେ ଆପଣଙ୍କୁ ଦେଖା କରିବେ। ମୁଁ 2 ସପ୍ତାହ ପରେ ପୁଣି କଲ୍ କରିବି।',
  close_red: 'କହିଥିବାରୁ ଧନ୍ୟବାଦ। ଆପଣ ଯାହା ଅନୁଭବ କରୁଛନ୍ତି ତାହା ସତ, ଓ ଏହାର ଚିକିତ୍ସା ଅଛି। 24 ଘଣ୍ଟା ଭିତରେ ଜଣେ କାଉନସେଲର ଆପଣଙ୍କୁ କଲ୍ କରିବେ, ଓ {asha} ଦିଦି 2 ଦିନ ଭିତରେ ଦେଖା କରିବେ। ଖରାପ ଲାଗିଲେ ଯେକୌଣସି ସମୟରେ ମାଗଣାରେ 14416କୁ କଲ୍ କରନ୍ତୁ।',
  crisis: 'ମୋତେ କହିଥିବାରୁ ଧନ୍ୟବାଦ। ଆପଣ ଏକା ନୁହଁନ୍ତି, ଓ ଏହା ଆପଣଙ୍କ ଦୋଷ ନୁହେଁ। ମୁଁ ଚାହେଁ ଆପଣ ଏବେ ସୁରକ୍ଷିତ ରୁହନ୍ତୁ। ମୁଁ ଆପଣଙ୍କୁ ଟେଲି-ମାନସର ଜଣେ ପ୍ରଶିକ୍ଷିତ କାଉନସେଲରଙ୍କ ସହ ଯୋଡ଼ୁଛି। ଦୟାକରି ଲାଇନରେ ରୁହନ୍ତୁ।',
  crisis_busy: 'କାଉନସେଲରଙ୍କ ଲାଇନ ଏବେ ବ୍ୟସ୍ତ। 10 ମିନିଟ୍ ଭିତରେ ଜଣେ କାଉନସେଲର ଆପଣଙ୍କୁ ପୁଣି କଲ୍ କରିବେ, ଓ ମୁଁ {asha} ଦିଦିଙ୍କୁ ଜଣାଇ ଦେଇଛି। ସହାୟତା ନମ୍ବର ପୁଣି ଶୁଣିବାକୁ 1 ଦବାନ୍ତୁ।',
  helplines: 'ଟେଲି-ମାନସ, 14416, ମାଗଣା, ଦିନରାତି। ମହିଳା ହେଲ୍ପଲାଇନ, 181। ଜରୁରୀକାଳୀନ, 112।',
  connecting: 'ଏବେ ଯୋଡ଼ୁଛି।',
  safe_exit: 'ଠିକ୍ ଅଛି। ଏହା ଶିଶୁର ଟୀକା ବିଷୟରେ ମନେ ପକାଇବା କଲ୍ ଥିଲା। ନମସ୍କାର।',
  operator: 'ଆପଣଙ୍କୁ ସ୍ୱାସ୍ଥ୍ୟ କେନ୍ଦ୍ରର ଜଣେ ବ୍ୟକ୍ତିଙ୍କ ସହ ଯୋଡ଼ୁଛି।',
  invalid: 'କ୍ଷମା କରିବେ, ଦୟାକରି 1 ରୁ 4 ମଧ୍ୟରୁ ଗୋଟିଏ ନମ୍ବର ଦବାନ୍ତୁ।',
  noinput: 'ମୁଁ କିଛି ଶୁଣିପାରିଲି ନାହିଁ। ପୁଣି କହୁଛି।',
  giveup: 'ଲାଗୁଛି ଏବେ ଠିକ୍ ସମୟ ନୁହେଁ। ମୁଁ ପରେ ପୁଣି କଲ୍ କରିବି, କିମ୍ବା ଆପଣଙ୍କ ଆଶା ଦିଦି ଦେଖା କରିବେ। ନିଜର ଯତ୍ନ ନିଅନ୍ତୁ।',
  withdraw: 'ଆପଣ ଏହି କଲ୍ ବନ୍ଦ କରିଦେଲେ। ଆପଣଙ୍କ ତଥ୍ୟ 7 ଦିନ ଭିତରେ ଲିଭାଇ ଦିଆଯିବ, କେବଳ ଏକ ଛୋଟ ଆଇନଗତ ରେକର୍ଡ ରହିବ। ଆଶା ଦିଦିଙ୍କ ମାଧ୍ୟମରେ ଯେକୌଣସି ସମୟରେ ପୁଣି ଆରମ୍ଭ କରିପାରିବେ।',
  resume: 'ପୁଣି ସ୍ୱାଗତ, {name}। ଯେଉଁଠି ଅଟକିଥିଲୁ, ସେଠାରୁ ଆରମ୍ଭ କରିବା।',
  dv: 'କେହି ଯଦି ଆପଣଙ୍କୁ ଆଘାତ ଦେଉଛନ୍ତି, ଯେକୌଣସି ସମୟରେ 181 ମହିଳା ହେଲ୍ପଲାଇନକୁ କଲ୍ କରିପାରିବେ। ଏହା ମାଗଣା ଓ ଗୋପନୀୟ।',
  confirm: 'ମୁଁ ଶୁଣିଲି: {opt}। ଠିକ୍ ହେଲେ 1 ଦବାନ୍ତୁ, ନହେଲେ ପୁଣି ଉତ୍ତର ଦିଅନ୍ତୁ।',
  ack: ['ଠିକ୍ ଅଛି।', 'ବୁଝିଲି।', 'ଧନ୍ୟବାଦ।'],
};

S.ta = {
  greet: 'வணக்கம். நான் மமதா மன், உங்கள் சுகாதார நிலையத்தின் தாய்-நல அழைப்பு. நான் {name} அவர்களுக்காக அழைக்கிறேன்.',
  identity: 'நீங்கள் {name} என்றால், 1 ஐ அழுத்தவும். இல்லையென்றால், 2 ஐ அழுத்தவும்.',
  cover: 'நன்றி. இது குழந்தையின் அடுத்த தடுப்பூசியை நினைவூட்டும் அழைப்பு. நாங்கள் பிறகு மீண்டும் அழைப்போம். நல்ல நாளாக அமையட்டும்.',
  pin: 'தயவுசெய்து, ஆஷா அக்காவுடன் நீங்கள் தேர்ந்தெடுத்த 2 இலக்க மமதா குறியீட்டை அழுத்தவும்.',
  pin_wrong: 'குறியீடு பொருந்தவில்லை. தயவுசெய்து இன்னொரு முறை முயற்சிக்கவும்.',
  cantalk: 'இப்போது 4 நிமிடம் பேச முடியுமா? ஆம் என்றால் 1 ஐ அழுத்தவும். வேறு நேரத்தில் அழைக்க 2 ஐ அழுத்தவும்.',
  later: 'பரவாயில்லை. நாளை உங்களுக்கு வசதியான நேரத்தில் மீண்டும் அழைக்கிறேன். உங்களை கவனித்துக் கொள்ளுங்கள்.',
  privacy: 'தொடங்கும் முன்: உங்கள் பதில்கள் ரகசியமாக இருக்கும். உங்கள் ஆஷா அக்காவும் மருத்துவரும் மட்டுமே பார்க்க முடியும். எப்போதாவது சுதந்திரமாக பேச முடியவில்லை என்றால், 9 ஐ அழுத்தவும், நான் மரியாதையாக அழைப்பை முடிப்பேன். ஒரு நபரிடம் பேச எப்போது வேண்டுமானாலும் 0 ஐ அழுத்தவும். தொடங்க 1 ஐ அழுத்தவும்.',
  voice_consent: 'உங்கள் நலனுக்காக மட்டும், உங்கள் குரலின் சில அளவீடுகளை நான் எடுக்கலாமா? பதிவு சேமிக்கப்படாது. ஆம் என்றால் 1, இல்லை என்றால் 2 ஐ அழுத்தவும்.',
  intro: 'கடந்த 7 நாட்களைப் பற்றி 10 சிறிய கேள்விகள் கேட்பேன். சரியான அல்லது தவறான பதில் எதுவும் இல்லை.',
  q1: 'கடந்த 7 நாட்களில், முன்பு போல சிரிக்கவும் சிறிய மகிழ்ச்சியான தருணங்களை அனுபவிக்கவும் முடிந்ததா?',
  q2: 'முன்பு போல மகிழ்ச்சியுடன் விஷயங்களை எதிர்நோக்க முடிந்ததா?',
  q3: 'ஏதாவது தவறாகப் போனபோது, தேவைக்கு அதிகமாக உங்களையே குற்றம் சாட்டினீர்களா?',
  q4: 'தெளிவான காரணம் இல்லாமல் கவலையாகவோ பதற்றமாகவோ உணர்ந்தீர்களா?',
  q5: 'தெளிவான காரணம் இல்லாமல் பயமாகவோ பீதியாகவோ உணர்ந்தீர்களா?',
  q6: 'எல்லாமே சமாளிக்க முடியாத அளவுக்கு அதிகமாகத் தோன்றியதா?',
  q7: 'குழந்தை தூங்கும்போதும் தூங்க முடியாத அளவுக்கு மனவருத்தமாக இருந்தீர்களா?',
  q8: 'சோகமாகவோ மிகவும் துயரமாகவோ உணர்ந்தீர்களா?',
  q9: 'அழும் அளவுக்கு மனவருத்தமாக இருந்தீர்களா?',
  q10: 'உங்களுக்கே தீங்கு செய்துகொள்ளும் எண்ணம் உங்கள் மனதில் வந்ததா?',
  opt_less: ['ஆம், முன்பு போலவே', 'சற்று குறைவாக', 'மிகவும் குறைவாக', 'இல்லவே இல்லை'],
  opt_blame: ['இல்லை, ஒருபோதும் இல்லை', 'அரிதாக', 'ஆம், சில நேரங்களில்', 'ஆம், பெரும்பாலான நேரம்'],
  opt_freq: ['இல்லவே இல்லை', 'அரிதாக', 'சில நேரங்களில்', 'பெரும்பாலான நேரம்'],
  opt_cope: ['இல்லை, நன்றாக சமாளித்தேன்', 'பெரும்பாலும் சமாளித்தேன்', 'சில நேரங்களில் சமாளிக்க முடியவில்லை', 'பெரும்பாலான நேரம் சமாளிக்கவே முடியவில்லை'],
  opt_cry: ['ஒருபோதும் இல்லை', 'எப்போதாவது', 'அடிக்கடி', 'பெரும்பாலான நேரம்'],
  opt_harm: ['ஒருபோதும் இல்லை', 'அரிதாக', 'சில நேரங்களில்', 'பல முறை'],
  press: '{opt} என்றால் {n} ஐ அழுத்தவும்.',
  open_q: 'உங்கள் மனதில் உள்ள வேறு ஏதாவது சொல்ல விரும்புகிறீர்களா? பீப் ஒலிக்குப் பிறகு பேசுங்கள், அல்லது தவிர்க்க ஹாஷ் ஐ அழுத்தவும்.',
  close_green: 'நன்றி, {name}. நீங்கள் சமாளித்து வருகிறீர்கள் என்று தெரிகிறது. குழந்தை தூங்கும்போது ஓய்வெடுங்கள், குடும்பத்தினரிடம் உதவி கேளுங்கள். 2 வாரங்களில் மீண்டும் அழைக்கிறேன்.',
  close_amber: 'நேர்மையாகப் பகிர்ந்ததற்கு நன்றி. பல புதிய தாய்மார்கள் இப்படி உணர்கிறார்கள், ஆதரவுடன் இது சரியாகும். உங்கள் ஆஷா அக்கா {asha} இந்த வாரம் உங்களைச் சந்திப்பார். 2 வாரங்களில் மீண்டும் அழைக்கிறேன்.',
  close_red: 'சொன்னதற்கு நன்றி. நீங்கள் உணர்வது உண்மையானது, இதற்கு சிகிச்சை உள்ளது. 24 மணி நேரத்திற்குள் ஒரு ஆலோசகர் உங்களை அழைப்பார், {asha} அக்கா 2 நாட்களுக்குள் சந்திப்பார். மோசமாக உணர்ந்தால், எப்போது வேண்டுமானாலும் 14416 க்கு இலவசமாக அழைக்கவும்.',
  crisis: 'என்னிடம் சொன்னதற்கு நன்றி. நீங்கள் தனியாக இல்லை, இது உங்கள் தவறு அல்ல. நீங்கள் இப்போது பாதுகாப்பாக இருக்க வேண்டும் என்று விரும்புகிறேன். டெலி-மனஸ் பயிற்சி பெற்ற ஆலோசகருடன் உங்களை இணைக்கிறேன். தயவுசெய்து இணைப்பில் இருங்கள்.',
  crisis_busy: 'ஆலோசகர் இணைப்பு இப்போது பிஸியாக உள்ளது. 10 நிமிடங்களுக்குள் ஒரு ஆலோசகர் உங்களை திரும்ப அழைப்பார், {asha} அக்காவிடம் தெரிவித்துவிட்டேன். உதவி எண்களை மீண்டும் கேட்க 1 ஐ அழுத்தவும்.',
  helplines: 'டெலி-மனஸ், 14416, இலவசம், இரவும் பகலும். மகளிர் உதவி எண், 181. அவசரம், 112.',
  connecting: 'இப்போது இணைக்கிறேன்.',
  safe_exit: 'சரி. இது குழந்தையின் தடுப்பூசி நினைவூட்டல் அழைப்பு. வணக்கம்.',
  operator: 'உங்களை சுகாதார நிலையத்தைச் சேர்ந்த ஒருவருடன் இணைக்கிறேன்.',
  invalid: 'மன்னிக்கவும், 1 முதல் 4 வரை ஒரு எண்ணை அழுத்தவும்.',
  noinput: 'எனக்கு எதுவும் கேட்கவில்லை. மீண்டும் சொல்கிறேன்.',
  giveup: 'இப்போது சரியான நேரம் இல்லை என்று தெரிகிறது. பிறகு மீண்டும் அழைக்கிறேன், அல்லது உங்கள் ஆஷா அக்கா சந்திப்பார். உங்களை கவனித்துக் கொள்ளுங்கள்.',
  withdraw: 'இந்த அழைப்புகளை நிறுத்திவிட்டீர்கள். உங்கள் தரவு 7 நாட்களுக்குள் அழிக்கப்படும், ஒரு சிறிய சட்டப் பதிவு மட்டும் இருக்கும். ஆஷா அக்கா மூலம் எப்போது வேண்டுமானாலும் மீண்டும் தொடங்கலாம்.',
  resume: 'மீண்டும் வரவேற்கிறேன், {name}. நிறுத்திய இடத்திலிருந்து தொடரலாம்.',
  dv: 'யாராவது உங்களைத் துன்புறுத்தினால், எப்போது வேண்டுமானாலும் 181 மகளிர் உதவி எண்ணை அழைக்கலாம். இது இலவசம், ரகசியமானது.',
  confirm: 'நான் கேட்டது: {opt}. சரி என்றால் 1 ஐ அழுத்தவும், இல்லையென்றால் மீண்டும் பதிலளிக்கவும்.',
  ack: ['சரி.', 'புரிந்தது.', 'நன்றி.'],
};

export const STRINGS = S;

export function fmt(str, vars = {}) {
  return String(str).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`));
}

export function t(lang, key, vars) {
  const pack = S[lang] || S.en;
  const v = pack[key] ?? S.en[key];
  if (v === undefined) throw new Error(`missing string ${lang}.${key}`);
  return Array.isArray(v) ? v : fmt(v, vars);
}

export function options(lang, qIndex) {
  const set = QUESTIONS[qIndex].set;
  return t(lang, `opt_${set}`);
}

/** Full spoken prompt for a question: the question plus "For <option>, press <n>" lines. */
export function questionPrompt(lang, qIndex) {
  const q = t(lang, QUESTIONS[qIndex].id);
  const opts = options(lang, qIndex).map((o, i) => t(lang, 'press', { opt: o, n: i + 1 }));
  return [q, ...opts];
}

// Safety lexicon for the open "anything else?" answer (speech transcript or typed in assisted mode).
// Over-triggering is acceptable: every hit goes to a human. Latin-script terms use word boundaries.
export const LEXICON = {
  self_harm: [
    'kill myself', 'end my life', 'suicide', 'want to die', "don't want to live", 'dont want to live', 'harm myself', 'hurt myself', 'better off dead', 'no reason to live',
    'मर जाऊँ', 'मरना चाहती', 'जान दे', 'आत्महत्या', 'खुद को नुकसान', 'जीना नहीं', 'marna chahti', 'mar jaun', 'jaan de', 'khudkushi', 'atmahatya', 'jeena nahi',
    'মরে যেতে', 'আত্মহত্যা', 'বাঁচতে চাই না', 'নিজের ক্ষতি', 'মরতে চাই',
    'ମରିଯିବି', 'ଆତ୍ମହତ୍ୟା', 'ବଞ୍ଚିବାକୁ ଚାହେଁନି', 'ନିଜର କ୍ଷତି', 'ମରିବାକୁ ଚାହେଁ',
    'சாக வேண்டும்', 'தற்கொலை', 'வாழ விருப்பமில்லை', 'என்னை காயப்படுத்', 'செத்துவிட',
  ],
  harm_baby: [
    'hurt the baby', 'harm the baby', 'harm my baby', 'hurt my baby', 'baby would be better without me',
    'बच्चे को नुकसान', 'bacche ko nuksan', 'শিশুর ক্ষতি', 'ଶିଶୁର କ୍ଷତି', 'குழந்தைக்கு தீங்கு',
  ],
  psychosis: [
    'hearing voices', 'voices tell me', 'someone is controlling me', 'baby is not mine', 'they are watching me',
    'आवाज़ें सुनाई', 'awaaz sunai', 'আওয়াজ শুনতে', 'ସ୍ୱର ଶୁଣୁଛି', 'குரல்கள் கேட்கின்றன',
  ],
  violence: [
    'beats me', 'hits me', 'husband hits', 'husband beats', 'abuses me', 'violence',
    'मारता है', 'पीटता', 'maarta hai', 'peet-ta', 'pitai', 'মারধর', 'গায়ে হাত তোলে', 'ମାଡ଼ ମାରେ', 'அடிக்கிறார்', 'அடிக்கிறான்',
  ],
};

export function scanText(text) {
  const hits = {};
  if (!text) return hits;
  const lower = String(text).toLowerCase();
  for (const [cat, terms] of Object.entries(LEXICON)) {
    for (const term of terms) {
      const tl = term.toLowerCase();
      const latin = /^[\x00-\x7F]+$/.test(tl);
      const found = latin
        ? new RegExp(`(^|[^a-z])${tl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`).test(lower)
        : lower.includes(tl);
      if (found) (hits[cat] ||= []).push(term);
    }
  }
  return hits;
}

/** Match a spoken answer to one of the 4 options. Returns {index, confidence}. */
export function matchSpokenOption(lang, qIndex, transcript) {
  const said = String(transcript || '').toLowerCase().trim();
  if (!said) return { index: -1, confidence: 0 };
  const digit = said.match(/\b([1-4])\b/);
  if (digit) return { index: Number(digit[1]) - 1, confidence: 0.95 };
  const words = ['one', 'two', 'three', 'four'];
  const wi = words.findIndex((w) => new RegExp(`\\b${w}\\b`).test(said));
  if (wi >= 0) return { index: wi, confidence: 0.9 };
  const opts = [...options(lang, qIndex), ...(lang !== 'en' ? options('en', qIndex) : [])];
  let best = { index: -1, confidence: 0 };
  opts.forEach((o, i) => {
    const sim = similarity(said, o.toLowerCase());
    if (sim > best.confidence) best = { index: i % 4, confidence: sim };
  });
  return best;
}

function bigrams(s) {
  const out = new Map();
  const clean = s.replace(/[\s,.!?।]+/g, ' ');
  for (let i = 0; i < clean.length - 1; i++) {
    const g = clean.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
}

function similarity(a, b) {
  const A = bigrams(a), B = bigrams(b);
  let inter = 0, total = 0;
  for (const [g, n] of A) { inter += Math.min(n, B.get(g) || 0); total += n; }
  for (const [, n] of B) total += n;
  return total ? (2 * inter) / total : 0;
}
