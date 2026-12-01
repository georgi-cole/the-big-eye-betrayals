import { useCallback } from 'react'
import { useI18n, type TranslationParams } from '../../i18n'
import { IS_BETRAYALS_EDITION } from '../betrayalsAppearance'
import { translateBetrayals } from './useBetrayalsLanguage'

const profileBg: Readonly<Record<string, string>> = {
  'Back to account': 'Назад към акаунта',
  'Back to wallet': 'Назад към портфейла',
  'Back to store': 'Назад към магазина',
  'Back to home': 'Назад към началото',
  'Back to profile': 'Назад към профила',
  'Back to game': 'Назад към играта',
  'Back to profiles': 'Назад към профилите',
  'Go back': 'Назад',
  'Back to looks': 'Назад към визиите',
  'Changing room': 'Гардеробна',
  'Choose your look': 'Избери визия',
  'Choose how you’ll appear at the castle.': 'Избери с каква визия ще влезеш в замъка.',
  'Choose this look': 'Избери тази визия',
  'Use this look': 'Използвай тази визия',
  'Your look applies when you start your next season.':
    'Визията ще се използва от следващия ти сезон.',
  'Look locked in': 'Визията е потвърдена',
  'Look chosen': 'Визията е избрана',
  'Now make it yours.': 'Сега създай своя профил.',
  'Saved for your next season.': 'Запазено за следващия ти сезон.',
  'Your next chapter': 'Следващата глава',
  Continue: 'Продължи',
  'Skip reveal': 'Пропусни',
  'Create your profile': 'Създай профил',
  '✏️ Edit Profile': 'Редактирай профила',
  'Saving updates your defaults for future seasons. Existing seasons keep their own contestant.':
    'Промените ще се използват от следващия ти сезон. Започнатите сезони запазват своя участник.',
  'Upload photo': 'Качи снимка',
  'Profile Photo': 'Профилна снимка',
  'Tap the camera to upload from your gallery':
    'Докосни камерата, за да избереш снимка от галерията си.',
  'Processing image…': 'Обработваме снимката…',
  'Processing image...': 'Обработваме снимката…',
  'Display Name': 'Име в играта',
  'Display name': 'Име в играта',
  'Your name in the house': 'Името ти в замъка',
  Age: 'Възраст',
  'e.g. 28': 'напр. 28',
  Location: 'Местоживеене',
  'City, State': 'Град, държава',
  'Sex (Reality storylines)': 'Пол за сюжетите в режим „Риалити“',
  'Select your sex': 'Избери пол',
  'Not specified - ask me in-game when needed': 'Без отговор. Играта ще те попита при нужда.',
  'Not specified — ask me in-game when needed': 'Без отговор. Играта ще те попита при нужда.',
  Male: 'Мъж',
  Female: 'Жена',
  Other: 'Друго',
  'Prefer not to say': 'Предпочитам да пропусна',
  'Delete Profile': 'Изтрий профила',
  'Delete Profile?': 'Да изтрия ли профила?',
  'Keep Profile': 'Запази профила',
  "Permanently remove {name} and this profile's saved games from this device.":
    'Профилът на {name} и запазените му игри ще бъдат окончателно изтрити от устройството.',
  '"{name}" and all of its saved games will be permanently removed from this device.':
    'Профилът на {name} и запазените му игри ще бъдат окончателно изтрити от устройството.',
  Cancel: 'Отказ',
  'Saving…': 'Запазваме…',
  'Save Profile': 'Запази профила',
  'Account sign-in is unavailable right now.': 'В момента не можеш да влезеш в акаунта си.',
  'This is a local preview. Live email delivery needs to be configured.':
    'Това е локална версия за преглед. Изпращането на имейли още не е настроено.',
  'Could not verify that code. Check it and try again.':
    'Не успяхме да потвърдим кода. Провери го и опитай отново.',
  'Could not send a sign-in code. Check your email address and try again.':
    'Не успяхме да изпратим код за вход. Провери имейл адреса и опитай отново.',
  'This is a local preview. Live {provider} sign-in needs to be configured.':
    'Това е локална версия за преглед. Входът чрез {provider} още не е настроен.',
  'Could not open sign-in. Please try again.':
    'Не успяхме да отворим екрана за вход. Опитай отново.',
  'Your sign-in account was deleted.': 'Акаунтът ти беше изтрит.',
  'Could not delete the account. Check your connection and try again.':
    'Не успяхме да изтрием акаунта. Провери връзката си и опитай отново.',
  'LOCAL PREVIEW': 'ЛОКАЛЕН ПРЕГЛЕД',
  'PLAYER ACCOUNT': 'ИГРОВИ АКАУНТ',
  'Your account': 'Твоят акаунт',
  'Account sign-in': 'Вход в акаунт',
  'To remove The Big Eye from your Apple sign-in list, open':
    'За да премахнеш The Big Eye от списъка си за вход с Apple, отвори',
  'Apple’s sign-in settings guide': 'указанията на Apple за настройките за вход',
  'Account sign-in is unavailable. You can play with a local profile.':
    'Входът в акаунт е недостъпен. Можеш да играеш с профил на това устройство.',
  'Checking sign-in…': 'Проверяваме входа…',
  'Signed in as {email}': 'Вход с {email}',
  'Finish your game profile': 'Завърши профила си',
  'Choose your character to get started.': 'Избери герой, за да започнеш.',
  'Create Profile': 'Създай профил',
  'Create another profile': 'Създай още един профил',
  'Manage profiles': 'Управление на профили',
  'Syncing profiles…': 'Синхронизираме профилите…',
  'Profiles synced.': 'Профилите са синхронизирани.',
  'You can sync up to {count} profiles. Open Manage profiles to make room.':
    'Можеш да синхронизираш до {count} профила. Освободи място от „Управление на профили“.',
  'Couldn’t sync profiles. Check your connection and try again.':
    'Не успяхме да синхронизираме профилите. Провери връзката си и опитай отново.',
  'Retry sync': 'Опитай отново',
  'Profile details sync across devices. Photos and saved games stay on this device.':
    'Данните от профила се синхронизират между устройствата. Снимките и запазените игри остават на това устройство.',
  'Signed out.': 'Излезе от акаунта си.',
  'Could not finish signing out. Please try again.':
    'Не успяхме да завършим излизането. Опитай отново.',
  'Sign out': 'Изход',
  'Delete sign-in account': 'Изтрий акаунта',
  'Enter the six-digit code sent to {email}.': 'Въведи шестцифрения код, изпратен на {email}.',
  'Sign-in code': 'Код за вход',
  'Sign-in email': 'Имейл за вход',
  'Verify and sign in': 'Потвърди и влез',
  'Send sign-in code': 'Изпрати код за вход',
  'Back to sign-in options': 'Назад към начините за вход',
  'Sign in to sync up to three profiles across your devices.':
    'Влез, за да синхронизираш до три профила между устройствата си.',
  'Sign in with Apple': 'Вход с Apple',
  'Sign in with Google': 'Вход с Google',
  'Continue with email': 'Продължи с имейл',
  'Play without signing in': 'Играй без акаунт',
  'Privacy policy': 'Политика за поверителност',
  'Privacy policy.': 'Политика за поверителност.',
  'Delete sign-in account?': 'Да изтрия ли акаунта?',
  'This removes your online sign-in account and its synced profile copies. Your on-device profiles and saved games remain on this device.':
    'Ще изтрием онлайн акаунта ти и синхронизираните копия на профилите. Локалните профили и запазените игри остават на устройството.',
  'Delete account': 'Изтрий акаунта',
  'Keep account': 'Запази акаунта',
  'Select Profile': 'Избери профил',
  Hometown: 'Роден град',
  Profession: 'Професия',
  Zodiac: 'Зодия',
  'My profile': 'Моят профил',
  'Your story. Your style.': 'Твоята история. Твоят стил.',
  'About you': 'За теб',
  'Fun fact': 'Любопитен факт',
  Motto: 'Мото',
  "{name}'s selected look": 'Избраната визия на {name}',
  'Your new look is selected for the next season.': 'Новата ти визия е избрана за следващия сезон.',
  'Profile actions': 'Действия с профила',
  Profiles: 'Профили',
  'Keep up to three profiles.': 'Можеш да имаш до три профила.',
  'Select a profile to play as': 'Избери с кой профил да играеш',
  Account: 'Акаунт',
  Active: 'Активен',
  Select: 'Избери',
  'Edit profile {name}': 'Редактирай профила на {name}',
  'Delete profile {name}': 'Изтрий профила на {name}',
  'You can keep up to {count} profiles. Delete one to make room.':
    'Можеш да имаш до {count} профила. Изтрий един, за да освободиш място.',
  'Could not sync profiles. Open Account to retry.':
    'Не успяхме да синхронизираме профилите. Отвори „Акаунт“ и опитай отново.',
  'Create New Profile': 'Създай профил',
  'Switch Profile?': 'Да сменя ли профила?',
  'Switching to "{name}" will leave the current screen. Your saved season and Surveyeval progress stay attached to this profile.':
    'Преминаваш към профила на {name}. Запазеният сезон остава в текущия ти профил.',
  Switch: 'Смени профила',
  'Keep Playing': 'Продължи играта',
  'Resume saved game?': 'Да продължа ли запазената игра?',
  'This profile already has saved progress. Resume it now, or switch profiles without loading the saved game yet.':
    'Този профил има запазена игра. Можеш да я продължиш сега или само да смениш профила.',
  Resume: 'Продължи',
  'Not Now': 'По-късно',
  'Leave for Home?': 'Към началния екран?',
  'Returning home now will leave the current game in memory. Your latest autosave remains available from Play.':
    'Играта ти остава запазена. Можеш да я продължиш от началния екран.',
  'Go Home': 'Към началото',
  'Stay Here': 'Остани тук',
  '"{name}" and its data on this device will be permanently removed. Its synced account copy will also be deleted when you next connect with that account.':
    'Профилът на {name} и данните му на това устройство ще бъдат изтрити окончателно. Синхронизираното копие ще бъде изтрито при следващия вход в акаунта.',
  '"{name}" and all associated data on this device will be permanently removed.':
    'Профилът на {name} и всички свързани данни на това устройство ще бъдат изтрити окончателно.',
  Delete: 'Изтрий',
  'No looks are available yet.': 'Все още няма налични визии.',
  'Choose your character look': 'Избери визия на героя',
  'Previous look': 'Предишна визия',
  'Next look': 'Следваща визия',
  'The Envoy': 'Пратеникът',
  'The Heiress': 'Наследницата',
  'The Insider': 'Посветеният',
  'Look {number}': 'Визия {number}',
  'Ways to unlock this look': 'Начини да отключиш тази визия',
  'Open VIP market for all looks': 'Виж VIP за достъп до всички визии',
  or: 'или',
  'Open look market for 30,000 Eyeros': 'Виж как да отключиш визията за 30 000 Eyeros',
  'The Big Eye · Look market': 'The Big Eye · Визии',
  'Close market': 'Затвори магазина',
  'Your next look': 'Следващата ти визия',
  'Ready for your next chapter.': 'Готова за следващия ти сезон.',
  'One look. Two ways to make it yours.': 'Два начина да отключиш тази визия.',
  'This look is yours.': 'Тази визия вече е твоя.',
  'Already unlocked.': 'Вече е отключена.',
  'No repeat payments. Keep it for future seasons.':
    'Ще можеш да я използваш и през следващите сезони.',
  'Back to changing room': 'Назад към гардеробната',
  'Unlock method': 'Начин на отключване',
  'Open VIP marketplace': 'Отвори VIP магазина',
  'Every look': 'Всички визии',
  'This look · forever': 'Тази визия · завинаги',
  'Your wallet': 'Твоят портфейл',
  'Create your profile with a free look first, then return here to spend your earned Eyeros.':
    'Първо създай профил с безплатна визия. После можеш да се върнеш тук и да използваш спечелените Eyeros.',
  'You need {amount} more Eyeros. Earn them by playing seasons, or unlock every look with VIP.':
    'Трябват ти още {amount} Eyeros. Печелиш ги, като играеш сезони. С VIP получаваш всички визии.',
  'After unlocking: {amount} Eyeros': 'След отключването ще имаш {amount} Eyeros.',
  'Your profile changed. Close the market and try again.':
    'Профилът ти се промени. Затвори магазина и опитай отново.',
  'Unlock for {amount} Eyeros': 'Отключи за {amount} Eyeros',
  'Permanent on this profile. No gameplay advantage.':
    'Визията остава в този профил. Тя е козметична.',
  'About You': 'За теб',
  'A short bio or personal story': 'Кратка биография или лична история',
  'What do you do?': 'С какво се занимаваш?',
  'Flavor / Personality': 'Характер',
  'Personal Motto': 'Лично мото',
  'Your motto or catchphrase': 'Твое мото или любима реплика',
  'Fun Fact': 'Любопитен факт',
  'Something surprising about you': 'Нещо изненадващо за теб',
  'Zodiac Sign': 'Зодия',
  'e.g. Scorpio': 'напр. Скорпион',
  'Background / Family': 'Образование и семейство',
  Education: 'Образование',
  "e.g. Bachelor's in Psychology": 'напр. бакалавър по психология',
  'Family Status': 'Семейно положение',
  'e.g. Single, Married': 'напр. несемеен, женен',
  Kids: 'Деца',
  'e.g. Two kids, ages 5 and 8': 'напр. две деца на 5 и 8 години',
  Pets: 'Домашни любимци',
  'e.g. Two cats named Mochi and Boba': 'напр. две котки, Мочи и Боба',
  'Optional / Personal': 'Лични данни по избор',
  Religion: 'Религия',
  Sexuality: 'Сексуална ориентация',
  '{label} fields': 'Полета в „{label}“',
  'This information is optional and stored locally on your device.':
    'Можеш да пропуснеш тези данни. Те се пазят на устройството ти.',
  'Pregnancy role (optional)': 'Роля при бременност (по избор)',
  'Can become pregnant': 'Може да забременее',
  'Can cause pregnancy': 'Може да предизвика бременност',
  Both: 'И двете',
  'Used only for adult Reality pregnancy storylines. Leave unset to choose in-game when needed.':
    'Използва се за сюжетите с бременност в режим „Риалити“ за пълнолетни. Можеш да направиш избора и по време на игра.',
  Email: 'Имейл',
  '(optional)': '(по избор)',
  'Send me The Big Eye news and playtest invitations.':
    'Искам да получавам новини за The Big Eye и покани за тестови игри.',
  'Unsubscribe anytime.': 'Можеш да се отпишеш по всяко време.',
  'Loading email preferences… You can still save the rest of your profile.':
    'Зареждаме настройките за имейл. Междувременно можеш да запазиш останалата част от профила си.',
  'You can still save the rest of your profile.': 'Можеш да запазиш останалата част от профила си.',
  'Try again': 'Опитай отново',
  'Email could not be saved. Please try again.': 'Не успяхме да запазим имейла. Опитай отново.',
  'Enter a valid email address or leave it blank.':
    'Въведи валиден имейл адрес или остави полето празно.',
  'Your last email change could not be confirmed. Check your connection and try saving again.':
    'Не успяхме да потвърдим последната промяна на имейла. Провери връзката си и опитай да запазиш отново.',
  'Email preferences changed. Review the current choice before saving again.':
    'Настройките за имейл са променени. Провери текущия избор, преди да запазиш отново.',
}

export function useBetrayalsProfileText() {
  const { language } = useI18n()
  const bulgarian = IS_BETRAYALS_EDITION && language === 'bg-BG'
  return useCallback(
    (source: string, params?: TranslationParams) => {
      const lookNumber = bulgarian ? /^Look (\d+)$/.exec(source)?.[1] : undefined
      if (lookNumber)
        return translateBetrayals('en', profileBg['Look {number}'], { number: lookNumber })
      return translateBetrayals(
        'en',
        bulgarian ? (Object.hasOwn(profileBg, source) ? profileBg[source] : source) : source,
        params
      )
    },
    [bulgarian]
  )
}
