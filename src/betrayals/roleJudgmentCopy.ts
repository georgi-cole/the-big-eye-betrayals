import type { RoleAdvice } from './roleJudgment.ts'
import type { RoleStrategyId } from './roleStrategyRules.ts'

type Line = readonly [en: string, bg: string]

const evidence: Record<RoleAdvice['reason'], Line> = {
  ally: [
    'I want to give {subject} the benefit of the doubt.',
    'Искам да дам на {subject} шанс, преди да се усъмня.',
  ],
  broken: [
    "I've seen you make a promise and then walk away from it.",
    'Виждал съм как даваш дума, а после се отмяташ.',
  ],
  guarded: [
    "You trusted me with this, and I'll keep it between us.",
    'Довери ми се за това и ще го запазя между нас.',
  ],
  protected: [
    'As far as I know, {subject} already has protection.',
    'Доколкото знам, {subject} вече е под защита.',
  ],
  exposed: [
    'I think someone could come for {subject} tonight.',
    'Мисля, че тази нощ някой може да посегне на {subject}.',
  ],
  witness: [
    "I've heard something concrete about {subject} that we can check.",
    'Чух нещо конкретно за {subject}, което можем да проверим.',
  ],
  case: [
    'There are still questions about {subject} that nobody has answered.',
    'Още има въпроси за {subject}, на които никой не е отговорил.',
  ],
  record: [
    'We have a public record to go on for {subject}.',
    'За {subject} вече имаме нещо от публичния протокол.',
  ],
  grudge: [
    '{subject} came for me at the table. Maybe I am still angry about it.',
    '{subject} ме нападна на масата. Може би още ме е яд за това.',
  ],
  split: [
    "The room has more than one live case, and I don't see an obvious majority.",
    'На масата има повече от един сериозен случай и не виждам ясно мнозинство.',
  ],
  swing: [
    "I haven't heard {subject} settle on a name yet.",
    'Още не съм чул {subject} да се спира на едно име.',
  ],
  thin: [
    "I don't have enough I can stand behind yet.",
    'Още нямам достатъчно, зад което мога да застана.',
  ],
  calm: ["I don't see an immediate threat.", 'Не виждам непосредствена заплаха.'],
  crowd: [
    'People are already gathering around the case against {subject}.',
    'Хората вече се обединяват около случая срещу {subject}.',
  ],
  promise: ['You and I have looked out for each other before.', 'И преди сме се пазили един друг.'],
  backed: [
    'I remember who {subject} stood up for at the table. That matters to me.',
    'Помня за кого {subject} се застъпи на масата. За мен това има значение.',
  ],
  'survey-positive': [
    "That gives us a lead. It doesn't tell us who to write down.",
    'Това ни дава следа, но още не ни казва чие име да напишем.',
  ],
  'survey-negative': [
    "I'd put more weight on that result than on the talk at breakfast.",
    'Бих се доверил повече на този резултат, отколкото на приказките на закуска.',
  ],
}

