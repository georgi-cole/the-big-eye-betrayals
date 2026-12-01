import {
  damerauLevenshtein,
  FUZZY_THRESHOLD_RATIO,
  isAcceptedGuess,
  normalizeForMatching,
} from './fuzzy'
import { getFinalNameHintText, getHintText } from './hints'
import type { FigureRow } from './model'
import first from './data/famous_figures_bg_1_67.json'
import middle from './data/famous_figures_bg_68_134.json'
import last from './data/famous_figures_bg_135_200.json'

export const famousFiguresBg: Readonly<Record<string, readonly string[]>> = {
  ...first,
  ...middle,
  ...last,
}

export const famousFiguresCluesBg: Readonly<Record<string, string>> = {
  'A well-known fictional character from Disney.': 'Известен измислен герой от света на „Дисни“.',
  'A well-known fictional character from Fairy tale.': 'Известен герой от приказка.',
  'A well-known fictional character from Literature.': 'Известен герой от литературата.',
  'A well-known fictional character from Nickelodeon.': 'Известен измислен герой от „Никелодеон“.',
  'A well-known fictional character from Television.': 'Известен измислен герой от телевизията.',
  'A well-known fictional character from Looney Tunes.': 'Известен герой от „Шантави рисунки“.',
  'A well-known fictional character from Animation.': 'Известен анимационен герой.',
  'A well-known fictional character from Comics.': 'Известен герой от комиксите.',
  'A famous character from video games.': 'Прочут герой от видеоигрите.',
  'A well-known fictional character from Anime.': 'Известен герой от аниме.',
  'A well-known fictional character from Toy.': 'Известен герой от света на играчките.',
  'A globally known superhero character.': 'Световноизвестен супергерой.',
  'A famous fictional antagonist.': 'Известен злодей от художествена история.',
  'A well-known fictional character from Star Wars.': 'Известен герой от „Междузвездни войни“.',
  'A well-known fictional character from Fantasy.': 'Известен герой от фентъзито.',
  'A well-known fictional character from Film.': 'Известен измислен герой от киното.',
  'A well-known fictional character from Christmas.': 'Известен герой от коледните истории.',
  'A famous figure from folklore and legend.': 'Прочут образ от фолклора и легендите.',
  'A famous character from anime.': 'Прочут герой от аниме.',
  'A famous figure from mythology.': 'Известен образ от митологията.',
  'A globally recognized music figure from modern pop culture.':
    'Световноизвестна фигура в съвременната популярна музика.',
  'A globally recognized music figure from 20th Century.':
    'Световноизвестна фигура в музиката на XX век.',
  'A globally recognized screen performer from modern pop culture.':
    'Световноизвестно лице от съвременната екранна култура.',
  'A globally recognized screen performer from 20th Century.':
    'Световноизвестно лице от екрана на XX век.',
  'A well-known fictional character from modern pop culture.':
    'Известен измислен герой от съвременната популярна култура.',
  'A widely known royal figure from modern pop culture.':
    'Широко известна фигура от съвременно кралско семейство.',
  'A widely known political figure from modern pop culture.':
    'Широко известна съвременна политическа фигура.',
  'A globally known religious figure from modern pop culture.':
    'Световноизвестна съвременна религиозна фигура.',
  'A globally known religious figure from Ancient.':
    'Световноизвестна религиозна фигура от древността.',
  'A famous figure from a work of art.': 'Прочут образ от произведение на изкуството.',
  'A globally recognized sports figure from modern pop culture.':
    'Световноизвестна фигура от съвременния спорт.',
}

