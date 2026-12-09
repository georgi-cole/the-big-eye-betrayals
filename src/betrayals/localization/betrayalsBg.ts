import { IS_BETRAYALS_QA_BUILD } from '../qaBuild'
import { characterPersonalityBg } from '../characterPersonality'
import { numberGuessQuestionsBg } from './numberGuessQuestionsBg'
import { numberTriviaQuestionsBg } from './numberTriviaQuestionsBg'
import { betrayalsStrategyChallengesBg } from './strategyChallengesBg'
import { castleLifeBg } from './castleLifeBg'
import { confrontationBg } from './confrontationBg'
import { intelConnectionsBg } from './intelConnectionsBg'
import { castleChallengeGameplayBg } from './castleChallengeGameplayBg'
import { gridOfLuckEventsBg } from './gridOfLuckEventsBg'
import { challengePrizesBg } from './challengePrizesBg'
import { betrayalsHandbookBg } from './handbookBg'
import { betrayalsTutorialBg } from './tutorialBg'
import { percentagePromptsA } from './percentagePromptsA'
import { percentagePromptsB } from './percentagePromptsB'
import { percentagePromptsC } from './percentagePromptsC'
import { quickTapBg } from './quickTapBg'
import { betrayalsNarrativeBg } from './narrativeBg'
import { betrayalsRoundAndGamesBg } from './roundAndGamesBg'
import { roundTableVoicesBg } from './roundTableVoices'
import { betrayalsSeasonBg } from './seasonBg'
import { settingsAndStoreBg } from './settingsAndStoreBg'
import { betrayalsSocialBg } from './socialBg'
import { roleStrategyBg } from './roleStrategyBg'
import { roleJudgmentBg } from '../roleJudgmentCopy'
import { dayMeetingsBg } from './dayMeetingsBg'