const next: Record<RoleStrategyId, readonly [Line, Line, Line]> = {
  'doctor-ward': [
    ["That's where I'd put the ward.", 'Там бих сложил защитата.'],
    [
      'Keep the ward free for someone who needs it more.',
      'Запази защитата за някого, който има по-голяма нужда.',
    ],
    ['See who draws attention before you commit.', 'Виж кой ще привлече внимание, преди да решиш.'],
  ],
  'medium-consult': [
    [
      "I'd bring them back while their voice still matters.",
      'Бих ги върнал, докато гласът им още има значение.',
    ],
    [
      "The vote ahead doesn't look worth spending your chance on yet.",
      'Следващият вот още не ми се струва повод да изразходваш шанса си.',
    ],
    [
      'Think about what they could bring to the next vote.',
      'Помисли какво биха донесли на следващия вот.',
    ],
  ],
  'medium-promise': [
    [
      "If I go missing, I'll count on you to remember this conversation.",
      'Ако изчезна, ще разчитам да помниш този разговор.',
    ],
    [
      "I'll plan for tomorrow as if I only have tonight.",
      'Ще планирам утрешния ден така, сякаш разполагам само с тази вечер.',
    ],
    [
      'See how the vote goes before you make any promises to me.',
      'Виж как ще мине вотът, преди да ми даваш обещания.',
    ],
  ],
  'extrasense-check': [
    [
      'A fresh reading would give us a better question to ask.',
      'Нова проверка ще ни подскаже какво да попитаме.',
    ],
    [
      "I'd spend the check on a question we still need to answer.",
      'Бих използвал проверката за въпрос, на който още търсим отговор.',
    ],
    [
      "I'd check them if you want to test the story. Keep the vote a separate decision.",
      'Ако искаш да провериш историята им, започни оттам. Реши отделно как да гласуваш.',
    ],
  ],
  'mayor-ballot': [
    [
      "I'd keep the extra vote ready in case it breaks the tie.",
      'Бих държал допълнителния глас в готовност, ако се стигне до равенство.',
    ],
    [
      'Save the extra vote until it can actually change the result.',
      'Запази допълнителния глас, докато наистина може да промени резултата.',
    ],
    [
      'Hear the other case before you decide whether to double it.',
      'Чуй и другия случай, преди да решиш дали да удвоиш гласа си.',
    ],
  ],
  'will-reveal': [
    [
      'Leave the table an answer they can use tomorrow.',
      'Остави на масата отговор, който да използват утре.',
    ],
    [
      'Use your last word to settle a different doubt.',
      'Използвай последната си дума, за да разрешиш друго съмнение.',
    ],
    [
      "Would knowing that change anybody's next vote?",
      'Ако знаехме това, щеше ли нечий следващ глас да се промени?',
    ],
  ],
  'alpha-nomination': [
    [
      "If the Conclave splits, I'd put the second nomination there.",
      'Ако Конклавът се раздели, бих дал втория глас там.',
    ],
    [
      "Let the Conclave find another name. I wouldn't push this one.",
      'Нека Конклавът потърси друго име. Не бих натискал за това.',
    ],
    [
      'Hear who the others bring up before you spend a second vote.',
      'Чуй кого ще предложат другите, преди да изразходваш втория глас.',
    ],
  ],
  'bad-witch-delay': [
    [
      'Buy us a night to move the case somewhere else.',
      'Спечели ни една нощ, за да насочим случая другаде.',
    ],
    [
      'Let the table vote. We may need the delay later.',
      'Нека масата гласува. По-късно може да ни трябва отлагането.',
    ],
    [
      "Wait until we know whose seat we're saving.",
      'Изчакай, докато разберем чие място спасяваме.',
    ],
  ],
  'good-witch-protect': [
    [
      "I'd stop the night here. I want another morning with that person in the room.",
      'Бих спрял убийството тази нощ. Искам този човек да е с нас и утре сутрин.',
    ],
    [
      'Hold it for a night when the loss would change the game.',
      'Запази силата за нощ, когато загубата ще промени играта.',
    ],
    [
      "I'm tempted. I'd wait to see who heads into the night exposed.",
      'Изкушавам се. Бих изчакал да видя кой ще посрещне нощта без защита.',
    ],
  ],
  'illusionist-redirect': [
    [
      "I'd take the chance if that guest is the one the letter is headed for.",
      'Бих рискувал, ако писмото е за този гост.',
    ],
    [
      "We could save one friend and lose another. I'd hold it tonight.",
      'Може да спасим един приятел и да загубим друг. Тази нощ бих изчакал.',
    ],
    [
      "I'd want to be sure whose danger we're trying to trade away.",
      'Искам да сме сигурни кого се опитваме да спасим.',
    ],
  ],
  'kamikaze-pick': [
    [
      "If you go, that's the name I'd leave with.",
      'Ако си тръгнеш, това е името, което бих избрал.',
    ],
    [
      "I'd walk away before taking someone with me on a hunch.",
      'Бих си тръгнал, без да повлека някого само заради предчувствие.',
    ],
    [
      'Hear their answer at the table before you decide.',
      'Чуй отговора им на масата, преди да решиш.',
    ],
  ],
  'columbus-survey': [
    [
      'Put them with guests we see differently. Then either answer tells us something.',
      'Сложи ги с гости, за които имаме различни мнения. Така и двата отговора ще ни кажат нещо.',
    ],
    [
      "Keep that place for a guest we're still trying to read.",
      'Запази мястото за гост, когото още се опитваме да разберем.',
    ],
    [
      'Whose case would a clear group actually change for you?',
      'За кого би променил мнението си, ако групата се окаже чиста?',
    ],
  ],
  'columbus-share': [
    [
      "I'll carry that into the next conversation and keep the result between us.",
      'Ще го имам предвид в следващия разговор и ще запазя резултата между нас.',
    ],
    [
      "I'll keep it to myself until I've seen more.",
      'Ще го запазя за себе си, докато не науча повече.',
    ],
    [
      "I'll keep it in mind. I want to see whether the next vote supports that read.",
      'Ще го имам предвид. Искам да видя дали следващият вот подкрепя този прочит.',
    ],
  ],
  'introvert-arrange': [
    [
      "If a case changes while you're away, you'll hear it from me before the ballot.",
      'Ако нещо се промени в твое отсъствие, ще го чуеш от мен преди вота.',
    ],
    [
      "I'd rather make my own plans for tomorrow's vote.",
      'Предпочитам сам да планирам утрешния си глас.',
    ],
    [
      "I'll write if I hear something I can actually check.",
      'Ще ти пиша, ако чуя нещо, което наистина може да се провери.',
    ],
  ],
  'fatigued-trial': [
    [
      'Play for immunity while that case is still hanging over you.',
      'Играй за имунитет, докато този случай още тежи над теб.',
    ],
    [
      "I'd favor immunity. A shield won't settle a vote.",
      'Бих заложил на имунитета. Щитът няма да реши вота.',
    ],
    [
      "I'd save your strength for Safety today. The trouble looks more likely after dark.",
      'Днес бих запазил силите си за изпитанието за щит. Опасността изглежда по-голяма след мръкване.',
    ],
  ],
  'politician-direct': [
    [
      "That ballot can move the room. Keep it open until you're sure which way.",
      'Тази бюлетина може да обърне вота. Изчакай, докато си сигурен накъде.',
    ],
    [
      "I'd leave that vote alone. Remember who might still listen to you tomorrow.",
      'Бих оставил този глас на мира. Помни кой може още да те изслуша утре.',
    ],
    [
      "Find out where they're leaning before you take that ballot into your hands.",
      'Разбери накъде клонят, преди да вземеш бюлетината им в свои ръце.',
    ],
  ],
  'dark-angel-ward': [
    [
      'Ask about a shield while we still have time to make a deal.',
      'Попитай за щит, докато още имаме време за уговорка.',
    ],
    [
      'Keep an ordinary shield deal in mind if the room turns on you.',
      'Ако гостите се обърнат срещу теб, имай предвид обикновена уговорка за щит.',
    ],
    [
      'See who might trade a shield before anyone makes a promise.',
      'Виж кой би разменил щит, преди някой да даде обещание.',
    ],
  ],
}

