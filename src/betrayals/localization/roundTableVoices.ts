import type { TableArgument } from '../run.ts'
import type { TableObservation } from '../tableObservations.ts'

type Line = readonly [source: string, bulgarian: string]
/** Adjacent lines alternate between considered and candid deliveries. */
export type DialogueVoices = readonly [considered: Line, candid: Line, ...alternatives: Line[]]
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
        [
          '{target}, start with {topic}. What tipped your next ballot toward {guest}?',
          '{target}, да започнем с {topic}. Какво насочи следващия ти глас към {guest}?',
        ],
        [
          "The ballots show a change from {topic} to {guest}, {target}. I'd like to hear your reasoning.",
          'Бюлетините показват промяна от {topic} към {guest}, {target}. Искам да чуя доводите ти.',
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
        [
          'I was more certain about {topic} the first time. When {guest} came up again, I weighed the two cases together.',
          'Първия път имах по-силни съмнения за {topic}. Когато името на {guest} пак се чу, прецених двата случая заедно.',
        ],
        [
          'I never ruled out {topic}. I thought the case against {guest} could stand on its own by the second ballot.',
          'Името на {topic} още е сред съмненията ми. При втория вот доводите срещу {guest} ми се сториха достатъчни сами по себе си.',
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
        [
          'The record reads {topic}, then {guest}. What made you drop one case for the other, {target}?',
          'Виждаме {topic}, после {guest}. Какво те накара да оставиш едното обвинение заради другото, {target}?',
        ],
        [
          "{target}, walk us from {topic} to {guest}. Don't skip the part where you changed your mind.",
          '{target}, обясни как стигна от {topic} до {guest}. Не пропускай какво промени мнението ти.',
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
        [
          "I wasn't obliged to keep voting for {topic}. I weighed both names again and wrote {guest}.",
          'Нищо не ме задължаваше отново да гласувам срещу {topic}. Прецених и двете имена и записах {guest}.',
        ],
        [
          'I can defend both votes. {topic} worried me then, and at the later table I had more doubts about {guest}.',
          'Мога да обясня и двата гласа. Тогава ме тревожеше {topic}, а на следващата маса имах повече съмнения за {guest}.',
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
        [
          'You asked us to examine {topic}, {target}. What happened before you wrote {guest}?',
          'Помоли ни да разгледаме случая с {topic}, {target}. Какво се промени, преди да запишеш {guest}?',
        ],
        [
          '{target}, I heard you out on {topic}. Help me understand how you landed on {guest} instead.',
          '{target}, изслушах съмненията ти за {topic}. Как в крайна сметка избра {guest}?',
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
        [
          'I raised {topic} so the room could discuss it. I still thought the case against {guest} carried more weight.',
          'Посочих {topic}, за да го обсъдим. Все пак обвинението срещу {guest} ми се стори по-убедително.',
        ],
        [
          "{topic} was a question I wanted answered. My vote for {guest} was where I landed once we'd talked.",
          'За {topic} имах въпрос. Гласът ми срещу {guest} беше решението ми след разговора.',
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
        [
          'You brought up {topic} and wrote down {guest}, {target}. Tell us which case persuaded you and why.',
          'Повдигна случая с {topic} и записа {guest}, {target}. Кажи ни кое обвинение те убеди и защо.',
        ],
        [
          '{target}, there are two names on the record. You made a case for {topic} and voted for {guest}. What tipped it?',
          '{target}, в записките има две имена. Обвини {topic}, а гласува срещу {guest}. Какво наклони везните?',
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
        [
          "I didn't withdraw my concerns about {topic}. I decided the evidence we discussed against {guest} deserved the vote.",
          'Не оттеглих съмненията си за {topic}. Реших, че обсъдените доводи срещу {guest} заслужават гласа ми.',
        ],
        [
          'I brought up {topic} to get an answer. We can question both guests and still only write one name. I wrote {guest}.',
          'Повдигнах случая с {topic}, за да чуя отговор. Можем да питаме и двамата, но записваме едно име. Записах {guest}.',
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
        [
          "{target}, I'd rather ask you myself. What was behind the vote against me?",
          '{target}, предпочитам да те попитам лично. Какво стоеше зад гласа ти срещу мен?',
        ],
        [
          'Can we revisit your ballot, {target}? I want to know what made you land on me.',
          'Може ли да се върнем към бюлетината ти, {target}? Искам да знам защо се спря на мен.',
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
        [
          'I had more questions about your case than the others at that table. I can answer for that vote.',
          'На онази маса имах повече въпроси за теб, отколкото за останалите. Мога да отговарям за гласа си.',
        ],
        [
          'Your case weighed on me when it was time to vote. I am willing to hear you out now.',
          'Когато дойде време да гласувам, съмненията за теб натежаха. Сега съм готов да те изслушам.',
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
        [
          'My name was on your ballot, {target}. Tell me the doubt you still stand by.',
          'Името ми беше на бюлетината ти, {target}. Кое твое съмнение още има тежест?',
        ],
        [
          '{target}, you made the vote public. Do the same for the reason you chose me.',
          '{target}, гласът ти е публичен. Кажи пред всички и защо избра мен.',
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
        [
          "I meant the vote. I'll explain it, but I'm weighing what you say now, too.",
          'Стоя зад гласа си. Ще го обясня и ще взема предвид какво казваш сега.',
        ],
        [
          'I made my own decision. Your case was the one that bothered me most at the time.',
          'Решението беше мое. Тогава най-много ме притесняваха съмненията за теб.',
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
        [
          'Before dawn, {guest} left a ballot for {target}. Can we find the reason without guessing why they left?',
          'Преди разсъмване остана бюлетината на {guest} срещу {target}. Можем ли да разберем защо е гласувано така, без да гадаем защо гостът отсъства?',
        ],
        [
          '{target}, the last vote we saw from {guest} was for you. Did you ever discuss that doubt?',
          '{target}, последният глас на {guest} беше срещу теб. Говорихте ли някога за това съмнение?',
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
        [
          "Their vote is worth discussing. Their departure doesn't give me their reasons.",
          'Гласът заслужава да се обсъди. Отсъствието обаче не обяснява причината за него.',
        ],
        [
          "I can answer for how I played. I won't guess what {guest} believed.",
          'Мога да отговарям за собствената си игра. Няма да гадая какво е мислел {guest}.',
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
        [
          '{guest} voted for {target} before the dawn announcement. Does anyone here know the reason for that vote?',
          'Преди сутрешното съобщение {guest} гласува срещу {target}. Някой знае ли причината за този глас?',
        ],
        [
          "Focus on the ballot we saw, {target}. What could have put you on {guest}'s list?",
          'Да се придържаме към бюлетината, която видяхме, {target}. Какво би накарало {guest} да те посочи?',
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
        [
          "{guest} voted against me. That's a fact. Why that vote happened is a different question.",
          '{guest} гласува срещу мен. Това е факт. Защо гласува така е друг въпрос.',
        ],
        [
          "I'll face the ballot. If anyone heard why {guest} voted like that, say it where I can answer.",
          'Ще говоря за бюлетината. Ако някой е чул защо {guest} гласува така, да каже, за да мога да отговоря.',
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
        [
          'My ballot was for you, {target}. What do you think I should weigh differently tonight?',
          'Гласувах срещу теб, {target}. Какво според теб трябва да преценя различно тази вечер?',
        ],
        [
          "I put your name down last time, {target}. I'd like to hear what you made of the case.",
          'В предишния вот записах твоето име, {target}. Искам да чуя какво мислиш за обвинението.',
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
        [
          "Tell me what convinced you. I'd rather answer the reason than guess what was in your head.",
          'Кажи какво те убеди. Предпочитам да отговоря на причината, отколкото да гадая какво си мислиш.',
        ],
        [
          'It helps to hear that from you. Give me the part you had the hardest time getting past.',
          'Добре, че го чувам от теб. Кажи коя част от обвинението ти се стори най-трудна за пренебрегване.',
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
        [
          '{target}, I voted against you once. What should stop me from writing that name again?',
          '{target}, вече веднъж гласувах срещу теб. Какво би ме спряло да го направя пак?',
        ],
        [
          'You saw my ballot, {target}. Which part of the case do you want to challenge?',
          'Видя бюлетината ми, {target}. Коя част от обвинението искаш да оспориш?',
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
        [
          "If you've still got the same doubt, tell me what it is. I can speak to that.",
          'Ако още имаш същото съмнение, кажи какво е. Мога да отговоря на него.',
        ],
        [
          'Then let me answer the reason for your vote. Merely saying my name again gets us nowhere.',
          'Тогава ми дай възможност да отговоря на причината за гласа ти. Само да повтаряме името ми няма смисъл.',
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
        [
          '{target}, what did you think the table missed when you spoke in support of {guest}?',
          '{target}, какво според теб пропуснахме, когато се застъпи за {guest}?',
        ],
        [
          'You asked us to give {guest} room, {target}. Which part of the case felt unfair?',
          'Поиска да дадем думата на {guest}, {target}. Коя част от обвинението ти се стори несправедлива?',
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
        [
          'I thought some of the room had moved to a vote before hearing {guest} out.',
          'Струваше ми се, че част от стаята вече е решила, преди да изслуша {guest}.',
        ],
        [
          'I was speaking to the case I heard. I thought we owed {guest} a proper hearing.',
          'Говорех за доводите, които чух. Мислех, че дължим на {guest} възможност да отговори.',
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
        [
          "{target}, you pushed back when {guest} came up. Tell us what you'd still defend now.",
          '{target}, възрази, когато се чу името на {guest}. Какво още би защитил сега?',
        ],
        [
          'You defended {guest}, {target}. Was that about the guest or about a weak case?',
          'Защити {guest}, {target}. Заради госта ли, или защото обвинението беше слабо?',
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
        [
          "I stood by the objection I made about {guest}. That didn't settle who I would vote for.",
          'Стоя зад възражението си за {guest}. То не определя гласа ми.',
        ],
        [
          'I can question a weak case without clearing {guest}. You can do the same.',
          'Мога да оспоря слабо обвинение, без да оправдавам {guest}. И ти можеш.',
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
        [
          "You had {count} votes against you, {target}. Is there one accusation you'd like to answer first?",
          'Имаше {count} гласа срещу теб, {target}. Има ли обвинение, на което искаш да отговориш първо?',
        ],
        [
          '{target}, the last count showed {count} votes against you. Can we hear a reason from someone who wrote your name?',
          '{target}, последното преброяване показа {count} гласа срещу теб. Може ли някой от гласувалите да обясни защо?',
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
        [
          "I'd start by asking who had a reason of their own. Those ballots might not all mean the same thing.",
          'Бих започнал с въпроса кой е имал собствена причина. Тези бюлетини може да означават различни неща.',
        ],
        [
          "I'm ready to talk with anyone who voted for me. I want to know what they were responding to.",
          'Готов съм да говоря с всеки, който е гласувал срещу мен. Искам да знам на какво е реагирал всеки.',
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
        [
          '{target}, {count} votes went your way. Which reason are you ready to answer here?',
          '{target}, {count} гласа бяха срещу теб. На коя причина си готов да отговориш тук?',
        ],
        [
          '{target}, last time the count reached {count}. I want to hear which of those votes somebody would cast again.',
          '{target}, миналия път преброихме {count} гласа срещу теб. Искам да чуя кой би повторил своя глас.',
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
        [
          "Bring me a reason from one of those ballots. I'll take it one vote at a time.",
          'Дай ми причина за една от тези бюлетини. Ще говорим за гласовете един по един.',
        ],
        [
          "If somebody would cast that vote again, let them explain why. I can't question a tally.",
          'Ако някой би повторил гласа си, нека обясни защо. Няма как да разпитвам число.',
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
        [
          "I heard {target}'s name before we sat down. I'd like someone to tell us what they actually saw.",
          'Чух името на {target}, преди да седнем. Искам някой да разкаже какво действително е видял.',
        ],
        [
          '{target}, a private concern reached me. Can we give you a chance to address it openly?',
          '{target}, до мен стигна съмнение от разговор насаме. Можем ли да го обсъдим открито?',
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
        [
          'Let me hear one part of it in your own words. I can respond to that.',
          'Кажи ми поне една част със свои думи. Ще мога да отговоря на нея.',
        ],
        [
          'Tell me the concern, even if you leave out where it came from.',
          'Кажи за какво е съмнението, дори да пропуснеш източника.',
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
        [
          '{target}, I heard your name away from this room. I want one detail someone will stand behind in here.',
          '{target}, чух името ти извън тази стая. Искам поне една подробност, зад която някой ще застане тук.',
        ],
        [
          "We can stop passing around {target}'s name and talk about what somebody can verify.",
          'Можем да спрем да си подхвърляме името на {target} и да обсъдим какво можем да проверим.',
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
        [
          'I will answer something specific. Give me that much and the room can judge for itself.',
          'Ще отговоря на нещо конкретно. Кажи го и стаята ще прецени сама.',
        ],
        [
          "I can't cross-examine a whisper. Put the concern into words where everyone can hear it.",
          'Няма как да разпитвам един шепот. Кажи за какво е съмнението пред всички.',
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
        [
          "{target}, I'm uneasy about your game. I'd like to hear what you think I'm missing.",
          '{target}, играта ти ме притеснява. Искам да чуя какво според теб пропускам.',
        ],
        [
          "I'm still considering {target}. Before I decide, I want to see if the rest of the table has noticed anything I missed.",
          'Още обмислям името на {target}. Преди да реша, искам да чуя дали някой е забелязал нещо, което ми е убягнало.',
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
        [
          "I'm listening. What moment should we go back to together?",
          'Слушам. Към кой момент да се върнем заедно?',
        ],
        [
          "Fair enough to ask. Give me one thing you found odd and I'll explain what I was doing.",
          'Справедливо е да питаш. Посочи нещо странно и ще обясня какво съм правил тогава.',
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
        [
          '{target}, I keep landing on your name. If someone has a stronger reason to look elsewhere, I want it on the table.',
          '{target}, все стигам до твоето име. Ако някой има по-силен довод да погледнем другаде, нека го каже сега.',
        ],
        [
          '{target} is where my doubt sits. I want to hear a concrete answer before we move on.',
          'Съмнявам се в {target}. Искам конкретен отговор, преди да продължим.',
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
        [
          'You can doubt me. Tell the room what I did that made the doubt stick.',
          'Можеш да се съмняваш в мен. Кажи пред всички какво мое действие засили съмнението.',
        ],
        [
          "You've put my name out there. Now give me a charge I can actually answer.",
          'Вече посочи името ми. Сега кажи обвинение, на което действително мога да отговоря.',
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

function voices(considered: Line, candid: Line, ...alternatives: Line[]): DialogueVoices {
  return [considered, candid, ...alternatives]
}

export const roundTableQuestionReplies = {
  sameStory: voices(
    [
      'We could be. Until someone who was there speaks up, I’d count it as one story.',
      'Възможно е. Докато някой очевидец не се обади, за мен това е един и същ разказ.',
    ],
    [
      'Both of us heard the name {target}. That still leaves us with a rumor to check.',
      'До всеки от нас е стигнало името на {target}. Засега имаме само слух, който трябва да проверим.',
    ]
  ),
  separateGrounds: voices(
    [
      'My concern came from what we discussed at the table. I’d leave the private story aside until we can check it.',
      'Съмненията ми са от разговора на масата. Чутото насаме може да почака, докато можем да го проверим.',
    ],
    [
      'I made my own case. We should see whether what you heard actually backs it up.',
      'Вече изложих доводите си. Нека видим дали чутото от теб наистина ги подкрепя.',
    ]
  ),
  reconsiderRecord: voices(
    [
      'An explanation that makes sense of the record would help. Then I could weigh it against the other names.',
      'Би помогнало обяснение, което съвпада с видяното. Тогава ще мога да сравня случая с тези на останалите.',
    ],
    [
      'If {target} can explain what we saw, I’ll reconsider. That’s the part I’m still waiting to hear.',
      'Ако {target} обясни видяното от всички ни, ще преосмисля позицията си. Точно това още чакам да чуя.',
    ]
  ),
  reconsiderImpression: voices(
    [
      'A clearer account of what happened would help. Right now I only have my impression of {target}.',
      'Би помогнал по-ясен разказ за случилото се. Засега имам само впечатлението си от {target}.',
    ],
    [
      'Show me a stronger case elsewhere and I’ll listen. My doubts about {target} are still just doubts.',
      'Ако има по-убедителен случай срещу друг, ще го изслушам. За {target} засега имам само съмнения.',
    ]
  ),
  heardMyName: voices(
    [
      'I’m willing to explain my part. First tell me what I’m supposed to have said or done.',
      'Ще дам обяснение. Първо ми кажи какви думи или действия ми приписват.',
    ],
    [
      'You can bring the concern here without naming the source. Give me the part I can actually answer.',
      'Можеш да кажеш какво те тревожи, без да назоваваш източника. Кажи ми за какво мога да отговоря.',
    ]
  ),
  statedCase: voices(
    [
      'I’m still weighing what I raised about {target}. I’d like the room to test that before we vote.',
      'Още обмислям това, което повдигнах за {target}. Искам да го обсъдим, преди да гласуваме.',
    ],
    [
      'I’m leaning toward {target} for the reason I gave. A better explanation could move my vote.',
      'Клоня към {target} по причината, която посочих. По-добро обяснение може да промени гласа ми.',
    ]
  ),
  undecided: voices(
    [
      'I’m between names. I want to hear which part of these cases somebody else can confirm.',
      'Колебая се между няколко имена. Искам да чуя какво от тези обвинения може да потвърди още някой.',
    ],
    [
      'I’d wait before putting a name down. I need one detail I can check for myself.',
      'Ще изчакам, преди да напиша име. Трябва ми поне една подробност, която мога да проверя лично.',
    ],
    [
      'I have a couple of names in mind. I want to hear who can put a reason behind one of them.',
      'Мисля за няколко имена. Искам да чуя кой може да обясни защо би избрал едно от тях.',
    ],
    [
      "I'm listening for a detail somebody saw themselves. Once I hear it, I'll have a better idea where to vote.",
      'Чакам да чуя подробност, която някой е видял лично. Тогава ще имам по-ясна представа как да гласувам.',
    ],
    [
      "I'd rather sit with the question a little longer. What gets my attention is a reason we can come back to tomorrow.",
      'Предпочитам още малко да помисля. Обръщам внимание на довод, към който можем да се върнем и утре.',
    ],
    [
      'I could be pushed toward a name if the person making the case would put a specific moment on the record.',
      'Бих се насочил към едно име, ако човекът с обвинението посочи конкретен момент пред всички.',
    ]
  ),
} satisfies Record<string, DialogueVoices>

export const roundTableContextVoices = {
  publicQuestion: voices(
    [
      '{target}, what are you weighing before you vote?',
      '{target}, какво обмисляш, преди да гласуваш?',
    ],
    [
      '{target}, if you had to vote now, what would decide it?',
      '{target}, ако трябваше да гласуваш сега, кое би решило гласа ти?',
    ],
    [
      'I’d like to hear how you’re thinking about the ballot, {target}.',
      'Искам да чуя какво обмисляш за вота, {target}.',
    ],
    [
      'Can you tell us where you stand, {target}? I want to hear your own reason.',
      'Може ли да кажеш какво мислиш, {target}? Искам да чуя причината ти.',
    ]
  ),
  openDefense: voices(
    [
      'Hear {target} out before putting their name down.',
      'Изслушайте {target}, преди да запишете това име.',
    ],
    [
      'I’m willing to hear {target} before I make up my mind.',
      'Искам да чуя {target}, преди да реша.',
    ],
    [
      'I want to give {target} time to speak before anyone settles on a vote.',
      'Нека дадем време на {target} да говори, преди някой да реши как да гласува.',
    ],
    [
      'Keep an open mind about {target}. We’ve still got time to listen.',
      'Нека не прибързваме с изводи за {target}. Още имаме време да слушаме.',
    ]
  ),
  askReason: voices(
    [
      '{accuser}, take us through what put {target} on your list.',
      '{accuser}, обясни как {target} попадна в списъка ти.',
    ],
    ['{accuser}, what makes you suspect {target}?', '{accuser}, защо подозираш {target}?'],
    [
      "I'd like to hear your own reason, {accuser}. What brought you to {target}?",
      'Искам да чуя твоята причина, {accuser}. Как стигна до {target}?',
    ],
    [
      '{accuser}, give us the strongest point in your case against {target}.',
      '{accuser}, кажи ни най-силния довод срещу {target}.',
    ]
  ),
  checkCase: voices(
    [
      '{target}, you raised my name. Which part can we actually check?',
      '{target}, посочи ме. Коя част можем да проверим?',
    ],
    [
      '{target}, you put my name out there. Say exactly what you saw.',
      '{target}, посочи ме. Кажи точно какво видя.',
    ],
    [
      '{target}, I heard what you said about me. Show me where your doubt started.',
      '{target}, чух какво каза за мен. Покажи откъде тръгна съмнението ти.',
    ],
    [
      'You made a case against me, {target}. Give me one thing I can answer.',
      'Обвини ме, {target}. Кажи нещо конкретно, на което да отговоря.',
    ]
  ),
  defendContact: voices(
    [
      'I spoke with {target} today. {accuser}, let’s hear their answer before we pile on.',
      'Днес говорих с {target}. {accuser}, нека чуем отговора, преди всички да се нахвърлим.',
    ],
    [
      '{accuser}, I talked with {target} myself. I want to hear what they make of your case.',
      '{accuser}, говорих лично с {target}. Искам да чуя какво мисли за обвинението ти.',
    ],
    [
      'I spent time with {target} today. {accuser}, can we put your concern to them directly?',
      'Днес прекарах време с {target}. {accuser}, можем ли да зададем въпроса ти направо?',
    ],
    [
      '{accuser}, make room for an answer. After talking with {target} today, I think we owe them that much.',
      '{accuser}, дай възможност за отговор. След разговора ми с {target} мисля, че дължим поне това.',
    ]
  ),
  defendOther: voices(
    [
      "Give {target} time to speak, {accuser}. I'm willing to hear you both.",
      'Дай думата на {target}, {accuser}. Искам да чуя и двете страни.',
    ],
    [
      '{accuser}, you’ve made your case. Give {target} a chance to answer.',
      '{accuser}, изложи доводите си. Дай шанс на {target} да отговори.',
    ],
    [
      'Before we decide, can we hear what {target} has to say about that, {accuser}?',
      'Преди да решим, може ли да чуем какво ще каже {target}, {accuser}?',
    ],
    [
      "One case isn't the whole conversation, {accuser}. Let {target} respond.",
      'Едно обвинение не изчерпва разговора, {accuser}. Нека {target} отговори.',
    ]
  ),
  heardSame: voices(
    [
      'I’d heard {target}’s name too. {accuser}, are we working from the same story?',
      'И аз чух името на {target}. {accuser}, знаем ли дали е от една и съща история?',
    ],
    [
      '{accuser}, {target} came up in private for me too. Where does your version start?',
      '{accuser}, и аз чух за {target} насаме. Откъде започва твоята версия?',
    ],
    [
      '{target} came up when I was talking earlier. Is your concern the same one, {accuser}?',
      'Името на {target} се чу в мой разговор по-рано. За същото ли говориш, {accuser}?',
    ],
    [
      '{accuser}, before we count two accounts against {target}, can we check whether we heard the same one?',
      '{accuser}, преди да броим две версии срещу {target}, да проверим дали не сме чули една и съща?',
    ]
  ),
  reconsider: voices(
    [
      '{accuser}, what would change your mind about {target}?',
      '{accuser}, какво би променило мнението ти за {target}?',
    ],
    [
      '{accuser}, is there an answer from {target} that would satisfy you?',
      '{accuser}, има ли отговор от {target}, който би те убедил?',
    ],
    [
      'Could {target} say something that sends you in another direction, {accuser}?',
      'Може ли {target} да каже нещо, което да те насочи другаде, {accuser}?',
    ],
    [
      '{accuser}, tell me what would make you cross {target} off your list.',
      '{accuser}, кажи какво би те накарало да зачеркнеш {target} от списъка си.',
    ]
  ),
  defended: voices(
    [
      "Thank you for giving me room. I'd rather someone tell me which part they want me to explain.",
      'Благодаря, че ми даде думата. Предпочитам някой да каже коя част иска да обясня.',
    ],
    [
      'Thanks. Let’s talk about what actually happened. What are you asking me to explain?',
      'Благодаря. Нека говорим за случилото се. Какво искате да обясня?',
    ],
    [
      'I appreciate hearing that. If someone still has a question for me, I can take it now.',
      'Оценявам думите ти. Ако някой още има въпрос към мен, ще отговоря сега.',
    ],
    [
      'Good. Let me answer the concern itself before anyone speaks for me again.',
      'Добре. Нека отговоря на самото съмнение, преди някой пак да говори вместо мен.',
    ]
  ),
  defendedOpen: voices(
    [
      "Thank you. I want to hear everyone's reasons before I settle on my own vote.",
      'Благодаря. Искам да чуя доводите на всички, преди да реша как да гласувам.',
    ],
    [
      'I appreciate that. I’m still weighing my vote like everyone else.',
      'Оценявам това. Още обмислям гласа си като всички останали.',
    ],
    [
      "Thanks for speaking up. I'm going to listen before making up my mind.",
      'Благодаря, че се намеси. Ще изслушам останалите, преди да реша.',
    ],
    [
      "Thank you. If anybody wants to ask me something directly, here's the chance.",
      'Благодаря. Ако някой иска да ме попита нещо направо, сега е моментът.',
    ]
  ),
  answerChangedCase: voices(
    [
      '{target} made a case against {topic}, then voted for {guest}. I want to know what changed.',
      '{target} повдигна обвинение срещу {topic}, а после гласува срещу {guest}. Искам да знам какво се промени.',
    ],
    [
      'The case was about {topic}, but {target} voted for {guest}. I want to hear how they got there.',
      'Обвинението беше срещу {topic}, а {target} гласува срещу {guest}. Искам да чуя как се стигна дотам.',
    ],
    [
      'I listened when {target} spoke about {topic}. Their vote for {guest} surprised me, and I want to ask about it.',
      'Изслушах {target} за случая с {topic}. Гласът срещу {guest} ме изненада и искам да попитам за него.',
    ],
    [
      "The two names on the record are {topic} and {guest}. I'd like {target} to explain the gap between the case and the ballot.",
      'Двете имена в записките са {topic} и {guest}. Искам {target} да обясни разминаването между обвинението и бюлетината.',
    ]
  ),
  answerPattern: voices(
    [
      '{target} wrote {topic} before, then {guest}. I wanted to hear why the vote changed.',
      '{target} първо записа {topic}, после {guest}. Исках да чуя защо гласът се промени.',
    ],
    [
      'What caught my attention was {target} going from {topic} to {guest}. I want the reason behind the second vote.',
      'Заинтересува ме преходът на {target} от {topic} към {guest}. Искам да чуя причината за втория глас.',
    ],
    [
      "I saw the two ballots. {target} chose {topic} first and {guest} later. That's the part I'm trying to understand.",
      'Видях двете бюлетини. {target} първо избра {topic}, а после {guest}. Това се опитвам да разбера.',
    ],
    [
      'It comes down to one question for {target}. What put {guest} ahead of {topic} at the later table?',
      'Имам един въпрос към {target}. Какво наклони везните към {guest}, а не към {topic}, на по-късната маса?',
    ]
  ),
  answerAgainst: voices(
    [
      '{target} voted for me. I’m asking what they based that on.',
      '{target} гласува срещу мен. Питам на какво се основаваше този глас.',
    ],
    [
      "My name was on {target}'s ballot. I have yet to hear the reason for that vote.",
      'Името ми беше на бюлетината на {target}. Още не съм чул причината за този глас.',
    ],
    [
      'I know what {target} wrote. What I want to understand is what made them choose me.',
      'Знам какво записа {target}. Искам да разбера какво доведе до този избор.',
    ],
    [
      '{target} voted against me. I can answer a reason if they give me one.',
      '{target} гласува срещу мен. Мога да отговоря, ако чуя конкретна причина.',
    ]
  ),
  answerDawn: voices(
    [
      '{guest} voted for {target}. That matters to me, even if it doesn’t tell us why they’re gone.',
      '{guest} гласува срещу {target}. За мен това има значение, макар да не обяснява защо вече отсъства.',
    ],
    [
      'Before dawn we saw the vote from {guest} for {target}. Can anyone tell us what was behind the vote itself?',
      'Преди разсъмване видяхме гласа на {guest} срещу {target}. Някой знае ли защо е гласувано така?',
    ],
    [
      "I'm following the ballot. {guest} voted against {target}, and their departure left us with a question we can still ask here.",
      'Следя бюлетината. {guest} гласува срещу {target}, а след отсъствието остана въпрос, който още можем да зададем тук.',
    ],
    [
      'The vote by {guest} for {target} is on the record. The reason is what I want to know.',
      'Гласът на {guest} срещу {target} е известен. Причината искам да разбера.',
    ]
  ),
  answerDefense: voices(
    [
      '{target} defended {guest}. I want to hear what convinced them.',
      '{target} защити {guest}. Искам да чуя какво доведе до това.',
    ],
    [
      'I heard {target} push back to defend {guest}. Can they tell us what they thought we got wrong?',
      'Чух как {target} се намеси в защита на {guest}. Може ли да кажат какво според тях сме разбрали погрешно?',
    ],
    [
      '{guest} had {target} speaking up for them. I want to know whether that defense still stands.',
      '{target} се застъпи за {guest}. Искам да знам дали тази защита още важи.',
    ],
    [
      '{target} stepped in for {guest}. It is fair to ask what prompted them to do it.',
      '{target} се намеси заради {guest}. Справедливо е да попитаме какво е предизвикало това.',
    ]
  ),
  answerMyVote: voices(
    [
      'My vote for {target} is on the record. I raised it so we could hear their side.',
      'Гласът ми срещу {target} е известен. Повдигнах въпроса, за да чуем и тази гледна точка.',
    ],
    [
      "I wrote {target} down before. I am asking now because I'd like to test whether that vote still makes sense.",
      'Преди записах {target}. Питам сега, за да проверя дали този глас още е оправдан.',
    ],
    [
      'I had reasons to vote for {target}. Hearing them respond will tell me whether those reasons still hold up.',
      'Имах причини да гласувам срещу {target}. Отговорът ще ми покаже дали са още основателни.',
    ],
    [
      "I chose {target} on the ballot. That is why I'm prepared to put the question to them here.",
      'Избрах {target} на бюлетината. Затова съм готов да задам въпроса пред всички.',
    ]
  ),
  answerCount: voices(
    [
      'The last ballot is where my doubts started. A vote alone isn’t proof.',
      'Съмненията ми започнаха с последния вот. Сам по себе си един глас не е доказателство.',
    ],
    [
      '{target} drew {count} votes. I want to hear the reasons behind them before making anything of the count.',
      '{target} получи {count} гласа. Искам да чуя причините, преди да си направя извод от броя им.',
    ],
    [
      "I saw {count} votes for {target}. Those people could have had different reasons. Let's hear one.",
      'Видях {count} гласа срещу {target}. Може да са имали различни причини. Нека чуем една.',
    ],
    [
      'The count drew my attention to {target}. I still need someone to explain a vote in their own words.',
      'Преброяването насочи вниманието ми към {target}. Още чакам някой да обясни гласа си със свои думи.',
    ]
  ),
  answerHeard: voices(
    [
      'I heard it in private. I’d like a second account before I decide.',
      'Чух го насаме. Искам да чуя и друга версия, преди да реша.',
    ],
    [
      "A private conversation made me take a second look at {target}. I'd like someone to confirm what they can.",
      'Разговор насаме ме накара да обърна повече внимание на {target}. Искам някой да потвърди каквото може.',
    ],
    [
      "I don't know how far the story has travelled. I asked about {target} to hear if there's an independent account.",
      'Не знам докъде е стигнала историята. Попитах за {target}, за да чуя дали има независима версия.',
    ],
    [
      'I heard a concern about {target}. I want to know if anyone here actually saw what the account describes.',
      'Чух съмнение за {target}. Искам да знам дали някой действително е видял описаното.',
    ]
  ),
  answerHunch: voices(
    [
      'It’s a hunch so far. I’m asking the room to test it.',
      'Засега е предчувствие. Искам да го обсъдим всички.',
    ],
    [
      "I keep coming back to {target}, but I'm still looking for a reason I can defend.",
      'Все се връщам към {target}, но още търся причина, която мога да защитя.',
    ],
    [
      '{target} was my first thought. I wanted to hear if anybody here had a better reason than I did.',
      '{target} беше първата ми мисъл. Исках да чуя дали някой тук има по-добра причина от мен.',
    ],
    [
      "I had a doubt about {target} and put it on the table. I'm willing to change my mind if we hear a stronger case.",
      'Имах съмнение за {target} и го повдигнах. Ще преосмисля позицията си, ако чуем по-силен довод.',
    ]
  ),
  answerEvidence: voices(
    [
      'I’ve shared the account. Which detail do you want to check?',
      'Споделих разказа. Коя подробност искаш да провериш?',
    ],
    [
      "Let's stay with the account I gave. Is there a part you think doesn't hold up?",
      'Нека се придържаме към разказаното. Коя част според теб не издържа?',
    ],
    [
      'The account is the reason I raised it. I want to hear which detail the table doubts.',
      'Разказът е причината да повдигна въпроса. Искам да чуя коя подробност буди съмнение.',
    ],
    [
      'Tell me what you would need to verify in the account. We can start there.',
      'Кажи какво би искал да провериш в разказа. Можем да започнем оттам.',
    ]
  ),
} satisfies Record<string, DialogueVoices>

const localizedLines = [
  ...Object.values(roundTableCases).flatMap(({ careful, forceful }) => [careful, forceful]),
  ...Object.values(roundTableFollowUps),
].flatMap(({ opening, reply }) => [...opening, ...reply])

export const roundTableVoicesBg: Readonly<Record<string, string>> = Object.fromEntries([
  ...localizedLines,
  ...Object.values(roundTableQuestionReplies).flat(),
  ...Object.values(roundTableContextVoices).flat(),
])