const alternateNames: Readonly<Record<string, readonly string[]>> = {
  'scrooge mcduck': ['Чичо Скрудж', 'Скрудж'],
  moana: ['Моана'],
  genie: ['Джинът', 'Джин', 'Духът'],
  'winnie pooh': ['Уини Пух', 'Мечо-Пух'],
  tigger: ['Тигърчето', 'Тигърът'],
  'spongebob squarepants': ['Спондж Боб', 'Спонджбоб'],
  'patrick star': ['Патрик', 'Патрик Стар'],
  'squidward tentacles': ['Скуидуърд', 'Скуидвард'],
  'homer simpson': ['Хоумър', 'Хоумър Симпсон', 'Хомер Симпсън'],
  'bart simpson': ['Барт'],
  'lisa simpson': ['Лиса'],
  'marge simpson': ['Мардж'],
  'tom cat': ['Котаракът Том', 'Том Котаракът'],
  'jerry mouse': ['Мишокът Джери'],
  'shaggy rogers': ['Шаги', 'Шаги Роджърс'],
  'fred flintstone': ['Фред', 'Фред Флинстоун'],
  'super mario': ['Марио'],
  'princess peach': ['Пийч', 'Принцеса Праскова'],
  'sonic hedgehog': ['Соник', 'Соник Таралежът'],
  'ash ketchum': ['Аш', 'Аш Кетчъм'],
  spiderman: ['Човекът паяк', 'Спайдърмен', 'Спайдър Мен', 'Питър Паркър'],
  'iron man': ['Айрън Мен', 'Железен човек', 'Тони Старк'],
  'wonder woman': ['Уондър Уоман'],
  'black panther': ['Черна пантера'],
  wolverine: ['Върколакът', 'Лоуган'],
  yoda: ['Майстор Йода'],
  'princess leia': ['Лея', 'Лея Органа'],
  'lord voldemort': ['Волдемор', 'Волдеморт', 'Лорд Волдемор', 'Том Риддъл'],
  'frankenstein s monster': ['Франкенщайн'],
  r2d2: ['Арту Диту', 'Р2-Д2'],
  c3po: ['Си Трипио', 'Си-3ПиО', 'Ц-3ПО'],
  'captain jack sparrow': ['Джак Спароу'],
  'santa claus': ['Дядо Коледа', 'Санта Клаус', 'Дядо Мраз'],
  'easter bunny': ['Великденското зайче', 'Великденският заек'],
  minion: ['Миньон', 'Миньоните'],
  'captain america': ['Стив Роджърс'],
  'michael jackson': ['Майкъл', 'Майкъл Джексън'],
  'celine dion': ['Селин'],
  'arnold schwarzenegger': ['Арнолд', 'Шварценегер'],
  'leonardo dicaprio': ['Леонардо ди Каприо', 'Ди Каприо'],
  'queen elizabeth ii': ['Елизабет II', 'Елизабет Втора', 'Кралица Елизабет'],
  'pope francis': ['Франциск'],
  'jesus christ': ['Исус', 'Иисус', 'Иисус Христос'],
  'mona lisa': ['Джокондата'],
  'cristiano ronaldo': ['Кристиано', 'Роналдо'],
}

const titles = new Set([
  'господин',
  'граф',
  'кралица',
  'крал',
  'лейди',
  'лорд',
  'папа',
  'принцеса',
  'принц',
])

export function normalizeFamousFiguresBgGuess(input: string) {
  if (!/\p{Script=Cyrillic}/u.test(input)) return normalizeForMatching(input)
  return input
    .normalize('NFKC')
    .toLowerCase()
    .replaceAll('ѝ', 'и')
    .replace(/[\p{P}\p{S}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function getFamousFiguresBgName(figure: FigureRow) {
  return famousFiguresBg[figure.normalizedName]?.[0] ?? figure.canonicalName
}

export function getFamousFiguresBgClue(figure: FigureRow) {
  return famousFiguresCluesBg[figure.baseClueFact] ?? figure.baseClueFact
}

export function getFamousFiguresBgHint(figure: FigureRow, hintIndex: number) {
  if (hintIndex < 1 || hintIndex > 4) return getHintText(figure, hintIndex)
  return famousFiguresBg[figure.normalizedName]?.[hintIndex] ?? getHintText(figure, hintIndex)
}

export function getFamousFiguresBgFinalHint(figure: FigureRow) {
  const localizedName = famousFiguresBg[figure.normalizedName]?.[0]
  if (!localizedName) return getFinalNameHintText(figure)
  const [first, afterTitle] = localizedName.split(/\s+/)
  if (afterTitle && titles.has(first.toLowerCase()))
    return 'Името след титлата започва с „' + afterTitle.slice(0, 2) + '“.'
  return 'Името започва с „' + first.slice(0, 2) + '“.'
}

export function isAcceptedFamousFiguresBgGuess(input: string, figure: FigureRow) {
  if (!/\p{Script=Cyrillic}/u.test(input)) return isAcceptedGuess(input, figure)
  const normalized = normalizeFamousFiguresBgGuess(input)
  if (!normalized) return false
  const targets = [
    getFamousFiguresBgName(figure),
    ...(alternateNames[figure.normalizedName] ?? []),
  ].map(normalizeFamousFiguresBgGuess)
  return targets.some((target) => {
    if (target.length <= 4) return normalized === target
    const distance = Math.max(1, Math.floor(target.length * FUZZY_THRESHOLD_RATIO))
    return damerauLevenshtein(normalized, target) <= distance
  })
}
