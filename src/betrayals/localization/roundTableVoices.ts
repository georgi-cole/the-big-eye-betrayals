import type { TableArgument } from '../run.ts'
import type { TableObservation } from '../tableObservations.ts'

type Line = readonly [source: string, bulgarian: string]
export type DialogueVoices = readonly [considered: Line, candid: Line]
type Exchange = { opening: DialogueVoices; reply: DialogueVoices }
type CaseKind = TableObservation['kind'] | 'heard' | 'hunch'

function exchange(opening: DialogueVoices, reply: DialogueVoices): Exchange {
  return { opening, reply }
}

/** Each tone has its own intent and a softer or sharper voice for both speakers. */
export const roundTableCases = {
  'voting-pattern': {
    careful: exchange(
      [
        [
          '{target}, you went from {topic} to {guest}. What tipped the balance for you?',
          '{target}, първо гласува срещу {topic}, после срещу {guest}. Какво наклони везните?',
        ],
        [
          'I want to understand those two votes, {target}. What put {guest} ahead of {topic}?',
          'Искам да разбера двата ти гласа, {target}. Какво те насочи към {guest}, а не към {topic}?',
        ],
      ],
      [
        [
          'I did change my mind. By the second vote, the case against {guest} made more sense to me.',
          'Да, промених си мнението. При второто гласуване аргументите срещу {guest} ми се сториха по-убедителни.',
        ],
        [
          'I had doubts about both. In the end I had a stronger reason to write {guest}.',
          'Имах съмнения и за двете имена. Накрая имах по-силна причина да запиша {guest}.',
        ],
      ]
    ),
    forceful: exchange(
      [
        [
          '{target}, you wrote {topic}, then {guest}. Give us one concrete reason for that switch.',
          '{target}, записа {topic}, а после {guest}. Дай ни една конкретна причина за тази промяна.',
        ],
        [
          '{target}, everyone can see {topic} and then {guest} on your ballots. Which part of the case changed?',
          '{target}, всички виждат {topic}, а после {guest} на бюлетините ти. Кой аргумент те накара да смениш гласа си?',
        ],
      ],
      [
        [
          'I was less sure of the case against {topic} when we voted again. That’s why I put {guest} down.',
          'При следващото гласуване имах повече съмнения в обвинението срещу {topic}. Затова написах {guest}.',
        ],
        [
          'I had questions about {topic} in the earlier vote. Last time I thought the case against {guest} was stronger.',
          'При предишното гласуване имах въпроси за {topic}. Последния път обвинението срещу {guest} ми прозвуча по-убедително.',
        ],
      ]
    ),
  },
  'changed-case': {
    careful: exchange(
      [
        [
          '{target}, you made a case against {topic}, then voted for {guest}. What changed?',
          '{target}, повдигна обвинение срещу {topic}, а после гласува срещу {guest}. Какво се промени?',
        ],
        [
          '{target}, I heard your case against {topic}. Can you walk us through the vote for {guest}?',
          '{target}, чух аргументите ти срещу {topic}. Ще ни обясниш ли гласа си срещу {guest}?',
        ],
      ],
      [
        [
          'I meant what I said about {topic}. At the count I felt the case against {guest} was stronger.',
          'Стоя зад думите си за {topic}. Но когато дойде време да гласувам, аргументите срещу {guest} ми се сториха по-силни.',
        ],
        [
          'I wanted {topic} discussed. That did not mean I had already settled my vote.',
          'Исках да обсъдим {topic}. Това не значи, че вече знаех как ще гласувам.',
        ],
      ]
    ),
    forceful: exchange(
      [
        [
          '{target}, your case was {topic} and your ballot said {guest}. Which one are you standing by now?',
          '{target}, аргументите ти бяха срещу {topic}, а бюлетината ти посочи {guest}. Зад коя позиция стоиш сега?',
        ],
        [
          'You asked us to look at {topic}, {target}, then voted for {guest}. Explain the gap.',
          'Накара ни да обърнем внимание на {topic}, {target}, а после гласува срещу {guest}. Обясни разминаването.',
        ],
      ],
      [
        [
          'I wanted answers from {topic}, so I brought the case here. By the ballot, the case against {guest} weighed more.',
          'Повдигнах случая, за да чуя обяснението на {topic}. Когато гласувахме, доводите срещу {guest} натежаха.',
        ],
        [
          'I still have doubts about {topic}. I chose {guest} because that case convinced me more by the time we voted.',
          'Още имам съмнения за {topic}. Когато гласувахме, доводите за {guest} ме убедиха повече.',
        ],
      ]
    ),
  },
  'vote-against-me': {
    careful: exchange(
      [
        [
          '{target}, what did you see in me that made you write my name?',
          '{target}, какво в поведението ми те накара да запишеш моето име?',
        ],
        [
          'I saw your vote for me, {target}. Can we talk about what led you there?',
          'Видях гласа ти срещу мен, {target}. Можем ли да поговорим как стигна до него?',
        ],
      ],
      [
        [
          'I had doubts and had to make a choice. I would rather talk it through here.',
          'Имах съмнения и трябваше да направя избор. Предпочитам да го обсъдим тук.',
        ],
        [
          'I wrote your name because you were my strongest doubt at the time. I am still listening.',
          'Срещу теб имах най-силни съмнения тогава. Още слушам аргументите.',
        ],
      ]
    ),
    forceful: exchange(
      [
        [
          '{target}, you voted for me. Give the room the reason you were willing to put on a ballot.',
          '{target}, гласува срещу мен. Кажи пред всички какво те накара да ме посочиш.',
        ],
        [
          'You put my name down, {target}. Say what I did that you would vote against again.',
          'Записа моето име, {target}. Кое мое действие оправдава още един глас срещу мен?',
        ],
      ],
      [
        [
          'I did vote for you. That was my call, and I will take questions about it.',
          'Гласувах срещу теб. Решението беше мое и ще отговоря на въпросите.',
        ],
        [
          'Yes, I wrote your name. That does not make my vote an accusation you can turn back on me.',
          'Да, записах твоето име. Това не превръща гласа ми в обвинение, което да обърнеш срещу мен.',
        ],
      ]
    ),
  },
  'dawn-vote': {
    careful: exchange(
      [
        [
          '{guest} voted for {target}, then was gone at dawn. Did anyone hear why they voted that way?',
          '{guest} гласува срещу {target}, а на сутринта отсъстваше. Някой знае ли защо гласува така?',
        ],
        [
          '{target}, {guest} voted for you before vanishing at dawn. Did they tell you what worried them?',
          '{target}, {guest} гласува срещу теб, а на сутринта отсъстваше. Знаеш ли откъде дойде съмнението?',
        ],
      ],
      [
        [
          'I saw the ballot too. I wish we could still ask what they saw in me.',
          'И аз видях бюлетината. Иска ми се още да можехме да попитаме какво е събудило съмненията.',
        ],
        [
          'I can talk about the vote. I cannot tell you what they would say today.',
          'Мога да говоря за вота. Няма как да кажа какво щяхме да чуем днес.',
        ],
      ]
    ),
    forceful: exchange(
      [
        [
          '{target}, {guest} put your name down and is gone. Face the vote first. What do you think they saw?',
          '{target}, {guest} записа твоето име, а днес отсъства. Започни с вота. Какво според теб е събудило съмненията?',
        ],
        [
          '{target}, answer for the vote we actually saw. Why would {guest} have singled you out?',
          '{target}, отговори за гласа, който всички видяхме. Защо {guest} би посочил точно теб?',
        ],
      ],
      [
        [
          'I can answer for myself. I will not invent what was in {guest}’s head.',
          'Мога да отговарям за себе си. Няма да говоря от името на {guest}.',
        ],
        [
          'Their ballot tells us they doubted me. It gives you nothing about who wanted them gone.',
          'Бюлетината показва съмнение към мен. Не казва нищо за това кой стои зад случилото се през нощта.',
        ],
      ]
    ),
  },
  'my-vote': {
    careful: exchange(
      [
        [
          '{target}, I voted for you. I owe you a chance to tell me what I missed.',
          '{target}, гласувах срещу теб. Дължа ти шанс да ми кажеш къде според теб греша.',
        ],
        [
          'I want to revisit my vote for you, {target}. Where do you think I went wrong?',
          'Искам да се върна към гласа си срещу теб, {target}. Къде според теб сгреших?',
        ],
      ],
      [
        [
          'I appreciate you asking me directly. Let’s start with the thing that worried you most.',
          'Благодаря, че ме питаш направо. Нека започнем с най-сериозното ти съмнение.',
        ],
        [
          'Tell me what tipped your vote. It is easier to answer one reason than a whole tally.',
          'Кажи какво наклони гласа ти. По-лесно е да отговоря на конкретна причина, отколкото на целия вот.',
        ],
      ]
    ),
    forceful: exchange(
      [
        [
          'I wrote your name last time, {target}. Give me a reason to take it back tonight.',
          'Миналия път записах твоето име, {target}. Дай ми причина да го оттегля тази вечер.',
        ],
        [
          '{target}, my vote for you stands until I hear something that changes the case. What have you got?',
          '{target}, гласът ми срещу теб остава, докато не чуя нещо, което променя обвинението. Какво ще кажеш?',
        ],
      ],
      [
        [
          'I will answer your reason. I cannot give you an answer to a ballot with no explanation.',
          'Ще отговоря на аргумента ти. На бюлетина без обяснение няма какво да отговоря.',
        ],
        [
          'You have already written my name once. Tell me what you would need to hear before you do it again.',
          'Вече веднъж записа моето име. Кажи какво трябва да чуеш, преди да го направиш пак.',
        ],
      ]
    ),
  },
  'stood-up-for': {
    careful: exchange(
      [
        [
          '{target}, you defended {guest} last time. What convinced you to speak up?',
          '{target}, миналия път защити {guest}. Какво те убеди да се намесиш?',
        ],
        [
          'I’m curious what you saw in the case against {guest}, {target}. Why did you push back?',
          'Интересно ми е как видя обвинението срещу {guest}, {target}. Защо го оспори?',
        ],
      ],
      [
        [
          'I did not think the case against {guest} was strong enough. That is all I was saying.',
          'Според мен обвинението срещу {guest} не беше достатъчно убедително. Само това казах.',
        ],
        [
          'I wanted {guest} to have a chance to answer before we settled on a name.',
          'Исках {guest} да получи шанс да отговори, преди да се спрем на едно име.',
        ],
      ]
    ),
    forceful: exchange(
      [
        [
          '{target}, you defended {guest} at the last table. Tell us which point you still stand behind.',
          '{target}, защити {guest} на последната Кръгла маса. Кажи зад кой аргумент още стоиш.',
        ],
        [
          'You put your own name beside {guest}’s case, {target}. What do you know that the rest of us missed?',
          'Застана зад {guest}, {target}. Какво знаеш, което останалите пропуснахме?',
        ],
      ],
      [
        [
          'I challenged the case against {guest}. I did not give anyone a blank cheque.',
          'Оспорих обвинението срещу {guest}. Това не беше безусловна подкрепа.',
        ],
        [
          'I asked for a better case. If that makes me suspicious to you, say what I should have done instead.',
          'Поисках по-силен аргумент. Ако това буди съмнения, кажи какво е трябвало да направя.',
        ],
      ]
    ),
  },
  tally: {
    careful: exchange(
      [
        [
          '{target}, you drew {count} votes. Which of those doubts still feels worth talking about?',
          '{target}, получи {count} гласа. Кое от тези съмнения още заслужава разговор?',
        ],
        [
          'The last count showed {count} votes for you, {target}. What do you think drove them?',
          'Последното преброяване показа {count} гласа срещу теб, {target}. Какво според теб ги предизвика?',
        ],
      ],
      [
        [
          'A count tells us how many. I would like to hear what each of them thought they saw.',
          'Броят показва колко са. Искам да чуя какво според всеки от тях се е случило.',
        ],
        [
          'I can respond to a reason if someone wants to own it. I cannot answer a number.',
          'Мога да отговоря на конкретен аргумент. Няма как да отговоря на число.',
        ],
      ]
    ),
    forceful: exchange(
      [
        [
          '{target}, there were {count} votes against you last time. Which one would you challenge first?',
          '{target}, миналия път имаше {count} гласа срещу теб. Кой би оспорил първо?',
        ],
        [
          'You drew {count} votes, {target}. Give us a reason those doubts should go away.',
          'Получиха се {count} гласа срещу теб, {target}. Дай ни причина да отхвърлим тези съмнения.',
        ],
      ],
      [
        [
          'Pick one argument. I will answer it, but I cannot explain why the whole room voted.',
          'Посочи един аргумент. Ще му отговоря, но не мога да обясня защо е гласувала цялата стая.',
        ],
        [
          'If a tally is all you have, we are counting doubts instead of testing them.',
          'Ако разполагаш само с броя, просто броим съмненията, вместо да ги проверяваме.',
        ],
      ]
    ),
  },
  heard: {
    careful: exchange(
      [
        [
          '{target}, I heard your name in private. Is there anything you want to clear up here?',
          '{target}, чух името ти в разговор насаме. Има ли нещо, което искаш да изясниш тук?',
        ],
        [
          'I have heard a doubt about {target}. Has anyone here seen enough to check it?',
          'Чух съмнение за {target}. Някой видя ли достатъчно, за да го проверим?',
        ],
      ],
      [
        [
          'I am willing to hear it. What part can you tell the room without naming your source?',
          'Слушам. Какво можеш да кажеш пред всички, без да назовеш източника си?',
        ],
        [
          'I cannot guess which story made it to you. Tell me the part you think matters.',
          'Не мога да отгатна коя история е стигнала до теб. Кажи коя част според теб има значение.',
        ],
      ]
    ),
    forceful: exchange(
      [
        [
          '{target}, your name came up away from the table. I want to test the concern in front of everyone.',
          '{target}, името ти се чу извън Кръглата маса. Искам да проверим съмнението пред всички.',
        ],
        [
          '{target}, I will not vote on whispers. I am putting the concern in this room. Who can back it up?',
          '{target}, няма да гласувам по слухове. Поставям въпроса пред всички. Кой може да го потвърди?',
        ],
      ],
      [
        [
          'If someone has something to say, give them the floor. I cannot defend myself against a hint.',
          'Ако някой има какво да каже, дай му думата. Няма как да се защитя от намек.',
        ],
        [
          'You can ask a private source to speak. Until then, you are asking me to argue with an echo.',
          'Можеш да поканиш източника си да говори. Дотогава ме караш да споря с ехо.',
        ],
      ]
    ),
  },
  hunch: {
    careful: exchange(
      [
        [
          'I have some doubts about {target}. I would like to hear their view before I commit to a vote.',
          'Имам съмнения за {target}. Искам да чуя тази гледна точка, преди да реша как да гласувам.',
        ],
        [
          '{target}, I keep coming back to your name. What do you think I am reading wrong?',
          '{target}, все се връщам към твоето име. Какво според теб тълкувам погрешно?',
        ],
      ],
      [
        [
          'I am glad you asked. Start with one thing you have seen me do and we can talk about it.',
          'Радвам се, че попита. Посочи едно мое действие и ще го обсъдим.',
        ],
        [
          'If I have given you a reason to worry, I would like to hear what it is.',
          'Ако има причина да се съмняваш, искам да чуя каква е.',
        ],
      ]
    ),
    forceful: exchange(
      [
        [
          '{target}, you are my strongest doubt. Give me a reason to look elsewhere.',
          '{target}, имам най-силни съмнения за теб. Дай ми причина да погледна в друга посока.',
        ],
        [
          'I am putting {target} on the table. If there is a stronger case somewhere else, I want to hear it now.',
          'Поставям името на {target} на масата. Ако има по-силен аргумент другаде, искам да го чуя сега.',
        ],
      ],
      [
        [
          'I’ll answer a charge if you make one. Pressing me harder isn’t evidence.',
          'Предяви конкретно обвинение и ще отговоря. Натискът не е доказателство.',
        ],
        [
          'I can see you have made up your mind. Give the rest of the table something they can actually check.',
          'Изглежда, че вече имаш решение. Дай на останалите нещо, което действително могат да проверят.',
        ],
      ]
    ),
  },
} satisfies Record<CaseKind, Record<TableArgument['tone'], Exchange>>

