import {
  getVoiceProfile,
  VOICE_ARCHETYPES,
  type VoiceProfile,
} from '../social/interactionVariantBank.ts'
import { getSocialPersonality, type SocialPersonality } from '../social/socialPersonalityBank.ts'

type CharacterValue = 'precision' | 'care' | 'fairness' | 'freedom' | 'recognition' | 'resolve'
type Voice = 'strategist' | 'loyalist' | 'charmer' | 'challenger' | 'tender' | 'observer'
type LocalizedLine = { en: string; bg: string }

type CastleCharacter = {
  voice: Voice
  values: [CharacterValue, CharacterValue]
  bio: LocalizedLine
  confidence: LocalizedLine
  tendencies: Partial<SocialPersonality>
}

const characters: Record<string, CastleCharacter> = {
  finn: {
    voice: 'strategist',
    values: ['precision', 'resolve'],
    bio: {
      en: 'Finn grew up watching cargo ships on the Finnish coast. Now he designs ships built to take a storm.',
      bg: 'Фин е израснал край бреговете на Финландия, наблюдавайки товарните кораби. Днес проектира кораби, които издържат на бури.',
    },
    confidence: {
      en: 'I can spend a year getting a hull right. I wish I had learned to give that kind of time to my daughter.',
      bg: 'Мога да прекарам година в усъвършенстване на корабен корпус. Иска ми се да се бях научил да отделям толкова време и на дъщеря си.',
    },
    tendencies: { strategicCalculation: 0.88, publicConflictComfort: 0.3 },
  },
  mimi: {
    voice: 'loyalist',
    values: ['freedom', 'recognition'],
    bio: {
      en: 'Mimi plays violin in tiny Tokyo venues. She came to the castle with an album she wants to make.',
      bg: 'Мими свири на цигулка в малки клубове в Токио. В замъка я води мечтата да запише свой албум.',
    },
    confidence: {
      en: 'My mother wanted every note to be perfect. The first song on my album is going to be exactly as messy as I want it to be.',
      bg: 'Майка ми искаше всяка нота да е съвършена. Първата песен от албума ми ще е точно толкова разхвърляна, колкото аз реша.',
    },
    tendencies: { warmth: 0.86, loyalty: 0.78, emotionalReactivity: 0.64 },
  },
  rae: {
    voice: 'challenger',
    values: ['resolve', 'precision'],
    bio: {
      en: 'Rae runs logistics operations in East Africa. She has a black belt in karate and little patience for vague answers.',
      bg: 'Рей ръководи логистични операции в Източна Африка. Има черен колан по карате и малко търпение за уклончиви отговори.',
    },
    confidence: {
      en: 'I learned early to make a plan before anyone asked if I was all right. It still takes me a minute to answer that question.',
      bg: 'Рано се научих да правя план, преди някой да попита дали съм добре. И днес ми трябва малко време, за да отговоря на този въпрос.',
    },
    tendencies: { assertiveness: 0.86, publicConflictComfort: 0.8, forgiveness: 0.38 },
  },
  nova: {
    voice: 'charmer',
    values: ['recognition', 'freedom'],
    bio: {
      en: 'Nova produces stories for other people in Los Angeles and writes science fiction of her own after work.',
      bg: 'Нова работи в продуцентска компания в Лос Анджелис, а вечер пише свои научнофантастични истории.',
    },
    confidence: {
      en: 'I kept the rejection letters. If I get to make one of those stories, I want to remember which version of me kept sending them.',
      bg: 'Пазя писмата с отказите. Ако успея да заснема някоя от историите си, искам да помня коя Нова продължи да ги изпраща.',
    },
    tendencies: { socialEnergy: 0.92, gossipPropensity: 0.66 },
  },
  kai: {
    voice: 'strategist',
    values: ['precision', 'freedom'],
    bio: {
      en: 'Kai speaks five languages and works on technology in Seoul. He is curious about people whose choices surprise him.',
      bg: 'Кай говори пет езика и работи в технологичния сектор в Сеул. Любопитни са му хората, чиито решения го изненадват.',
    },
    confidence: {
      en: 'Ask me to say something uncomfortable and I can do it in five languages. The difficult part is saying what I mean.',
      bg: 'Мога да кажа нещо неудобно на пет езика. Трудното е да кажа точно какво имам предвид.',
    },
    tendencies: { strategicCalculation: 0.87, emotionalReactivity: 0.28, deceptionComfort: 0.53 },
  },
  zed: {
    voice: 'strategist',
    values: ['precision', 'resolve'],
    bio: {
      en: 'A chess champion at sixteen, Zed now works with data in Lagos and still likes to see a few moves ahead.',
      bg: 'Зед става шампион по шах на шестнайсет години. Днес анализира данни в Лагос и още обича да вижда няколко хода напред.',
    },
    confidence: {
      en: 'My friends stopped inviting me out for a while. I could tell you the exact conversation that did it. I still missed the point.',
      bg: 'За известно време приятелите ми спряха да ме канят. Мога да ти посоча точния разговор, след който стана това. И пак не разбрах най-важното.',
    },
    tendencies: { strategicCalculation: 0.96, warmth: 0.35, publicConflictComfort: 0.5 },
  },
  ivy: {
    voice: 'observer',
    values: ['precision', 'fairness'],
    bio: {
      en: 'Ivy studies how people make decisions in Berlin. Even breakfast usually comes with a crossword.',
      bg: 'Иви изучава как хората вземат решения в Берлин. Дори закуската ѝ обикновено върви с кръстословица.',
    },
    confidence: {
      en: 'I can run a whole interview and never answer a question about myself. It works until someone actually wants to know me.',
      bg: 'Мога да проведа цяло интервю, без да отговоря на нито един въпрос за себе си. Получава се, докато някой наистина не поиска да ме опознае.',
    },
    tendencies: { emotionalReactivity: 0.35, gossipPropensity: 0.26, strategicCalculation: 0.75 },
  },
  ash: {
    voice: 'observer',
    values: ['care', 'freedom'],
    bio: {
      en: 'Ash teaches outdoor survival in Australia. Given the choice, he catches his breath away from a crowd.',
      bg: 'Аш преподава оцеляване сред природата в Австралия. Когато може, си поема дъх далеч от тълпата.',
    },
    confidence: {
      en: 'Out in the bush I know when to stop and breathe. Here it helps when somebody leaves me a bit of room to do the same.',
      bg: 'Сред природата знам кога да спра и да си поема дъх. Тук ми помага, когато някой ми остави малко място да направя същото.',
    },
    tendencies: { socialEnergy: 0.36, riskTolerance: 0.53, publicConflictComfort: 0.16 },
  },
  lux: {
    voice: 'challenger',
    values: ['freedom', 'fairness'],
    bio: {
      en: 'Lux worked the Paris runways and now produces fashion shows. She knows exactly where the camera is.',
      bg: 'Лукс е била модел по подиумите на Париж, а днес продуцира модни ревюта. Винаги знае къде е камерата.',
    },
    confidence: {
      en: 'Speaking up cost me work. I still want to hear what somebody says when they know it might cost them something.',
      bg: 'Загубих работа, защото си казах мнението. И досега се заслушвам в хората, които говорят, когато знаят, че това може да им струва нещо.',
    },
    tendencies: { assertiveness: 0.76, gossipPropensity: 0.3, deceptionComfort: 0.58 },
  },
  remy: {
    voice: 'charmer',
    values: ['recognition', 'care'],
    bio: {
      en: 'Remy sells ideas by day in Montreal and plays jazz saxophone in small clubs at night.',
      bg: 'Денем Реми продава идеи в Монреал, а вечер свири джаз на саксофон в малки клубове.',
    },
    confidence: {
      en: 'When I play sax, people can tell if I am going through the motions. I wish I spoke that honestly more often.',
      bg: 'Когато свиря на саксофон, хората усещат дали го правя по навик. Иска ми се по-често да говоря с такава искреност.',
    },
    tendencies: { socialEnergy: 0.92, deceptionComfort: 0.74, publicConflictComfort: 0.32 },
  },
  blue: {
    voice: 'observer',
    values: ['precision', 'care'],
    bio: {
      en: 'Blue designs systems in New York and keeps journals detailed enough to retrace a whole evening.',
      bg: 'Блу проектира системи в Ню Йорк и води толкова подробни дневници, че може да възстанови цяла вечер.',
    },
    confidence: {
      en: 'My mother called me Blue. Putting that name in a journal still feels a little like answering her.',
      bg: 'Майка ми ме наричаше Блу. Когато запиша това име в дневника си, все едно още ѝ отговарям.',
    },
    tendencies: { socialEnergy: 0.39, strategicCalculation: 0.72, gossipPropensity: 0.18 },
  },
  jax: {
    voice: 'challenger',
    values: ['resolve', 'recognition'],
    bio: {
      en: 'Jax coaches athletes in Rio and has finished more than one Ironman. He respects anyone who shows up for the hard part.',
      bg: 'Джакс тренира спортисти в Рио и е завършил повече от един триатлон „Айрънмен“. Уважава всеки, който се появи и за трудната част.',
    },
    confidence: {
      en: 'I thought my first Ironman would quiet the voice in my head. It congratulated me and asked what I was doing the next morning.',
      bg: 'Мислех, че първият ми „Айрънмен“ ще накара гласа в главата ми да млъкне. Той ме поздрави и попита какво ще правя на следващата сутрин.',
    },
    tendencies: { assertiveness: 0.74, loyalty: 0.68, riskTolerance: 0.82 },
  },
  echo: {
    voice: 'tender',
    values: ['care', 'recognition'],
    bio: {
      en: 'Echo restores vintage recordings in London. She hears the things that get lost when a room grows loud.',
      bg: 'Ехо възстановява стари записи в Лондон. Чува онова, което се губи, когато в стаята стане шумно.',
    },
    confidence: {
      en: 'I have more than two hundred old radios. My favorite repair is the one where a voice comes through that nobody expected to hear again.',
      bg: 'Имам над двеста стари радиоприемника. Най-много обичам, когато след ремонта се чуе глас, който никой не е очаквал да чуе отново.',
    },
    tendencies: { warmth: 0.72, socialEnergy: 0.42, publicConflictComfort: 0.17, loyalty: 0.81 },
  },
  vee: {
    voice: 'observer',
    values: ['precision', 'resolve'],
    bio: {
      en: 'Vee solves strategy problems in Cape Town. She takes her time making coffee, even when everything else is urgent.',
      bg: 'Ви решава стратегически задачи в Кейптаун. Отделя време за кафето си дори когато всичко друго е спешно.',
    },
    confidence: {
      en: 'My coffee routine is how I get one thing right before everyone starts needing answers from me.',
      bg: 'Ритуалът ми с кафето е начинът да направя поне едно нещо както трябва, преди всички да започнат да искат отговори от мен.',
    },
    tendencies: {
      strategicCalculation: 0.78,
      emotionalReactivity: 0.38,
      publicConflictComfort: 0.24,
    },
  },
  sol: {
    voice: 'tender',
    values: ['freedom', 'care'],
    bio: {
      en: 'Sol edits video in Madrid and spends evenings trying to catch the last few seconds of daylight.',
      bg: 'Сол монтира видеа в Мадрид и вечер се опитва да улови последните секунди дневна светлина.',
    },
    confidence: {
      en: 'I started photographing sunsets after my father lost his business. At the time I needed one kind of ending I could bear to sit through.',
      bg: 'Започнах да снимам залези, след като баща ми загуби бизнеса си. Тогава имах нужда от поне един край, който мога да понеса.',
    },
    tendencies: { warmth: 0.69, socialEnergy: 0.48, dramaSeeking: 0.12 },
  },
  quinn: {
    voice: 'observer',
    values: ['precision', 'freedom'],
    bio: {
      en: 'Quinn studies deceptive behavior in Dublin and has won a poker tournament without giving much away.',
      bg: 'Куин изучава поведението при измама в Дъблин и е печелила покер турнир, без да издаде почти нищо за себе си.',
    },
    confidence: {
      en: 'At poker I like being hard to read. A friend told me the other day she wanted to know where she stood with me. I had no idea what to say.',
      bg: 'В покера ми харесва да съм трудна за разчитане. Наскоро приятелка ме попита какво място има в живота ми. Нямах представа какво да кажа.',
    },
    tendencies: { emotionalReactivity: 0.24, strategicCalculation: 0.89, deceptionComfort: 0.85 },
  },
  aria: {
    voice: 'tender',
    values: ['care', 'fairness'],
    bio: {
      en: 'Aria studies harp in Rome and plays weddings to pay the rent. She often hears both sides first.',
      bg: 'Ария учи арфа в Рим и свири по сватби, за да плаща наема си. Често първо изслушва и двете страни.',
    },
    confidence: {
      en: 'I got good at keeping the peace as a child. I am still learning when it is worth interrupting it.',
      bg: 'Още като дете се научих да пазя мира. Все още се уча кога си струва да наруша тишината.',
    },
    tendencies: { warmth: 0.88, loyalty: 0.79, forgiveness: 0.81, publicConflictComfort: 0.18 },
  },
  dex: {
    voice: 'strategist',
    values: ['precision', 'resolve'],
    bio: {
      en: 'Dex designs minimalist objects in Stockholm. He can tell you exactly how many things are in his apartment.',
      bg: 'Декс създава минималистичен дизайн в Стокхолм. Може да каже точно колко вещи има в апартамента си.',
    },
    confidence: {
      en: 'Forty-seven things. After my relationship ended it felt easier to count what was left than to think about what I missed.',
      bg: 'Четирийсет и седем вещи. След раздялата ми беше по-лесно да преброя останалото, отколкото да мисля за това, което ми липсва.',
    },
    tendencies: {
      strategicCalculation: 0.88,
      warmth: 0.38,
      gossipPropensity: 0.2,
      forgiveness: 0.41,
    },
  },
  rune: {
    voice: 'tender',
    values: ['recognition', 'freedom'],
    bio: {
      en: 'Rune writes short poems in Oslo that reach hundreds of thousands of people. He notices which words people choose for themselves.',
      bg: 'Рюн пише кратки стихове в Осло, които достигат до стотици хиляди. Забелязва с какви думи хората описват себе си.',
    },
    confidence: {
      en: 'It is easy to turn an argument into three lines people will share. It takes me longer to learn what the other person felt.',
      bg: 'Лесно е да превърна спор в три реда, които хората ще споделят. Повече време ми трябва, за да разбера как се е чувствал другият.',
    },
    tendencies: { emotionalReactivity: 0.72, gossipPropensity: 0.48, forgiveness: 0.55 },
  },
  bea: {
    voice: 'loyalist',
    values: ['care', 'resolve'],
    bio: {
      en: 'Bea trains for marathons in Athens between three jobs. She is often the first to offer a hand.',
      bg: 'Беа тренира за маратони в Атина между три работи. Често първа предлага помощ.',
    },
    confidence: {
      en: 'People know how to help me train. Sometimes I wish I could just tell them I am tired and ask them to sit with me.',
      bg: 'Хората знаят как да ми помогнат с тренировките. Понякога ми се иска просто да кажа, че съм уморена, и да ги помоля да поседят с мен.',
    },
    tendencies: { warmth: 0.92, socialEnergy: 0.83, loyalty: 0.79, forgiveness: 0.82 },
  },
  nico: {
    voice: 'charmer',
    values: ['freedom', 'recognition'],
    bio: {
      en: 'Nico performs close-up magic in Lisbon and likes to find the point where a room needs a laugh.',
      bg: 'Нико прави илюзии отблизо в Лисабон и обича да улавя момента, в който в стаята има нужда от смях.',
    },
    confidence: {
      en: 'I can make a coin disappear right under your nose. Learning when to drop the act might be harder.',
      bg: 'Мога да накарам монета да изчезне под носа ти. Май е по-трудно да се науча кога да спра с номерата.',
    },
    tendencies: { socialEnergy: 0.9, riskTolerance: 0.84, dramaSeeking: 0.63, loyalty: 0.43 },
  },
  kian: {
    voice: 'loyalist',
    values: ['fairness', 'resolve'],
    bio: {
      en: 'Kian plans neighborhoods in Milan and pays attention to who is missing when a group says everyone agrees.',
      bg: 'Киан планира квартали в Милано и обръща внимание кой липсва, когато една група твърди, че всички са съгласни.',
    },
    confidence: {
      en: 'The neighborhood I grew up in changed until the people who made it home could no longer afford to stay. I still think about them when somebody says a plan is good for everybody.',
      bg: 'Кварталът, в който израснах, се промени дотам, че хората, които го превърнаха в дом, вече не можеха да си позволят да останат. Още мисля за тях, когато някой казва, че един план е добър за всички.',
    },
    tendencies: { loyalty: 0.84, strategicCalculation: 0.66, assertiveness: 0.62 },
  },
  pax: {
    voice: 'loyalist',
    values: ['fairness', 'care'],
    bio: {
      en: 'Pax mediates community disputes in Austin and wants to start a center where families can get help for free.',
      bg: 'Пакс помага при спорове в Остин и мечтае за център, в който семействата да получават безплатна подкрепа.',
    },
    confidence: {
      en: 'I help people start difficult conversations for a living. There is one with my father I have put off for six years.',
      bg: 'Работата ми е да помагам на хората да започват трудни разговори. А аз от шест години отлагам един разговор с баща ми.',
    },
    tendencies: {
      forgiveness: 0.89,
      warmth: 0.83,
      gossipPropensity: 0.17,
      strategicCalculation: 0.64,
    },
  },
  noa: {
    voice: 'observer',
    values: ['care', 'fairness'],
    bio: {
      en: 'Noa turns neglected rooftops in Haifa into gardens. She wants public schools to have food gardens of their own.',
      bg: 'Ноа превръща забравени покриви в Хайфа в градини. Мечтае държавните училища да имат свои зеленчукови градини.',
    },
    confidence: {
      en: 'When somebody underestimates me, I make a point of remembering them. I have named a few particularly stubborn plants that way.',
      bg: 'Когато някой ме подцени, гледам да го запомня. На такива хора съм кръстила няколко особено упорити растения.',
    },
    tendencies: { warmth: 0.81, loyalty: 0.77, assertiveness: 0.49, forgiveness: 0.72 },
  },
  rey: {
    voice: 'loyalist',
    values: ['care', 'recognition'],
    bio: {
      en: 'Rey preserves family recipes in Manila and wants to open a teaching kitchen where elders can pass on what they know.',
      bg: 'Рей съхранява семейни рецепти в Манила и иска да отвори учебна кухня, в която възрастните да предават опита си.',
    },
    confidence: {
      en: 'I carry one of my grandmother’s recipes in my wallet. I touch the paper when I start to forget why I came.',
      bg: 'Нося една от рецептите на баба ми в портфейла си. Докосвам листчето, когато започна да забравям защо дойдох.',
    },
    tendencies: { warmth: 0.85, loyalty: 0.77, gossipPropensity: 0.26, riskTolerance: 0.33 },
  },
}