const qaFollowupBg = Object.fromEntries([
  ['Alliance vote conversations', 'Разговори за гласуването в съюза'],
  ['Consult Dex, Bea and Rey', 'Посъветвай се с Декс, Беа и Рей'],
  [
    'Open your alliance and consult it. Compare each guest’s first choice and willingness to back another name. Ask a member about the vote in Social, then check their Inbox messages.',
    'Отвори съюза и се посъветвай с него. Сравни първия избор на всеки и готовността му да подкрепи друг кандидат. Попитай член за вота в „Социални“ и провери входящите съобщения.',
  ],
  ['Guest-initiated conversations', 'Разговори, започнати от гостите'],
  ['Ash asks about Mimi', 'Аш пита за Мими'],
  ['Blue talks after the vote', 'Блу говори след вота'],
  [
    'Ask the guest what they mean. Read how the reply follows the opening topic.',
    'Попитай госта какво има предвид. Виж как отговорът продължава започнатата тема.',
  ],
  ['Round Table pacing', 'Темпо на Кръглата маса'],
  ['Question Pax about the vote', 'Попитай Пакс за вота'],
  [
    'Watch the pause between messages. Use Ask at the table, select Pax, and ask for a reason. Compare the reply about Finn and Remy.',
    'Проследи паузата между репликите. Избери въпрос на масата, посочи Пакс и попитай за причината. Сравни отговора за Фин и Реми.',
  ],
  ['Betrayer alliances', 'Съюзи на предателите'],
  ['Teammates only', 'Само съотборници'],
  ['Mixed membership', 'Смесен съюз'],
  [
    'Found an alliance with Mimi and Dex, then open it to see the separate Conclave action cards. In Mixed membership, invite Mimi and Kian together and compare the available actions. Try Mimi and another guest to see how a refusal works.',
    'Основи съюз с Мими и Декс и го отвори, за да видиш отделните действия на Конклава. В смесения сценарий покани Мими и Киан заедно и сравни действията. Опитай с Мими и друг гост, за да видиш какво става при отказ.',
  ],
  ['Witnessed shield request', 'Молба от свидетел на награждаването'],
  ['Open Ash’s request', 'Отвори молбата на Аш'],
  [
    'Read how Ash explains seeing you claim the shield.',
    'Прочети как Аш обяснява, че те е видял да вземаш щита.',
  ],
  ['Conclave seating', 'Гости на масата на Конклава'],
  ['Watch the Conclave', 'Виж Конклава'],
  [
    'Compare the full table and the close-up when a guest speaks.',
    'Сравни общия план и близкия кадър на говорещия гост.',
  ],
  ['Conclave action cards', 'Действия на Конклава'],
  ['Replan after Immunity', 'Промени плана след имунитет'],
  ['Open the Conclave alliance', 'Отвори съюза на Конклава'],
  [
    'Try public cover and a banishment plan in the same day. Use Replan after Immunity to replace a target who just became safe.',
    'Опитай прикритие пред всички и план за прогонване в един и същи ден. Избери „Промени плана след имунитет“, за да замениш гост, който току-що е спечелил имунитет.',
  ],
  [
    'Play a cutscene or open a ready-made Conclave alliance. Use your browser’s Back button to return here.',
    'Пусни сцена или отвори готов съюз на Конклава. Върни се тук с бутона „Назад“ на браузъра.',
  ],
  [
    'Each launch opens a fresh season at the point you need. Use your browser’s Back button to return here and try another case.',
    'Всеки сценарий отваря нов сезон в подходящия момент. Върни се тук с бутона „Назад“ на браузъра, за да опиташ друг сценарий.',
  ],
  [
    'Simulated recharge ads · {used}/{limit} used',
    'Тестови реклами за презареждане · използвани {used}/{limit}',
  ],
  ['Reset test ads', 'Нулирай тестовите реклами'],
  ['Ridge view at night', 'Гледка от билото през нощта'],
  ['Ridge view at dawn', 'Гледка от билото по изгрев'],
  ['Castle gate at night', 'Портата на замъка през нощта'],
  ['Castle gate at dawn', 'Портата на замъка по изгрев'],
  ['Hotel from above', 'Поглед отгоре в хотелската стая'],
  ['Hotel at pillow height', 'Хотелската стая от нивото на възглавницата'],
  ['Courtyard at night', 'Дворът на замъка през нощта'],
  ['Courtyard at dawn', 'Дворът на замъка по изгрев'],
  ['West tower at night', 'Западната кула през нощта'],
  ['West tower at dawn', 'Западната кула по изгрев'],
  ['East wing at night', 'Източното крило през нощта'],
  ['East wing at dawn', 'Източното крило по изгрев'],
  ['Hotel from the foot of the bed', 'Хотелската стая откъм краката на леглото'],
  ['Hotel from beside the bed', 'Хотелската стая отстрани на леглото'],
  ['Castle and hotel artwork', 'Илюстрации на замъка и хотела'],
  [
    'Compare the new camera angles. Watch the castle windows and weather, and the weather framed by each bedroom window.',
    'Сравни новите ракурси. Проследи прозорците на замъка и времето навън, както и гледката през прозореца на всяка спалня.',
  ],
])

