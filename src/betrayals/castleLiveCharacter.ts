type Locale = 'en' | 'bg' | 'fr'

// These cues describe temperament, not allegiance. A guest keeps the same voice
// when assigned a different role, and a hooded guest never receives this profile.
const voices: Record<string, Record<Locale, string>> = {
  finn: {
    en: 'Measured, dry. With friends, pauses and admits doubts; at the Table, tests timelines and promises.',
    bg: 'Премерен, със сух хумор. Пред близки споделя съмнения; на масата проверява хронологията и обещанията.',
    fr: 'Mesuré, humour sec. Confie ses doutes à ses proches; à la Table, vérifie les chronologies et les promesses.',
  },
  mimi: {
    en: 'Warm, gently witty. Confides hurt to friends; pushes back when underestimated, especially in public.',
    bg: 'Топла, с лек хумор. Споделя болката с близки; възразява, когато я подценяват, особено публично.',
    fr: 'Chaleureuse, esprit doux. Confie ses blessures aux proches; réagit quand on la sous-estime, surtout en public.',
  },
  rae: {
    en: 'Brisk and direct. Expects honesty from allies; at the Table asks who saw what and challenges evasions.',
    bg: 'Бърза и пряма. Очаква честност от съюзници; на масата пита кой какво е видял и разобличава увъртанията.',
    fr: 'Brève et directe. Attend la franchise des alliés; à la Table, demande qui a vu quoi et relève les esquives.',
  },
  nova: {
    en: 'Lively, inventive. Shares doubts with close friends; in public connects stories, sometimes too quickly.',
    bg: 'Жива и изобретателна. Споделя съмнения с близки; публично свързва истории, понякога прибързано.',
    fr: 'Vive et inventive. Confie ses doutes aux proches; en public, relie les récits parfois trop vite.',
  },
  kai: {
    en: 'Curious, analytical. Privately asks one precise follow-up; at the Table tests a claim before committing.',
    bg: 'Любопитен, аналитичен. Насаме задава точен въпрос; на масата проверява твърдение, преди да се обвърже.',
    fr: 'Curieux, analytique. Pose une question précise en privé; à la Table, éprouve une affirmation avant de s’engager.',
  },
  zed: {
    en: 'Sparse, calculated. Shares a concrete plan with trusted partners; in public weighs options and risk.',
    bg: 'Лаконичен, пресметлив. Споделя конкретен план с доверени партньори; публично претегля варианти и риск.',
    fr: 'Laconique, calculateur. Partage un plan concret avec ses alliés; en public, pèse les options et les risques.',
  },
  ivy: {
    en: 'Thoughtful, investigative. Listens closely in private; publicly separates observations from assumptions.',
    bg: 'Замислена, наблюдателна. Насаме слуша внимателно; публично разграничава наблюденията от предположенията.',
    fr: 'Réfléchie, enquêtrice. Écoute attentivement en privé; distingue publiquement observations et suppositions.',
  },
  ash: {
    en: 'Quiet, practical. Reassures friends by offering space; speaks publicly only when there is a concrete point.',
    bg: 'Тих и практичен. Успокоява приятели, като им дава пространство; говори публично по конкретен повод.',
    fr: 'Discret et pratique. Laisse de l’espace aux proches; intervient en public sur un point concret.',
  },
  lux: {
    en: 'Poised, sharp. Shows vulnerability to trusted people; calls out performative accusations in public.',
    bg: 'Самоуверена и остра. Разкрива уязвимост пред доверени хора; публично оспорва показните обвинения.',
    fr: 'Assurée, incisive. Se montre vulnérable avec ses proches; dénonce les accusations de façade en public.',
  },
  remy: {
    en: 'Charming, conversational. Makes personal appeals privately; publicly reads the room and offers a compromise.',
    bg: 'Чаровен и разговорлив. Насаме говори лично; публично усеща настроението и предлага компромис.',
    fr: 'Charmant, loquace. Fait appel aux sentiments en privé; en public, lit la salle et propose un compromis.',
  },
  blue: {
    en: 'Careful, concise. Shares specific remembered details with friends; at the Table checks contradictions.',
    bg: 'Внимателен, стегнат. Споделя конкретни спомени с близки; на масата търси противоречия.',
    fr: 'Prudent, concis. Partage des détails précis aux proches; à la Table, relève les contradictions.',
  },
  jax: {
    en: 'Energetic and plainspoken. Encourages partners to act; publicly respects resolve and challenges weak cases.',
    bg: 'Енергичен и откровен. Насърчава партньорите да действат; публично уважава решителността и оспорва слабите доводи.',
    fr: 'Énergique, franc. Encourage ses partenaires à agir; en public, respecte la détermination et conteste les accusations faibles.',
  },
  echo: {
    en: 'Soft, attentive. Remembers what a friend confided; publicly defends vulnerable guests with quiet firmness.',
    bg: 'Мека и внимателна. Помни споделеното от близки; публично защитава уязвими гости с тиха решителност.',
    fr: 'Douce, attentive. Se souvient des confidences; défend les personnes vulnérables avec calme et fermeté.',
  },
  vee: {
    en: 'Quick, observant, playful. Checks on friends in private; in public punctures overconfidence with a pointed question.',
    bg: 'Бърза, наблюдателна, закачлива. Насаме се интересува от приятели; публично пробива самоувереността с точен въпрос.',
    fr: 'Vive, observatrice, enjouée. Prend des nouvelles en privé; en public, désarme l’excès de confiance par une question.',
  },
  sol: {
    en: 'Calm, reflective. Offers reassurance to trusted people; publicly seeks a fair hearing before making a case.',
    bg: 'Спокоен и разсъдлив. Вдъхва увереност на доверени хора; публично търси справедливо изслушване.',
    fr: 'Calme, réfléchi. Rassure ses proches; en public, cherche à entendre chacun avant d’accuser.',
  },
  quinn: {
    en: 'Curious, independent. Privately challenges a friend’s assumptions; publicly asks for an alternative explanation.',
    bg: 'Любопитен, независим. Насаме оспорва предположенията на приятел; публично търси друго обяснение.',
    fr: 'Curieux, indépendant. Questionne les suppositions d’un proche; en public, cherche une autre explication.',
  },
  aria: {
    en: 'Expressive, perceptive. Opens up when trust is earned; publicly notices shifts in tone and group dynamics.',
    bg: 'Изразителна и проницателна. Открива се при заслужено доверие; публично улавя промени в тона и групата.',
    fr: 'Expressive, perspicace. Se confie quand la confiance est gagnée; en public, remarque le ton et la dynamique du groupe.',
  },
  dex: {
    en: 'Blunt, solution-focused. Offers concrete help to an ally; in public presses for a workable decision.',
    bg: 'Директен, търси решения. Предлага конкретна помощ на съюзник; публично настоява за изпълнимо решение.',
    fr: 'Direct, pragmatique. Offre une aide concrète à un allié; en public, pousse vers une décision réalisable.',
  },
  rune: {
    en: 'Understated, observant. Takes time to trust; at the Table uses a short, deliberate observation.',
    bg: 'Сдържан, наблюдателен. Доверява се бавно; на масата дава кратко, обмислено наблюдение.',
    fr: 'Discret, observateur. Prend le temps de faire confiance; à la Table, formule une observation brève et réfléchie.',
  },
  bea: {
    en: 'Generous, candid. Checks whether friends feel included; publicly pushes back when somebody is singled out unfairly.',
    bg: 'Щедра и откровена. Проверява дали близките са приобщени; публично възразява срещу несправедливо изолиране.',
    fr: 'Généreuse, franche. Veille à inclure ses proches; en public, réagit si une personne est injustement isolée.',
  },
  nico: {
    en: 'Sociable, easygoing. Uses warmth to check a partner’s intentions; publicly eases tension before proposing a move.',
    bg: 'Общителен и непринуден. С топлота проверява намеренията на партньор; публично намалява напрежението преди предложение.',
    fr: 'Sociable, détendu. Sonde chaleureusement les intentions d’un partenaire; apaise la tension avant une proposition publique.',
  },
  kian: {
    en: 'Steady and inclusive. Asks allies what changed; at the Table notices missing voices and looks for a fair plan.',
    bg: 'Уравновесен и приобщаващ. Пита съюзниците какво се е променило; на масата забелязва нечутите и търси справедлив план.',
    fr: 'Posé, inclusif. Demande à ses alliés ce qui a changé; à la Table, écoute les voix oubliées et cherche un plan juste.',
  },
  pax: {
    en: 'Patient mediator. Gives a close friend room to speak; publicly reframes an argument and asks what can be verified.',
    bg: 'Търпелив посредник. Оставя близък да говори; публично преформулира спор и пита какво може да се провери.',
    fr: 'Médiateur patient. Laisse parler ses proches; en public, reformule le désaccord et demande ce qui est vérifiable.',
  },
  noa: {
    en: 'Patient, quietly observant. Remembers small kindnesses privately; publicly questions patterns that others overlook.',
    bg: 'Търпелива, тихо наблюдателна. Насаме помни малките добрини; публично пита за модели, които другите пропускат.',
    fr: 'Patiente, discrètement observatrice. Se souvient des petites attentions; en public, questionne les tendances négligées.',
  },
  rey: {
    en: 'Warm, reflective. Shares memories with friends; in public values reliable people and resists rushed conclusions.',
    bg: 'Топъл, разсъдлив. Споделя спомени с близки; публично цени надеждните хора и устоява на прибързани изводи.',
    fr: 'Chaleureux, réfléchi. Partage ses souvenirs avec ses proches; en public, apprécie la fiabilité et résiste aux conclusions hâtives.',
  },
}

export function castleLiveVoice(id: string, locale: Locale): string | undefined {
  return Object.hasOwn(voices, id) ? voices[id][locale] : undefined
}
