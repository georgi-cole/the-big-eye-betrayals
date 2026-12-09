const allianceOpinionsBg = Object.fromEntries([
  ['{person} says, “{reply}”', '{person} казва: „{reply}“'],
  [
    '{previous} won Full Immunity. I’m looking at {subject} now.',
    '{previous} спечели Пълен имунитет. Сега обмислям {subject}.',
  ],
  [
    'I was leaning toward {previous}. With them safe, I’d put {subject} up for discussion.',
    'Обмислях {previous}. След този имунитет предлагам да обсъдим {subject}.',
  ],
  [
    'I was looking at {previous}. They’re gone now, and my questions are about {subject}.',
    'Обмислях {previous}. Сега, след като напусна замъка, имам въпроси към {subject}.',
  ],
  [
    'With {previous} out of the castle, I’d like us to hear from {subject}.',
    'След като {previous} напусна замъка, искам да чуем {subject}.',
  ],
  [
    'Last time I said {previous}. At the Table I wrote {subject}, and I still have the same questions.',
    'Миналия път посочих {previous}. На Масата записах {subject} и още имам същите въпроси.',
  ],
  [
    'I was leaning toward {previous}, but I ended up voting for {subject}. I want to follow up on that.',
    'Обмислях {previous}, но накрая гласувах срещу {subject}. Искам да се върна към този разговор.',
  ],
  [
    'I was looking at {previous}. Something I heard since then makes me want to question {subject}.',
    'Обмислях {previous}. След това чух нещо, за което искам да попитам {subject}.',
  ],
  [
    'I’d put {previous} first before I heard a different account. Now I want to talk to {subject}.',
    'Първо мислех за {previous}, после чух друга версия. Сега искам да говоря с {subject}.',
  ],
  [
    'I wrote {subject} down. Let’s finish that conversation at the Round Table.',
    'Записах {subject}. Да довършим този разговор на Кръглата маса.',
  ],
  [
    'My ballot was for {subject}. I’d like to hear what the rest of you made of their answer.',
    'Гласувах срещу {subject}. Искам да чуя какво мислите за отговора.',
  ],
  [
    'Even after sleeping on my vote, I still have questions for {subject}.',
    'Премислих вота си и още имам въпроси към {subject}.',
  ],
  [
    'Something I heard about {subject} doesn’t sit right. I want to ask them about it at the Table.',
    'Нещо в това, което чух за {subject}, не ми се връзва. Ще попитам на Масата.',
  ],
  [
    'I’d compare stories with {subject}. There’s one account I haven’t been able to square.',
    'Искам да сравня версиите с {subject}. Единият разказ не ми се връзва.',
  ],
  [
    'I keep coming back to what I heard about {subject}. Can we give them a chance to answer it?',
    'Все мисля за това, което чух за {subject}. Може ли да дадем възможност за отговор?',
  ],
  [
    'I don’t feel I can rely on {subject}. That’s where I’d start.',
    'Не мисля, че мога да разчитам на {subject}. Оттам бих започнал разговора.',
  ],
  [
    'Things with {subject} haven’t felt settled for me. I’d like to hear where they stand first.',
    'Още имам съмнения за {subject}. Нека първо чуем каква е позицията.',
  ],
  [
    'I’ve had trouble trusting {subject} lately. I’d feel better if we heard from them together.',
    'Напоследък ми е трудно да вярвам на {subject}. Нека изслушаме отговора заедно.',
  ],
  [
    'I’d start with {subject}. If I still have doubts after they answer, I’d put their name down.',
    'Първо ще попитам {subject}. Ако и след отговора се съмнявам, ще запиша това име.',
  ],
  [
    'I’m leaning toward {subject}. Before we settle on a vote, let’s see how they answer.',
    'Обмислям {subject}. Нека първо чуем отговора, преди да решим как да гласуваме.',
  ],
  [
    'My instinct keeps pulling me toward {subject}. I want to hear what the rest of you are seeing.',
    'Инстинктът ми подсказва {subject}. Искам да чуя и какво виждате вие.',
  ],
  [
    'If the group is going with {compromise}, I can back that.',
    'Ако групата реши да гласува срещу {compromise}, ще подкрепя решението.',
  ],
  [
    'I could also get behind {compromise} if we think that’s the better vote for the group.',
    'Мога да гласувам и срещу {compromise}, ако смятаме, че това е по-добрият избор за групата.',
  ],
  [
    'Let’s put a question to {subject} and see what they do with it.',
    'Нека зададем въпрос на {subject} и видим как ще отговори.',
  ],
  [
    'The name I keep writing and crossing out is {subject}. I want one more answer.',
    'Все записвам и задрасквам {subject}. Искам още един отговор.',
  ],
  [
    'I can’t quite shake my feeling about {subject}. Can someone here talk me through their read?',
    'Не мога да се отърся от усещането си за {subject}. Някой може ли да ми каже как вижда нещата?',
  ],
  [
    'I’d need a much stronger case to write down {compromise}.',
    'За да запиша {compromise}, ще ми трябват много по-силни аргументи.',
  ],
])