export const betrayalsBg: Readonly<Record<string, string>> = {
  ...betrayalsStrategyChallengesBg,
  ...characterPersonalityBg,
  Age: 'Възраст',
  Occupation: 'Професия',
  'What they shared': 'Какво сподели',
  'Talk privately': 'Поговорете насаме',
  '{guest} remembers that you made time to listen.':
    '{guest} помни, че отдели време за този разговор.',
  '{guest} remembers that you made time to listen to her.':
    '{guest} помни, че отдели време да я изслушаш.',
  '{guest} remembers that you made time to listen to him.':
    '{guest} помни, че отдели време да го изслушаш.',
  'I’ve given you one of my Night Shields. It’s yours for tonight.':
    'Дадох ти един от моите Нощни щитове. Твой е за тази нощ.',
  'I know I said I had no Night Shield earlier. Here. Take this one.':
    'Знам, че по-рано казах, че нямам Нощен щит. Ето, вземи този.',
  ...numberGuessQuestionsBg,
  ...numberTriviaQuestionsBg,
  ...betrayalsSeasonBg,
  ...castleLifeBg,
  ...confrontationBg,
  ...intelConnectionsBg,
  ...betrayalsHandbookBg,
  ...challengePrizesBg,
  ...betrayalsTutorialBg,
  ...betrayalsNarrativeBg,
  ...castleChallengeGameplayBg,
  ...betrayalsRoundAndGamesBg,
  ...roundTableVoicesBg,
  ...quickTapBg,
  ...percentagePromptsA,
  ...percentagePromptsB,
  ...percentagePromptsC,
  ...betrayalsSocialBg,
  ...roleStrategyBg,
  ...roleJudgmentBg,
  ...dayMeetingsBg,
  ...settingsAndStoreBg,
  ...gridOfLuckEventsBg,
  ...((import.meta.env.DEV || IS_BETRAYALS_QA_BUILD) && {
    'Open Castle QA': 'Отвори тестовото меню на замъка',
  }),
  ...(IS_BETRAYALS_QA_BUILD && {
    ...qaFollowupBg,
    'Simulate top-up': 'Симулирай зареждане',
    'QA Eyeros top-up: {title} added.': 'Тестово зареждане. Добавени са {title}.',
  }),
  'The Big Eye: Betrayals': 'The Big Eye: Предателства',
  Betrayals: 'Предателства',
  'Guest {alias}': 'Гост {alias}',
  'Choose your look': 'Избери визия',
  'Create profile': 'Създай профил',
  'Continue season': 'Продължи сезона',
  'Start season': 'Започни сезон',
  'Enter the castle. Decide whom to trust.': 'Влез в замъка. Реши на кого да се довериш.',
  'Share sheet opened.': 'Менюто за споделяне е отворено.',
  'Link copied.': 'Връзката е копирана.',
  'Sharing is unavailable in this browser.': 'Този браузър не поддържа споделяне.',
  'The link could not be shared.': 'Връзката не можа да бъде споделена.',
  'Lighting the castle lanterns…': 'Фенерите в замъка светват…',
  Profile: 'Профил',
  'Your name': 'Твоето име',
  Rules: 'Правила',
  Store: 'Магазин',
  'Account sign-in': 'Вход в акаунта',
  'Resume previous season': 'Продължи предишния сезон',
  'View season result': 'Виж резултата от сезона',
  'Season actions': 'Действия в сезона',
  Home: 'Начало',
  Social: 'Общуване',
  Inbox: 'Входящи',
  Settings: 'Настройки',
  '{count} unread': 'Непрочетени: {count}',
  'Faux TV': 'Екран на замъка',
  Day: 'Ден',
  'Day {day}': 'Ден {day}',
  'Immunity Challenge': 'Изпитание за имунитет',
  'Safety Challenge': 'Изпитание за щитове',
  'Forfeit challenge': 'Откажи се от изпитанието',
  'Return to countdown': 'Към отброяването',
  'Return to game': 'Върни се в играта',
  'Forfeit {game}?': 'Да се откажеш ли от „{game}“?',
  'Your score will be recorded as zero. The rest of the cast will complete the challenge.':
    'Получаваш нула точки. Останалите участници ще довършат изпитанието.',
  'Keep playing': 'Продължи да играеш',
  'Confirm forfeit': 'Потвърди отказа',
  Continue: 'Продължи',
  Back: 'Назад',
  Close: 'Затвори',
  Play: 'Играй',
  Skip: 'Пропусни',
  Cancel: 'Отказ',
  Confirm: 'Потвърди',
  'Round Table': 'Кръгла маса',
  Conclave: 'Конклав',
  Breakfast: 'Закуска',
  Night: 'Нощ',
  Dawn: 'Разсъмване',
  Finale: 'Финал',
  'Open Intel': 'Досие',
  'My Pulse': 'Моят пулс',
  'Night Shield': 'Нощен щит',
  'Full Immunity': 'Пълен имунитет',
  'Castle Handbook': 'Наръчник на замъка',
  'Hall of Fame': 'Зала на славата',
  'Drama Mode': 'Режим „Драма“',
  'Reality Mode': 'Режим „Риалити“',
  Loyal: 'Лоялен',
  Betrayer: 'Предател',
  Loyals: 'Лоялни',
  Betrayers: 'Предатели',
  Energy: 'Енергия',
  Influence: 'Влияние',
  Info: 'Информация',
  Loading: 'Зареждане',
  Season: 'Сезон',
  'Season shortcuts': 'Меню на сезона',
  'Season status': 'Ход на сезона',
  'Open My Pulse': 'Отвори „Моят пулс“',
  'Open Store': 'Отвори магазина',
  'Cast seats': 'Места на участниците',
  'Contestant roster': 'Участници',
  left: 'остават',
  pot: 'в наградния фонд',
  Spectator: 'Наблюдател',
  'This device could not save your progress.': 'Устройството не успя да запази напредъка ти.',
  'Retry purchase': 'Опитай покупката отново',
  'Banish Again': 'Още едно прогонване',
  'Finale statements': 'Изказвания на финала',
  'Back {name}': 'Подкрепи {name}',
  'Question {name}': 'Постави под съмнение {name}',
  'Night Shield winners are marked. They may have passed their shields on in secret.':
    'Отличени са спечелилите нощен щит. Те може тайно да са го предали на друг.',
  'You must sit out one challenge today. Play Immunity or save your energy for the Shield Trial.':
    'Днес трябва да пропуснеш едно изпитание. Играй за имунитет или си запази силите за щитовете.',
  'Save energy for shields': 'Запази сили за щитовете',
  'Your first ballot counts twice.': 'Първият ти глас се брои за два.',
  'Double this nomination': 'Удвои този глас',
  'Out of Energy': 'Енергията ти свърши',
  'Reply unavailable': 'Не можеш да отговориш',
  'Not enough {resource}': 'Недостатъчен ресурс: {resource}',
  'This reply costs {cost} {resource}.': 'За този отговор са нужни {cost} т. {resource}.',
  'Back to Inbox': 'Към входящите',
  'Castle conversation': 'Разговор в замъка',
  'Castle Role request': 'Молба за специална роля',
  "I'll keep it in mind": 'Ще го имам предвид',
  'Decline request': 'Отклони молбата',
  'They suggest considering {target}.': 'Предлагат да обмислиш {target}.',
  'Make the promise': 'Дай обещание',
  'They approached you privately about your Castle Role.':
    'Поискаха съдействие насаме за твоята специална роля.',
  "You declined {name}'s request.": 'Отклони молбата на {name}.',
  'You made a conditional promise to {name}.': 'Даде условно обещание на {name}.',
  'You told {name} you would consider their request.': 'Каза на {name}, че ще обмислиш молбата.',
  'Private check-in': 'Разговор насаме',
  'Take a walk': 'Разходете се',
  Pass: 'Пропусни',
  'Alliance proposal': 'Предложение за съюз',
  'Work together': 'Приеми съюза',
  'Stay friendly': 'Запазете добрите отношения',
  'Vote plan': 'План за гласуване',
  'Agree to the plan': 'Приеми плана',
  'Hear them out': 'Изслушай',
  'Night Shield question': 'Въпрос за нощния щит',
  'Say I have one': 'Кажи, че имаш щит',
  'Say I have none': 'Кажи, че нямаш щит',
  'Keep it private': 'Запази в тайна',
  'Night Shield talk': 'Разговор за нощния щит',
  Acknowledge: 'Разбрах',
  'Night Shield received': 'Получи нощен щит',
  'Dismiss message': 'Затвори съобщението',
  'An ally needs a shield': 'Съюзник има нужда от щит',
  'Give a Night Shield': 'Дай нощен щит',
  'Keep my shield': 'Запази щита си',
  'I’m holding on to it for tonight.': 'Ще го запазя за тази нощ.',
  'I might pass it on if someone I trust needs it.':
    'Може да го дам, ако потрябва на някого, на когото вярвам.',
  'I’m keeping my plans to myself.': 'Предпочитам да запазя плановете си в тайна.',
  'You had a moment to talk.': 'Намерихте време да поговорите.',
  'They held back. There may be another side to hear.':
    'Нещо остана недоизказано. Може би си струва да чуеш и другата страна.',
  'Their firsthand account is in Intel.': 'Разказът на очевидец е в досието.',
  'Their secondhand account is in Intel.': 'Разказът от втора ръка е в досието.',
  'Your sighting is in Intel.': 'Наблюдението ти е в досието.',
  'You let the moment pass.': 'Остави момента да отмине.',
  'You passed a Night Shield to {name} in private.': 'Тайно даде нощен щит на {name}.',
  'You kept your Night Shield.': 'Запази нощния си щит.',
  'You told {name} you have a Night Shield.': 'Каза на {name}, че имаш нощен щит.',
  'You told {name} you have no Night Shield.': 'Каза на {name}, че нямаш нощен щит.',
  'You kept your Night Shield status private with {name}.':
    'Не каза на {name} дали имаш нощен щит.',
  'The handoff from {name} was recorded in your private notes.':
    'Записа в личните си бележки, че {name} ти предаде щита.',
  'You heard what {name} had to say.': 'Изслуша какво имаше да каже {name}.',
  'You let {name} go.': 'Приключи разговора с {name}.',
  '{name} shared their suspicion of {target}.': '{name} сподели подозренията си за {target}.',
  'You heard {name} out and left the offer open.':
    'Изслуша {name} и остави предложението отворено.',
  'You and {name} agreed to back a vote for {target}.':
    'С {name} се разбрахте да гласувате срещу {target}.',
  'You and {name} agreed to look out for each other.':
    'С {name} се разбрахте да се пазите взаимно.',
  'Your quiet conversation with {name} earned some trust.':
    'Разговорът насаме с {name} засили доверието помежду ви.',
  "Here. Take it. You're covered tonight.": 'Ето, вземи го. Тази нощ си на сигурно място.',
  "I'm not handing it over.": 'Няма да се разделя с него.',
  'My Pulse feature': 'Функция на „Моят пулс“',
  'Open in Intel': 'Отвори в досието',
  'Continue in Intel': 'Продължи в досието',
  Response: 'Отговор',
  'Request the shield': 'Поискай щита',
  'Ask about shield plans': 'Попитай за плановете с щита',
  'Counter in Social': 'Предложи друго в „Общуване“',
  'Incoming interactions': 'Входящи разговори',
  'Incoming Interactions': 'Входящи разговори',
  'Close inbox': 'Затвори входящите',
  '{count} to answer': 'За отговор: {count}',
  'All caught up': 'Няма чакащи отговори',
  'Reply required': 'Очаква се отговор',
  'Change of Plan': 'Промяна в плана',
  'Two Offers': 'Две предложения',
  New: 'Ново',
  'Reality Mode feature': 'Функция на режим „Риалити“',
  'Unlock {feature}': 'Отключи {feature}',
  'Remove from comparison': 'Премахни от сравнението',
  Finish: 'Място',
  'Raw score': 'Точки',
  'Round bank': 'Банка',
  "The highest final-round bank wins. Other places follow elimination order. Banks are shown for each guest's last round.":
    'Печели най-голямата банка във финалния кръг. Останалите места следват реда на отпадане. За всеки гост е показана банката от последния му кръг.',
  'Finish order follows the challenge outcome. The raw score is shown separately.':
    'Местата се определят от крайния резултат на изпитанието. Точките от играта са показани отделно.',
  'Choose another account.': 'Избери още един разказ.',
  '{count} event': '{count} събитие',
  '{count} events': '{count} събития',
  '{name} · witness': '{name} · свидетел',
  '{name} · watch {guest}': '{name} · наблюдава {guest}',
  '{name} · vote for {guest}': '{name} · вот срещу {guest}',
  '{name} · vote agreement': '{name} · уговорка за гласуване',
  'Social resources': 'Ресурси за общуване',
  'Alliance proposals and decisions': 'Предложения и решения за съюзи',
  'Alliance proposals and votes': 'Предложения за съюзи и гласувания',
  Messages: 'Съобщения',
  History: 'История',
  'No incoming interactions.': 'Нямаш входящи разговори.',
  Today: 'Днес',
  Intel: 'Досие',
  Commitments: 'Уговорки',
  'Your season journal is ready.': 'Дневникът на сезона е готов.',
  'Personal pact': 'Лична уговорка',
  You: 'Ти',
  Guest: 'Гост',
  'Waiting for the next Social phase': 'Очаква се следващата фаза за общуване',
  Declined: 'Отказано',
  'Account added to Intel': 'Разказът е добавен в досието',
  'Could not see enough': 'Няма достатъчно наблюдения',
  'No longer applicable': 'Вече не е в сила',
  'They kept the agreement': 'Спазиха уговорката',
  'They changed their vote': 'Промениха гласа си',
  'Awaiting the vote': 'Очаква се гласуването',
  'Outcome unclear': 'Изходът е неясен',
  'Your alliances, vote agreements and witness arrangements will appear here.':
    'Тук ще виждаш съюзите си, уговорките за гласуване и договорките със свидетели.',
  'Season log': 'Дневник на сезона',
  'Open season log': 'Отвори дневника на сезона',
  'Unlock My Pulse': 'Отключи „Моят пулс“',
  'Keep your intel, agreements and private notes together in My Pulse.':
    'Пази сведенията, уговорките и личните си бележки на едно място в „Моят пулс“.',
  'My Pulse sections': 'Раздели на „Моят пулс“',
  'New intel today': 'Нови сведения днес',
  'New intel': 'Нови сведения',
  Save: 'Запази',
  Saved: 'Запазено',
  'Saved only': 'Само запазените',
  'Filter intel by guest': 'Филтрирай сведенията по участник',
  'All guests': 'Всички участници',
  'Compare accounts': 'Сравни разказите',
  Clear: 'Изчисти',
  'Private notes': 'Лични бележки',
  'Round Table ballots': 'Гласове от Кръглата маса',
  'voted for': 'гласува срещу',
  Compare: 'Сравни',
  'Ask to testify': 'Поискай свидетелство',
  'Leave the castle?': 'Да напуснеш ли замъка?',
  'Stay in the castle': 'Остани в замъка',
  'Save to pick up where you left off. Abandoning ends this season and sends you back to Day 1 in a new season.':
    'Запази напредъка си, за да продължиш по-късно. Ако се откажеш, този сезон приключва и ще започнеш нов от Ден 1.',
  'Save for later': 'Запази за по-късно',
  'Abandon the castle': 'Откажи се от сезона',
  'Recharge Social Energy': 'Възстанови енергия за общуване',
  'You have used all {limit} ad recharges for today.':
    'Достигна лимита от {limit} зареждания с реклама за деня.',
  'Back to rewind': 'Към връщането назад',
  'A second chance': 'Втори шанс',
  'A short break': 'Кратка пауза',
  'Your season will continue automatically.': 'Сезонът ти ще продължи автоматично.',
  'Watch an ad to return to the Round Table. Leaving ends your stay in the castle.':
    'Гледай реклама, за да се върнеш на Кръглата маса. Ако напуснеш, участието ти в замъка приключва.',
  'Watch an ad to return to dawn. Leaving ends your stay in the castle.':
    'Гледай реклама, за да се върнеш в началото на деня. Ако напуснеш, участието ти в замъка приключва.',
  'Opening ad…': 'Рекламата се зарежда…',
  'Rewind to Round Table': 'Върни се на Кръглата маса',
  'Replay the final challenge': 'Изиграй отново последното изпитание',
  'Watch an ad to replay the final challenge. Leaving ends your stay in the castle.':
    'Гледай реклама, за да изиграеш отново последното изпитание. Ако напуснеш, престоят ти в замъка приключва.',
  'Rewind to dawn': 'Върни се в началото на деня',
  'Reverse time': 'Върни времето назад',
  'Last place': 'Последно място',
  'Keep this result': 'Запази този резултат',
  'You finished last. Watch an ad to replay this challenge once before the result is locked in.':
    'Завърши на последно място. Гледай реклама, за да повториш предизвикателството веднъж, преди резултатът да бъде записан.',
  'Replay interrupted': 'Повторният опит беше прекъснат',
  'Your replay was interrupted. You can keep the result of your first attempt.':
    'Повторният ти опит беше прекъснат. Можеш да запазиш резултата от първия си опит.',
  'Could not save your challenge result. Please try again.':
    'Резултатът от предизвикателството не беше запазен. Опитай отново.',
  'The ad did not finish. You can try again.': 'Рекламата не приключи. Можеш да опиташ отново.',
  'The season has moved on. This reward is no longer available.':
    'Сезонът продължи и тази награда вече не е налична.',
  'The reward could not be applied. Please try again.':
    'Наградата не можа да бъде приложена. Опитай отново.',
  'Advertising privacy': 'Поверителност на рекламите',
  'Leave the castle': 'Напусни замъка',
  'Private Conclave': 'Таен конклав',
  'A ward blocked your nomination. Choose another guest.':
    'Закрила спря номинацията ти. Избери друг участник.',
  'Your vote is for': 'Гласът ти е за',
  Sealed: 'Запечатано',
  'Safety Challenge results': 'Резултати от изпитанието за щитове',
  'Watch ad to reveal shield winners': 'Гледай реклама, за да разбереш кой спечели щитовете',
  'You privately revealed the Night Shield winners.': 'Само ти виждаш кой спечели нощните щитове.',
  Standings: 'Класиране',
  Contestant: 'Участник',
  Place: 'Място',
  Shield: 'Щит',
  Hidden: 'Скрито',
  Murdered: 'Убит',
  'Season pot': 'Награден фонд на сезона',
  Payouts: 'Печалби',
  'was nearby.': 'беше наблизо.',
  'Profile traits': 'Черти на характера',
  'Unlock with Reality Mode or VIP': 'Отключи с режим „Риалити“ или VIP',
  'Based on what you’ve seen so far.': 'Според наблюденията ти досега.',
  Tied: 'Равенство',
  'Purchased Night Shield': 'Купен нощен щит',
  '2 Night Shields': 'Два нощни щита',
  'Won a Night Shield': 'Спечели нощен щит',
  'Eliminated at Night': 'Отстранен през нощта',
  'Tied in the runoff': 'С равен брой гласове',
  Asleep: 'Спи',
  'These standings show who won the Night Shields. Players can pass them on privately before the first vote.':
    'Класирането показва кой спечели нощните щитове. Участниците могат тайно да ги предадат на друг преди първото гласуване.',
  'Night Shields can be passed on in Social before the first vote.':
    'Можеш да предадеш нощен щит в „Общуване“ преди първото гласуване.',
  'Adjusted time': 'Коригирано време',
  Score: 'Резултат',
  Forfeit: 'Отказ',
  'Shield result hidden': 'Резултатът за щита е скрит',
  Won: 'Спечелен',
  'Can we take a turn around the gallery? I want to talk away from the rest of the room.':
    'Ще се разходим ли из галерията? Искам да поговорим далеч от останалите.',
  'Everyone talks louder when the doors open. I would rather hear what you think one on one.':
    'Щом се отворят вратите, всички надвикват останалите. Предпочитам да чуя какво мислиш насаме.',
  'I could use a friendly face for a minute. Would you walk with me?':
    'Ще ми дойде добре малко приятна компания. Ще се разходим ли?',
  'I saw you across the room and figured we could both use a quieter conversation.':
    'Видях те от другия край на залата. Май и на двама ни ще ни се отрази добре да си поговорим на тихо.',
  'I thought about our last conversation. Come sit for a minute?':
    'Мислих за последния ни разговор. Ще седнеш ли при мен за минутка?',
  'I meant what I said last time. We should keep talking while we can.':
    'Говорех сериозно миналия път. Нека продължим да си говорим, докато можем.',
  'I want someone to check my thinking before the next vote. If you can do that for me, I can do it for you.':
    'Искам някой да ми каже дали разсъждавам трезво преди следващия вот. Ако ми помогнеш, и аз ще ти върна услугата.',
  'Let us compare notes before someone else writes our story for us.':
    'Нека сверим впечатленията си, преди някой друг да реши какво да мислим.',
  'It feels easier to talk to you than anyone else here. Would you be willing to look out for each other?':
    'С теб ми е по-лесно да говоря, отколкото с когото и да е тук. Ще се пазим ли взаимно?',
  'I keep coming back to what you told me. I would like us to work together.':
    'Все се връщам към това, което ми каза. Искам да действаме заедно.',
  'I am leaning toward {target}. If you see the same thing I do, we can go into the vote together.':
    'Мисля да гласувам срещу {target}. Ако и ти виждаш това, което виждам аз, можем да гласуваме заедно.',
  'I want to vote for {target}. I am telling you first because I could use a second voice.':
    'Искам да гласувам срещу {target}. Първо го казвам на теб, защото имам нужда от подкрепа.',
  'I could be missing something, but I keep coming back to {target}. Would you put your name beside mine?':
    'Може нещо да ми убягва, но все се връщам към {target}. Ще застанеш ли до мен?',
  'I have not told anyone else this yet. I think we should look at {target} together.':
    'Още не съм казвал това на никого. Мисля, че трябва заедно да обърнем внимание на {target}.',
  'I kept turning over what we talked about. For me, it still comes down to {target}. Are you with me?':
    'Все премислям разговора ни. Продължавам да подозирам {target}. С мен ли си?',
  'We agreed to keep each other in the loop. The name I keep hearing is {target}. I am considering it.':
    'Разбрахме се да си казваме какво става. Все чувам името на {target}. Обмислям го.',
  '{previous} is safe. We promised each other a vote, so let’s talk about {target}.':
    '{previous} е в безопасност. Обещахме да гласуваме заедно. Хайде да поговорим за {target}.',
  'Our plan for {previous} is off the table. I’d like to move the vote to {target}.':
    'Планът ни за {previous} отпада. Искам да насочим вота към {target}.',
  'Now that {previous} is protected, what do you think of {target}? I wanted to ask you first.':
    'Щом {previous} вече е защитен, какво мислиш за {target}? Исках първо теб да попитам.',
  'I think I’m exposed tonight. Would you trust me with your Night Shield?':
    'Май съм в опасност тази нощ. Би ли ми поверил нощния си щит?',
  'If you can spare your shield, I could use it tonight. This stays between us.':
    'Ако щитът ти е излишен, може да ми потрябва довечера. Това остава между нас.',
  'I could use your help getting through tonight. Would you pass me your shield?':
    'Тази нощ ще ми трябва помощ. Ще ми дадеш ли щита си?',
  'Before we vote, do you have a Night Shield?': 'Преди да гласуваме, кажи ми, имаш ли нощен щит?',
  'If things go badly tonight, are you covered? Did you get a Night Shield?':
    'Защитен ли си, ако тази нощ нещата се объркат? Получи ли нощен щит?',
  'Can I ask you something in private? Are you holding one of the Night Shields?':
    'Може ли да те питам нещо насаме? У теб ли е някой от нощните щитове?',
  'It’s hard to tell who’s safe tonight. Do you have a Night Shield?':
    'Трудно е да се разбере кой е в безопасност тази нощ. Имаш ли нощен щит?',
  'I saw you win a Night Shield. Are you keeping it for tonight?':
    'Видях, че спечели нощен щит. Ще го запазиш ли за довечера?',
  'You won a shield out there. Do you still have it?': 'Спечели щит в изпитанието. Още ли е у теб?',
  'Can I ask you something in private? Did you keep the Night Shield you won?':
    'Може ли да те питам нещо насаме? Запази ли нощния щит, който спечели?',
  'I saw you win a shield. Between us, are you still covered tonight?':
    'Видях, че спечели щит. Между нас казано, още ли имаш защита за довечера?',
}