export const roundTableFollowUps = {
  pressVote: exchange(
    [
      [
        'I heard your answer, {target}. {topic} to {guest}. Name the one thing that moved your vote.',
        'Чух отговора ти, {target}. От {topic} към {guest}. Назови едно нещо, което промени гласа ти.',
      ],
      [
        'I asked what changed, {target}. We know the names, {topic} and {guest}. Now give us the reason.',
        'Попитах какво се промени, {target}. Знаем имената, {topic} и {guest}. Сега дай причината.',
      ],
    ],
    [
      [
        'I have told you how I weighed those votes. What part of my answer fell short for you?',
        'Казах ти как прецених двата гласа. Коя част от отговора ми не те убеди?',
      ],
      [
        'You know I moved from {topic} to {guest}. If you think I was following someone, say who.',
        'Знаеш, че смених гласа си от {topic} към {guest}. Ако смяташ, че гласът ми е по чужда насока, посочи чия.',
      ],
    ]
  ),
  easeVote: exchange(
    [
      [
        'Let me ask it more fairly, {target}. What made the case against {guest} stronger than the one against {topic}?',
        'Нека попитам по-спокойно, {target}. Какво направи аргументите срещу {guest} по-силни от тези срещу {topic}?',
      ],
      [
        '{target}, let’s slow it down and go through the two votes. Where did {topic} stop being your first choice?',
        '{target}, нека разгледаме двата гласа спокойно. Кога {topic} престана да е първият ти избор?',
      ],
    ],
    [
      [
        'That is a question I can answer. I weighed both cases. {guest} worried me more by the time I voted.',
        'На този въпрос мога да отговоря. Обмислих и двата случая. Когато гласувах, имах повече съмнения за {guest}.',
      ],
      [
        'It is easier to explain when you ask me like that. I did not see either vote as a sure thing.',
        'По-лесно е да обясня, когато ме питаш така. Имах съмнения и за двата гласа.',
      ],
    ]
  ),
  pressAgain: exchange(
    [
      [
        '{target}, I heard you. Which part of what I raised can the rest of us verify?',
        '{target}, чух те. Коя част от това, което повдигнах, можем да проверим?',
      ],
      [
        '{target}, let’s pin down one part of your answer. What can anyone else in this room confirm?',
        '{target}, нека уточним една част от отговора ти. Какво може да потвърди друг човек тук?',
      ],
    ],
    [
      [
        'Let someone else weigh in, then. I do not have a new answer just because we are asking again.',
        'Тогава нека се включи още някой. Нямам нов отговор само защото питаме отново.',
      ],
      [
        'Repeating the question has not changed what I know. Ask someone who can check it.',
        'Повтарянето на въпроса не променя това, което знам. Попитай някого, който може да го провери.',
      ],
    ]
  ),
  easeAgain: exchange(
    [
      [
        'I came in hard, {target}. Let’s start with the part you can actually answer.',
        'Подходих остро, {target}. Нека започнем с частта, на която действително можеш да отговориш.',
      ],
      [
        '{target}, I am still unsure, but I want to give you room to finish your point.',
        '{target}, още имам съмнения, но искам да ти дам възможност да довършиш мисълта си.',
      ],
    ],
    [
      [
        'All right. Can we take one detail at a time instead of deciding the whole case at once?',
        'Добре. Можем ли да обсъдим една подробност, вместо да решаваме цялото обвинение наведнъж?',
      ],
      [
        'I can talk if we are testing the case. I do not want us deciding the vote before that.',
        'Мога да говоря, ако ще проверяваме обвинението. Не искам да решаваме вота преди това.',
      ],
    ]
  ),
} satisfies Record<string, Exchange>