const voiceIndex: Record<Voice, number> = {
  strategist: 0,
  loyalist: 1,
  charmer: 2,
  challenger: 3,
  tender: 4,
  observer: 5,
}

export const characterPersonalityBg: Readonly<Record<string, string>> = Object.fromEntries(
  Object.values(characters).flatMap(({ bio, confidence }) => [
    [bio.en, bio.bg],
    [confidence.en, confidence.bg],
  ])
)

export function getCastleCharacter(id: string): CastleCharacter | undefined {
  return Object.hasOwn(characters, id) ? characters[id] : undefined
}

export function getCastlePersonality(id: string): SocialPersonality {
  return { ...getSocialPersonality(id), ...getCastleCharacter(id)?.tendencies }
}

export function getCastleVoiceProfile(id: string): VoiceProfile {
  const character = getCastleCharacter(id)
  return character ? VOICE_ARCHETYPES[voiceIndex[character.voice]] : getVoiceProfile(id)
}

export function castleCompatibility(firstId: string, secondId: string): number {
  const first = getCastleCharacter(firstId)
  const second = getCastleCharacter(secondId)
  if (!first || !second) return 0.5
  const shared = first.values.filter((value) => second.values.includes(value)).length
  const lead = Math.abs(
    getCastlePersonality(firstId).assertiveness - getCastlePersonality(secondId).assertiveness
  )
  return Math.min(1, 0.3 + shared * 0.25 + lead * 0.2)
}
