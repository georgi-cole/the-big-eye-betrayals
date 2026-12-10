const bg: Record<string, string> = {}
function line(english: string, bulgarian: string) {
  bg[english] = bulgarian
  return english
}

export const welcomeCopy = {
  greatHall: line('The Great Hall', 'Голямата зала'),
  privateWord: line('A word in private', 'Разговор насаме'),
  protectionTitle: line('A personal pact', 'Личен пакт'),
  protection: {
    kian: line(
      'After what happened to Ivy, I want someone to watch my back. If they come for either of us at the table, we speak up for each other. Deal?',
      'След случилото се с Айви искам да знам, че някой ми пази гърба. Ако подгонят някого от нас на Кръглата маса, другият ще го защити. Съгласен ли си?'
    ),
    nova: line(
      'I’ll back you at the table if you’ll do the same for me. If one of us hears our names, we tell each other first.',
      'Ще те подкрепя на Кръглата маса, ако и ти направиш същото за мен. Ако някой чуе името на другия, ще му каже веднага.'
    ),
  },
  acceptProtection: line('Accept the pact', 'Приеми пакта'),
  declineProtection: line('Decline', 'Откажи'),
  askNova: line('Propose a pact to Nova', 'Предложи пакт на Нова'),
  choose: line('Join the conversation', 'Включи се в разговора'),
  seating: [
    line('Come join us. I saved you a seat.', 'Ела при нас. Запазих ти място.'),
    line(
      'Careful. In here, even a chair counts as picking a side.',
      'Внимавай. Тук дори по стола съдят на чия страна си.'
    ),
    line(
      "It's a chair, Nova. The cracked mirror is more interesting.",
      'Това е стол, Нова. Пукнатото огледало е по-интересно.'
    ),
  ],
  greeting: {
    kian: line("I'll sit with you, Kian.", 'Ще седна до теб, Киан.'),
    nova: line('What makes you say that, Nova?', 'Защо мислиш така, Нова?'),
    neutral: line("I'll get to know everyone first.", 'Първо ще опозная всички.'),
  },
  reaction: {
    kian: line('Good. A seat is all I was offering.', 'Чудесно. Просто ти предложих място.'),
    nova: line(
      'I watched two people change seats as soon as the host left.',
      'Видях как двама си смениха местата, щом водещият излезе.'
    ),
    neutral: line(
      'Fair. The first impression is usually the easiest one to get wrong.',
      'Разумно. Най-лесно е да сбъркаш в първото си впечатление.'
    ),
  },
  contact: line('Choose a guest to speak to', 'Избери гост за разговор'),
  contactPrompt: line(
    'We have a moment before the ceremony. Pull up a chair.',
    'Имаме малко време до церемонията. Придърпай си стол.'
  ),
  intention: {
    accept: line("Let's talk again after the ceremony.", 'Нека поговорим пак след церемонията.'),
    defer: line('We can talk. No promises yet.', 'Можем да поговорим. Засега без обещания.'),
    decline: line("I'll play on my own for now.", 'Засега ще играя самостоятелно.'),
  },
  lightsOut: line('The lights go out.', 'Светлините угасват.'),
  blackoutAlarm: line(
    'What happened to the lights? I can’t see a thing.',
    'Какво стана със светлините? Нищо не виждам.'
  ),
  darkMovement: line('Quiet. Someone just moved.', 'Тихо. Някой се размърда.'),
  chairCrash: line(
    'A chair scrapes, then crashes to the floor.',
    'Стол изскърцва и се сгромолясва на пода.'
  ),
  lightsReturn: line('The lights return', 'Светлините се връщат'),
  lookingForIvy: line('Ivy? Where did you go?', 'Айви? Къде изчезна?'),
  novaAlarm: line(
    'Her glass is still here. She was right beside me.',
    'Чашата ѝ още е тук. Тя беше точно до мен.'
  ),
  host: line('The Big Eye', 'Голямото око'),
  murderAnnouncement: line(
    'Whoever killed Ivy is still in this room. The game has just begun.',
    'Който е убил Айви, все още е в тази зала. Играта тепърва започва.'
  ),
  socialHint: line(
    'Your first conversation is in the Inbox. In Social, read how your contact seems to feel and try a check-in. The reply appears in the conversation.',
    'Първият ти разговор е във входящите. В „Общуване“ виж какво впечатление оставя събеседникът ти и опитай кратък разговор. Отговорът ще се появи там.'
  ),
  immunity: line(
    'Full Immunity keeps its holder safe at the Round Table and from the Betrayers tonight. A Night Shield only protects against a night attack.',
    'Пълният имунитет предпазва притежателя си на Кръглата маса и от Предателите тази нощ. Нощният щит предпазва само от нощно нападение.'
  ),
  lunch: line(
    'Take a breath over lunch. Continue when you are ready for the afternoon in the castle.',
    'Поеми си дъх на обяд. Продължи, когато си готов за следобеда в замъка.'
  ),
  skip: line('Skip welcome conversations', 'Пропусни въведението'),
  pactAnswers: {
    engage: line('Confirm the pact', 'Потвърди уговорката'),
    listen: line('Ask what it means', 'Попитай какво означава'),
    dismiss: line("I'd rather wait", 'Предпочитам да изчакам'),
  },
  talkAnswers: {
    engage: line('Catch up', 'Поговори'),
    listen: line('Hear them out', 'Изслушай'),
    dismiss: line('Maybe later', 'Може би по-късно'),
  },
  pactConfirmed: line('Your personal pact is active.', 'Вече имате лична уговорка.'),
  replySaved: line(
    'You can keep getting to know each other in Social.',
    'Можете да продължите да се опознавате в „Общуване“.'
  ),
  offerTitle: line('Your free first-season upgrade', 'Премиум режими за първия ти сезон'),
  accountOffer: line(
    'Sign in before starting to play your entire first season with Reality Mode and Drama Mode for free. If you continue without signing in, this season starts without the free upgrade.',
    'Влез в акаунта си, преди да започнеш, за да играеш целия си първи сезон безплатно с режимите „Риалити“ и „Драма“. Ако продължиш без вход, този сезон ще започне без безплатния достъп до тях.'
  ),
  confirmTitle: line('Start without the free upgrade?', 'Да започнеш ли без безплатните режими?'),
  confirmStandard: line(
    'Starting now skips the free upgrade for this season. You can still sign in first to play with both modes for free.',
    'Ако започнеш сега, този сезон няма да включва безплатния достъп. Все още можеш да влезеш в акаунта си и да играеш безплатно с двата режима.'
  ),
  unavailable: line(
    'We couldn’t activate the free upgrade. Try again or start a standard season.',
    'Безплатните режими не можаха да се активират. Опитай отново или започни стандартен сезон.'
  ),
  checking: line('Checking your welcome offer…', 'Проверяваме офертата за първия ти сезон…'),
  retry: line('Try again', 'Опитай отново'),
  retrySave: line('Retry save', 'Опитай да запазиш отново'),
  signIn: line('Sign in', 'Вход'),
  standard: line('Start standard season', 'Започни стандартен сезон'),
}