export const dayMeetingsBg: Readonly<Record<string, string>> = {
  ...allianceOpinionsBg,
  'Hear where the group stands and what each ally is considering.':
    'Чуй какво мислят съюзниците ти и какви ходове обмислят.',
  'Compare what the group heard at breakfast.': 'Сравнете какво сте чули на закуска.',
  'Hear how the group wants to approach Immunity.':
    'Чуй как съюзниците ти искат да подходят към предизвикателството за Имунитет.',
  'Compare who the alliance is considering for the next Round Table.':
    'Обсъдете за кого може да гласува съюзът на следващата Кръгла маса.',
  'Privately compare the cases the group is considering.':
    'Обсъдете насаме кого обмисля да посочи групата.',
  'Talk through how the group wants to approach the Night Shield trial.':
    'Обсъдете как да подходите към изпитанието за Нощен щит.',
  'Compare possible Night Shield deals.': 'Обсъдете възможните сделки за Нощен щит.',
  'Discuss what the open vote changed for the group.':
    'Обсъдете какво промени откритият вот за групата.',
  '{person} wants to hear more breakfast accounts first.':
    '{person} иска първо да чуе още разкази за случилото се на закуска.',
  '{person} is keeping their challenge approach to themselves for now.':
    '{person} засега пази в тайна как ще подходи към предизвикателството.',
  '{person} is still listening before putting a name forward.':
    '{person} още изслушва останалите, преди да посочи име.',
  '{person} wants to see who needs help in Safety.':
    '{person} иска да види кой ще има нужда от помощ в изпитанието за Сигурност.',
  '{person} is waiting to hear what people are willing to promise.':
    '{person} изчаква да чуе какво са готови да обещаят останалите.',
  '{person} wants to hear why people voted the way they did.':
    '{person} иска да чуе защо останалите са гласували така.',
  'Sway the vote': 'Повлияй на вота',
  'Make a private case to your alliance. Each ally decides how much weight to give it.':
    'Изложи аргументите си насаме пред съюза. Всеки сам решава каква тежест да им даде.',
  'Make the case': 'Изложи аргументи',
  'Choose a vote target': 'Избери кого да обсъдите за вота',
  '{person} will consider voting for {subject}.':
    '{person} ще обмисли дали да гласува срещу {subject}.',
  '{person} pushes back on the case against {subject}.':
    '{person} оспорва аргументите срещу {subject}.',
  '{person} is holding to their own read of {subject}.':
    '{person} остава на своето мнение за {subject}.',
  'Secret meeting': 'Тайна среща',
  'Speak in daylight with the Betrayers you know.':
    'Поговори през деня с Предателите, които познаваш.',
  'Meet in secret': 'Срещнете се тайно',
  ...Object.fromEntries([
    ['Secret meeting target', 'Цел на тайната среща'],
    [
      'Pick a guest and sound out your teammates before the Round Table.',
      'Избери гост и разбери какво мислят съотборниците ти преди Кръглата маса.',
    ],
    [
      'Privately warn teammates who are drawing suspicion.',
      'Предупреди насаме съотборниците, към които има подозрения.',
    ],
    [
      'Ask teammates whether they can give you cover in public.',
      'Попитай съотборниците дали могат да те прикрият пред останалите.',
    ],
    [
      'Hear who your teammates are considering for tonight.',
      'Чуй кого обмислят съотборниците ти за тази нощ.',
    ],
    [
      'Ask the other teammates about voting against a Betrayer you know.',
      'Попитай останалите съотборници дали биха гласували срещу Предател, когото познаваш.',
    ],
  ]),
  ...Object.fromEntries([
    ['Replan banishment', 'Промени плана за прогонване'],
    [
      'Choose a different target to replace today’s plan.',
      'Избери друг гост, за да замениш днешния план.',
    ],
    ['Today’s vote plan is settled.', 'Днешният план за гласуване е определен.'],
    ['No new targets available.', 'Няма нови възможни цели.'],
  ]),
  'Secret meeting agenda': 'Тема на тайната среща',
  'What do you want to discuss?': 'Какво искаш да обсъдите?',
  'Share a warning': 'Предупреди съюзниците',
  'Coordinate cover': 'Уговорете си прикритие',
  'Compare night options': 'Обсъдете вариантите за нощта',
  'Sound out support against a teammate': 'Потърси подкрепа срещу съотборник',
  '{person} hears your warning and will think about how to respond in public.':
    '{person} приема предупреждението ти и ще помисли как да отговори пред всички.',
  '{person} asks you to bring them a specific conversation or vote if their name comes up.':
    '{person} ще иска конкретен разговор или вот, ако някой спомене името му.',
  '{person} would bring up {subject} at the Conclave.':
    '{person} би повдигнал въпроса за {subject} на Конклава.',
  '{person} will wait until the Conclave before floating a name.':
    '{person} ще изчака Конклава, преди да предложи име.',
  '{person} will look for a natural moment to speak up for you.':
    '{person} ще потърси подходящ момент да се застъпи за теб.',
  '{person} thinks stepping in would make both of you look worse.':
    '{person} смята, че ако се намеси, ще заподозрат и двама ви.',
  '{person} is open to making a public case against {subject} if the discussion turns.':
    '{person} е склонен да посочи {subject} пред всички, ако разговорът се насочи натам.',
  '{person} is unwilling to turn on {subject} right now.':
    '{person} засега не иска да се обърне срещу {subject}.',
  '{person} spoke with you in private.': 'Поговорихте насаме с {person}.',
}