export const roundTableQuestionReplies = {
  sameStory: [
    [
      'We could be. Until someone who was there speaks up, I’d count it as one story.',
      'Възможно е. Докато някой очевидец не се обади, за мен това е един и същ разказ.',
    ],
    [
      'Both of us heard the name {target}. That still leaves us with a rumor to check.',
      'До всеки от нас е стигнало името на {target}. Засега имаме само слух, който трябва да проверим.',
    ],
  ],
  separateGrounds: [
    [
      'My concern came from what we discussed at the table. I’d leave the private story aside until we can check it.',
      'Съмненията ми са от разговора на масата. Чутото насаме може да почака, докато можем да го проверим.',
    ],
    [
      'I made my own case. We should see whether what you heard actually backs it up.',
      'Вече изложих доводите си. Нека видим дали чутото от теб наистина ги подкрепя.',
    ],
  ],
  reconsiderRecord: [
    [
      'An explanation that makes sense of the record would help. Then I could weigh it against the other names.',
      'Би помогнало обяснение, което съвпада с видяното. Тогава ще мога да сравня случая с тези на останалите.',
    ],
    [
      'If {target} can explain what we saw, I’ll reconsider. That’s the part I’m still waiting to hear.',
      'Ако {target} обясни видяното от всички ни, ще преосмисля позицията си. Точно това още чакам да чуя.',
    ],
  ],
  reconsiderImpression: [
    [
      'A clearer account of what happened would help. Right now I only have my impression of {target}.',
      'Би помогнал по-ясен разказ за случилото се. Засега имам само впечатлението си от {target}.',
    ],
    [
      'Show me a stronger case elsewhere and I’ll listen. My doubts about {target} are still just doubts.',
      'Ако има по-убедителен случай срещу друг, ще го изслушам. За {target} засега имам само съмнения.',
    ],
  ],
  heardMyName: [
    [
      'I’m willing to explain my part. First tell me what I’m supposed to have said or done.',
      'Ще дам обяснение. Първо ми кажи какви думи или действия ми приписват.',
    ],
    [
      'You can bring the concern here without naming the source. Give me the part I can actually answer.',
      'Можеш да кажеш какво те тревожи, без да назоваваш източника. Кажи ми за какво мога да отговоря.',
    ],
  ],
  statedCase: [
    [
      'I’m still weighing what I raised about {target}. I’d like the room to test that before we vote.',
      'Още обмислям това, което повдигнах за {target}. Искам да го обсъдим, преди да гласуваме.',
    ],
    [
      'I’m leaning toward {target} for the reason I gave. A better explanation could move my vote.',
      'Клоня към {target} по причината, която посочих. По-добро обяснение може да промени гласа ми.',
    ],
  ],
  undecided: [
    [
      'I’m between names. I want to hear which part of these cases somebody else can confirm.',
      'Колебая се между няколко имена. Искам да чуя какво от тези обвинения може да потвърди още някой.',
    ],
    [
      'I’d wait before putting a name down. I need one detail I can check for myself.',
      'Ще изчакам, преди да напиша име. Трябва ми поне една подробност, която мога да проверя лично.',
    ],
  ],
} satisfies Record<string, DialogueVoices>

const localizedLines = [
  ...Object.values(roundTableCases).flatMap(({ careful, forceful }) => [careful, forceful]),
  ...Object.values(roundTableFollowUps),
].flatMap(({ opening, reply }) => [...opening, ...reply])

export const roundTableVoicesBg: Readonly<Record<string, string>> = Object.fromEntries([
  ...localizedLines,
  ...Object.values(roundTableQuestionReplies).flat(),
])