export const openingLunchFollowUp = {
  afterPactOffer: line(
    'How are you holding up? I keep thinking about what happened in the hall.',
    'Как се държиш? Все мисля за случилото се в залата.'
  ),
  accept: line(
    'We never finished our conversation in the Great Hall. Shall we make that pact?',
    'Не довършихме разговора си в Голямата зала. Да сключим ли уговорката?'
  ),
  defer: line(
    'You said we could just talk. I’d still like to know what you make of the room.',
    'Каза, че можем просто да поговорим. Още ми е интересно как ти се струват другите.'
  ),
  decline: line(
    'I remember what you said. I just wanted to check in after what happened to Ivy.',
    'Помня какво ми каза. Просто исках да видя как си след случилото се с Айви.'
  ),
}

export const welcomeGuests = {
  kian: {
    proposal: line(
      "If you hear something about me, ask me before deciding it's true. I'll do the same for you.",
      'Ако чуеш нещо за мен, попитай ме, преди да решиш, че е вярно. И аз ще направя същото за теб.'
    ),
    answers: {
      accept: line(
        "Good. Let's finish this conversation over coffee after the ceremony.",
        'Добре. Ще довършим разговора на кафе след церемонията.'
      ),
      defer: line(
        'That seems fair. A conversation is a good start.',
        'Честно. Един разговор е добро начало.'
      ),
      decline: line(
        "I can respect that. There's still a place at the table if you want one.",
        'Разбирам. Ако поискаш, на масата пак има място за теб.'
      ),
    },
    breakfast: {
      accept: line(
        'I meant what I said earlier. Shall we make that pact?',
        'Преди малко говорех сериозно. Ще си стиснем ли ръцете?'
      ),
      defer: line(
        'Coffee? We can pick up where we left off. I meant what I said about taking our time.',
        'Кафе? Можем да продължим оттам, където спряхме. Няма за къде да бързаме.'
      ),
      decline: line(
        'Morning. I remembered what you said. I just wanted to check how you are doing.',
        'Добро утро. Помня какво ми каза. Само исках да видя как си.'
      ),
    },
    explanation: line(
      'If either of us hears a rumor, we ask the other before acting on it. We each keep our own vote.',
      'Ако някой от нас чуе слух, ще попита другия, преди да действа. Всеки решава сам как да гласува.'
    ),
    wait: line(
      'Take your time. You know where to find me.',
      'Не бързай. Знаеш къде да ме намериш.'
    ),
  },
  nova: {
    proposal: line(
      'Want to compare impressions in private? The version people play for the room is rarely the whole story.',
      'Искаш ли да сравняваме впечатления насаме? Пред всички хората обикновено показват само част от себе си.'
    ),
    answers: {
      accept: line(
        'Deal to talk again. Find me when the room has stopped buzzing.',
        'Разбрахме се да говорим пак. Намери ме, когато суматохата утихне.'
      ),
      defer: line(
        "That's fair. I'm curious either way.",
        'Разбирам. И в двата случая ми е любопитно.'
      ),
      decline: line(
        "I can take a hint. I'll save my theories for the coffee.",
        'Схванах намека. Ще си запазя теориите за кафето.'
      ),
    },
    breakfast: {
      accept: line(
        'I saved you a quiet corner. Want to make our plan to compare notes official?',
        'Запазих ти едно тихо кътче. Искаш ли да се уговорим да сравняваме бележките си?'
      ),
      defer: line(
        'Still up for a chat? I have impressions, and you said we could just talk.',
        'Още ли ти се говори? Имам някои впечатления, а ти каза, че можем просто да си поговорим.'
      ),
      decline: line(
        'I promise this is just a breakfast hello. How are you finding the room now?',
        'Обещавам, че само искам да те поздравя. Как ти се струват хората тази сутрин?'
      ),
    },
    explanation: line(
      'We compare what we notice privately and keep each other in the loop. You decide what to do with it.',
      'Сравняваме насаме какво сме забелязали и се държим в течение. Ти решаваш какво да правиш с тази информация.'
    ),
    wait: line(
      "Fair. I'll keep my notes to myself for now.",
      'Добре. Засега ще запазя бележките за себе си.'
    ),
  },
  ivy: {
    proposal: line(
      'Before we join an accusation, I would like to check what each of us actually heard. Would you do the same with me?',
      'Преди да подкрепим обвинение, искам да проверим какво всъщност е чул всеки от нас. Съгласен ли си?'
    ),
    answers: {
      accept: line(
        'Then we have a conversation to finish after the ceremony.',
        'Тогава имаме разговор за довършване след церемонията.'
      ),
      defer: line(
        'A sensible distinction. We can speak first and decide later.',
        'Разумна уговорка. Първо ще поговорим, после ще решим.'
      ),
      decline: line('Understood. I will leave the question there.', 'Разбирам. Няма да настоявам.'),
    },
    breakfast: {
      accept: line(
        'You said you were open to checking claims together. Shall we agree to do that?',
        'Каза, че си склонен да проверяваме твърденията заедно. Да се уговорим ли?'
      ),
      defer: line(
        'We left things open earlier. If you like, we can compare only what we saw firsthand.',
        'По-рано не решихме нищо окончателно. Ако искаш, можем да сравним само какво сме видели лично.'
      ),
      decline: line(
        'I heard your answer earlier. This is simply an invitation to join me for breakfast.',
        'Чух отговора ти по-рано. Сега просто те каня да закусим заедно.'
      ),
    },
    explanation: line(
      'We check the source, compare what we know and make our own decisions at the Table.',
      'Проверяваме източника, сравняваме какво знаем и всеки взема собствено решение на Масата.'
    ),
    wait: line(
      'Very well. We can revisit it if we have something worth checking.',
      'Добре. Можем да се върнем към това, ако има какво да проверим.'
    ),
  },
}

export const firstSeasonOpeningBg = bg