const changed: Line = [
  "I was thinking about {previous} yesterday. I've changed my mind.",
  'Вчера мислех за {previous}. Промених решението си.',
]
const impulsive: Line = [
  "Call it a hunch, but I'm willing to go on it.",
  'Наречи го предчувствие, но съм готов да му се доверя.',
]
const known: Line = [
  'I remember what {subject} got right at the table.',
  'Помня за какво {subject} се оказа прав на масата.',
]
const usefulEnemy: Line = [
  '{subject} has been good at getting people to listen.',
  '{subject} умее да кара хората да слушат.',
]
const selfRisk: Line = [
  'I can feel the room turning toward me.',
  'Усещам как вниманието на масата се обръща към мен.',
]
const ownInterest: Line = [
  "I want to look after myself here. I'll say that openly.",
  'Искам да се погрижа за себе си. Казвам го открито.',
]
const alternate: Line = [
  "I'd listen to the case about {alternative} before deciding.",
  'Бих чул случая за {alternative}, преди да реша.',
]
const directWeak: Line = [
  "I wouldn't put my name to that case.",
  'Не бих застанал с името си зад този случай.',
]
const warmAlly: Line = [
  "I haven't forgotten how {subject} treated people when things got hard.",
  'Помня как {subject} се отнасяше с хората, когато стана трудно.',
]
const checkIn: Line = [
  'I wanted you to hear that before the ballot.',
  'Исках да го чуеш преди гласуването.',
]
const ownRisk: Line = [
  "I wouldn't be surprised if someone came for me tonight.",
  'Няма да се изненадам, ако някой посегне на мен тази нощ.',
]
const theyMatter: Line = [
  "We could still use {subject}'s help at the next vote.",
  'Помощта на {subject} още може да ни е полезна на следващия вот.',
]

export function roleAdviceCopy(
  id: RoleStrategyId,
  advice: RoleAdvice,
  advisorId: string
): string[] {
  const { reason, reaction, subjectId } = advice
  let basis = evidence[reason]
  if (reason === 'record' && id === 'medium-consult') basis = known
  if (reason === 'record' && id === 'alpha-nomination') basis = usefulEnemy
  if (reason === 'crowd' && subjectId === advisorId) basis = selfRisk
  if (reason === 'thin' && advice.voice === 'direct') basis = directWeak
  if (reason === 'ally' && advice.voice === 'warm') basis = warmAlly
  if (reason === 'ally' && subjectId === advisorId) basis = ownInterest
  if (reason === 'exposed' && subjectId === advisorId) basis = ownRisk
  if (reason === 'ally' && reaction === 'urge') basis = theyMatter
  const plan =
    id === 'introvert-arrange' && subjectId
      ? checkIn
      : advice.alternativeId
        ? alternate
        : next[id][reaction === 'urge' ? 0 : reaction === 'hold' ? 1 : 2]
  const lines = [basis, plan]
  if (advice.previousId) lines.unshift(changed)
  if (advice.voice === 'direct' && reason === 'grudge') lines.push(impulsive)
  return lines.map(([en]) => en)
}

export const roleJudgmentBg = Object.fromEntries([
  ...Object.values(evidence),
  ...Object.values(next).flat(),
  changed,
  impulsive,
  known,
  usefulEnemy,
  selfRisk,
  ownInterest,
  ownRisk,
  theyMatter,
  alternate,
  directWeak,
  warmAlly,
  checkIn,
])
