import { useId, useState } from 'react'
import {
  CASTLE_ROLE_CATALOG,
  ROLE_IMPACT_MIN_CAST,
  BALANCED_CASTLE_ROLE_COUNT,
  type CastleRoleId,
} from './castleRoles'
import { HOLD_WALL_FIRST_DAY } from './challengeRotation'
import { FINALE_CAST_SIZE, FINAL_SURVIVOR_COUNT } from './seasonPhases'
import { BALANCED_CONVERSION_MIN_CAST, BALANCED_START_BETRAYERS } from './conversionRules'
import { BETRAYALS_RESOURCE_HELP } from './socialResourcePresentation'
import { CONCLAVE_VOTE_PLANS_PER_DAY } from './dayMeetings'
import {
  INBOX_RECHARGE_ENERGY,
  LIVE_RECHARGE_ENERGY,
  SOCIAL_RECHARGE_ENERGY,
} from './socialResources'
import { BETRAYALS_SOCIAL_RECHARGE_DAILY_LIMIT } from '../services/ads/adDailyUsage'
import { castleRoleDescription } from './localization/castleRoleText'
import { useBetrayalsLanguage } from './localization/useBetrayalsLanguage'
import { IS_BETRAYALS_LIVE_HOSTED, IS_BETRAYALS_LIVE_LOCAL } from './qaBuild'
import { ROUND_TABLE_DISCUSSION_MINUTES } from './run'
import './betrayalsRules.css'

const chapters = [
  { key: 'loyal', bookmark: 'Loyals', title: 'The Loyal', illustration: 'loyal-wings.webp' },
  {
    key: 'betrayer',
    bookmark: 'Betrayers',
    title: 'The Betrayer',
    illustration: 'conclave-mantle.png',
  },
  {
    key: 'season',
    bookmark: 'The Season',
    title: 'A Day in the Castle',
    illustration: 'council.jpg',
  },
  { key: 'specials', bookmark: 'Specials', title: 'Specials', illustration: 'wax-envelope.webp' },
] as const

const roleGroups = [
  {
    title: 'Protection and investigation',
    roles: ['doctor', 'good-witch', 'illusionist', 'extrasense', 'columbus'],
  },
  {
    title: 'Voting and allegiance',
    roles: [
      'mayor',
      'politician',
      'bad-witch',
      'alpha-betrayer',
      'secret-betrayer',
      'dark-angel',
      'cursed',
      'change-of-heart',
    ],
  },
  { title: 'Departures and returns', roles: ['medium', 'last-will', 'kamikaze'] },
  { title: 'Life in the castle', roles: ['introvert', 'fatigued', 'diva'] },
] as const satisfies readonly { title: string; roles: readonly CastleRoleId[] }[]

const roleNotes: Partial<Record<CastleRoleId, string>> = {
  medium:
    'A returning guest keeps their history. Confirmation of loyalty describes the moment it was revealed, and does not prevent later suspicion.',
  doctor:
    'The ward lasts one night, works independently of shields and cannot be placed on the same guest on consecutive nights.',
  'good-witch': 'If the Conclave is recruiting, the spell does not spend its charge.',
  illusionist:
    'The new recipient can be a Betrayer. Immunity, shields and the Doctor’s ward still apply.',
  extrasense: 'The guest’s allegiance and role name remain private.',
  mayor: 'Your vote counts once during a runoff.',
  politician: 'The guest votes freely during a runoff.',
  kamikaze:
    'The mark is a public lead for investigation. It does not reveal allegiance or eliminate the guest.',
}

function HandbookSpecials() {
  const { t } = useBetrayalsLanguage()

  return (
    <>
      <section className="betrayals-rules__feature">
        <h4>{t('Drama Mode')}</h4>
        <p>
          {t(
            'Turn on Drama Mode before starting a season. Each new season deals {count} compatible Castle Roles, balancing protection, investigation and influence.',
            { count: BALANCED_CASTLE_ROLE_COUNT }
          )}
        </p>
        <p>
          {t(
            'If you receive a special role, your starting allegiance follows that role. A standard role leaves all Castle Roles with other guests. Earlier saved seasons keep the role cards and rules they began with.'
          )}
        </p>
      </section>
      <section className="betrayals-rules__section">
        <h4>{t('Castle Roles')}</h4>
        <p>
          {t(
            'Most powers close once fewer than {cast} guests remain. Some powers last until the Final Five, when all Castle Role powers end.',
            { cast: ROLE_IMPACT_MIN_CAST }
          )}
        </p>
        <div className="betrayals-rules__role-groups">
          {roleGroups.map(({ title, roles }) => (
            <details key={title} className="betrayals-rules__role-group">
              <summary>{t(title)}</summary>
              <dl>
                {roles.map((id) => {
                  const role = CASTLE_ROLE_CATALOG[id]
                  const note = roleNotes[id]
                  return (
                    <div key={id}>
                      <dt>{t(role.title)}</dt>
                      <dd>
                        {castleRoleDescription(id, t, true)}
                        {note && <span>{t(note)}</span>}
                      </dd>
                    </div>
                  )
                })}
              </dl>
            </details>
          ))}
        </div>
        <p>
          {t(
            'When the game offers your power, select the portraits or ready the power on screen, then confirm with Play. Tap a selected portrait again to clear it. Press Play with no selection to skip an optional power. The Castle Role icon opens your role card.'
          )}
        </p>
        <p>
          {t(
            'Most guests with a Loyal Castle Role can tell a guest privately using Reveal role in Social. That guest may tell others. The Diva’s role stays secret.'
          )}
        </p>
        <p>
          {t(
            'In Social, you can privately ask each guest once about their role. They may bluff or keep quiet.'
          )}
        </p>
        <p>
          {t(
            'After you share an active role, look for private planning cards in Social and requests in the Inbox. You can compare targets, keep a suggestion in mind or make a promise. Promises leave the choice with you when your power becomes available.'
          )}
        </p>
        <p>
          {t(
            'A guest may back a friend, question a claim, or change their mind after a public vote. Read their answer in Castle Wire or the Inbox before deciding whether to rely on them.'
          )}
        </p>
        <p>
          {t(
            'The Medium can ask whom to bring back. An ally in danger can ask the Illusionist to redirect the letter to one of two chosen decoys. Protection still applies.'
          )}
        </p>
        <p>
          {t(
            'When you reveal that you are the Extrasense, that guest can ask about a reading or suggest whom to check next. Share a reading privately in Social and find your dated readings in My Pulse under Intel. A reading tells you whether a Castle Role was present that night. You can check the same guest again.'
          )}
        </p>
        <p>
          {t(
            'If a guest claims to be the Doctor, ask them in Social to protect you or another guest. They decide whom to protect. Intel records what the guest claimed.'
          )}
        </p>
      </section>
      <section className="betrayals-rules__section">
        <h4>{t('Reality Mode and My Pulse')}</h4>
        <p>
          {t(
            'In Reality Mode, choose a guest in Social to observe them, ask around or set a lookout. My Pulse keeps your accounts, commitments and votes together.'
          )}
        </p>
        <p>
          {t(
            'By Day 2, you will have a first impression of each guest. What you see, who you talk to and what guests say at the Round Table can change it.'
          )}
        </p>
      </section>
      {(IS_BETRAYALS_LIVE_HOSTED || IS_BETRAYALS_LIVE_LOCAL) && (
        <section className="betrayals-rules__section">
          <h4>{t('Live conversations')}</h4>
          {IS_BETRAYALS_LIVE_HOSTED && (
            <p>
              {t(
                'The first time you send a Live message, choose Allow Live. Your permission stays with your profile on this device. Turn off Live at any time and keep playing with Castle actions and quick replies.'
              )}
            </p>
          )}
          <p>
            {t(
              IS_BETRAYALS_LIVE_HOSTED
                ? 'You get five free Live Chat replies per castle day. VIP gives you 22 replies with at least eight guests left, 18 with five to seven, and 15 with four or fewer. Social, alliance, Round Table and Conclave chats share that allowance. The real-day limit is 90 replies and resets at midnight UTC.'
                : 'Fold Live Chat whenever you want to reach your Castle actions.'
            )}
          </p>
          {IS_BETRAYALS_LIVE_HOSTED && (
            <p>
              {t(
                'Your first five Social and alliance replies each castle day are free. Later replies there cost 1 Energy when delivered. Fold Live Chat to reach your Castle actions.'
              )}
            </p>
          )}
          <p>
            {t(
              'Choose a guest in Social to see your connection. Use a Castle action or talk to them in real time in your own words. Either can build trust or put a relationship under strain.'
            )}
          </p>
          <p>
            {t(
              'In the Inbox, use Open conversation to write your own reply or choose a quick answer. Quick answers use any listed Castle resources and save your Live turns.'
            )}
          </p>
          <p>
            {t(
              'Opening a Live conversation moves the invitation to History. Choose a scripted reply from the Inbox to confirm a pact, a vote plan, or what you tell a guest about your Night Shield.'
            )}
          </p>
          <p>
            {t(
              'Read the public Round Table discussion and use its reply buttons freely. Send your own message to get Live replies in the same discussion. Address a guest by name to invite them to answer.'
            )}
          </p>
          <p>
            {t(
              'Ask guests about the latest announced Immunity, Safety, banishment or Dawn result, or check a past public vote. In a private chat, follow up on your shared vote pact. Guests may rethink a plan when a target gains Full Immunity. Secret ballots, private Safety results and shield handoffs stay hidden.'
            )}
          </p>
          <p>
            {t(
              IS_BETRAYALS_LIVE_HOSTED
                ? 'Power shows the Live replies you can still use today. Total Power appears when the season allowance is nearly spent. If a reply is interrupted, check for it in the same conversation. You can keep playing with Castle actions and quick replies.'
                : 'Power shows how much Live conversation is available in the room. More Power unlocks each castle day, with some held for the Round Table, private chats after the vote, and the Conclave. Total Power appears when the season allowance is nearly spent. Public discussion and scripted replies remain available during the debate.'
            )}
          </p>
          <p>
            {t(
              'Backing someone or clearing the air can build trust. Personal attacks and disruptive behavior can strain relationships and make guests more willing to vote against you.'
            )}
          </p>
          <p>
            {t(
              'Keep Live conversations respectful. The Big Eye gives a warning, then a final warning. A third breach suspends Live Chat. You can still play with Castle actions and quick replies.'
            )}
          </p>
        </section>
      )}
      <section className="betrayals-rules__section">
        <h4>{t('Alliances and discussion')}</h4>
        <p>
          {t(
            'Guests also talk to each other. A refused vote pitch can prompt a different approach, and Full Immunity can force a new plan. They may compare or pass on suspicions, not proof. Eavesdrop can uncover a rumor, but private conversations remain private.'
          )}
        </p>
        <p>
          {t(
            'Choose an alliance in Social, then tap a member to see their available actions. The leader can rename or dissolve the group and offer leadership roles. Officers can remove members. Regular members can suggest a removal, and anyone other than the leader can suggest a name.'
          )}
        </p>
        <p>
          {t(
            'Inviting a guest into an existing alliance needs the group’s approval and the guest’s consent. The leader breaks tied admission votes.'
          )}
        </p>
        <p>
          {t(
            'To found an alliance, invite at least two guests. The group forms with the guests who agree. Each invite costs Energy and you can found a second group.'
          )}
        </p>
        <p>
          {t(
            'Consult Alliance lets members share who they are considering for the next Round Table. You can consult once per Social phase.'
          )}
        </p>
        <p>
          {t(
            'Sway the vote lets you make a case to your alliance before the Round Table. Each member can agree, push back or keep their own view.'
          )}
        </p>
        <p>
          {t(
            'Known Conclave teammates accept your alliance invitations. An alliance with only known teammates can privately plan a banishment, coordinate public cover or compare targets for the night. When other guests join a regular alliance, the usual discussion and management actions apply.'
          )}
        </p>
        <p>
          {t(
            'You can share a warning, coordinate cover and compare night options once each per day. Banishment and votes against a teammate share {count} plans per day. Each new plan needs a different target and replaces the last one. If your latest target becomes ineligible, you can make one extra plan before the Round Table.',
            { count: CONCLAVE_VOTE_PLANS_PER_DAY }
          )}
        </p>
        <p>
          {t(
            'Everyone hears the Round Table discussion. Arrange witnesses, consult allies and trade Night Shields before the Table opens. You can call a prepared witness during the public discussion.'
          )}
        </p>
        <p>
          {t(
            'The Round Table opens with the leading accusations and responses. Expand the transcript to read the other positions, or intervene with a case, defence or witness. Anyone who is eligible can receive your vote.'
          )}
        </p>
        <p>
          {t(
            'The Round Table discussion lasts up to {minutes} minutes. Choose Voting to begin sooner. When time runs out, the ballot opens and you choose whom to banish. The votes are revealed before the verdict.',
            { minutes: ROUND_TABLE_DISCUSSION_MINUTES }
          )}
        </p>
      </section>
      <section className="betrayals-rules__section">
        <h4>{t('Shields and immunity')}</h4>
        <p>
          {t(
            'Full Immunity makes you safe at the Round Table and at night. A Night Shield protects against the Conclave’s attack.'
          )}
        </p>
        <p>
          {t(
            'When Shield Trial results are private, you can watch an ad on the results screen to see who earned the shields. Even with private results, an ally who sees you collect a shield may ask you for it. Guests can pass shields to someone else afterward.'
          )}
        </p>
        <p>{t('A guest who gives you a Night Shield will not ask you for one that evening.')}</p>
        <p>
          {t(
            'Living Loyals can buy a Night Shield after the Round Table reveals its banishment, until the Conclave resolves. At least six players must remain in the castle.'
          )}
        </p>
        <p>
          {t(
            'Pressure Plank lasts up to 150 seconds. If guests survive equally long, compare remaining stability, then time in the green zone. If those also match, draw lots.'
          )}
        </p>
      </section>
      <section className="betrayals-rules__section">
        <h4>{t('Social resources')}</h4>
        <p>
          {t(
            'Social and the Inbox share one set of balances. Check the cost icons on a card or reply before you spend. You can vote even when all three balances are empty.'
          )}
        </p>
        <p>
          {t(
            'Some Inbox messages need an answer or acknowledgment before you move on. You can decline a request without spending Energy. Guests may notice when you repeatedly avoid conversations or choose to sit out a challenge.'
          )}
        </p>
        <p>
          {t('Energy pays for most Social actions and some Inbox replies.')}{' '}
          {t(BETRAYALS_RESOURCE_HELP.energy)}
        </p>
        <p>
          {t(
            'When a guest proposes a vote in the Inbox, use Counter in Social to make a different proposal. Sending your counter answers the original offer.'
          )}
        </p>
        <p>
          {t(BETRAYALS_RESOURCE_HELP.influence)}{' '}
          {t(
            'Winning a challenge also earns Influence. Spend it on moves like Defend a player and on certain replies.'
          )}
        </p>
        <p>
          {t('Spend Info on strategic moves like Share a suspicion.')}{' '}
          {t(BETRAYALS_RESOURCE_HELP.info)}
        </p>
        <p>
          {t(
            'At zero Energy, you can watch up to {count} available ads per real day across Social and the Inbox. An ad restores {social} Energy in Social or {inbox} Energy when you try to reply in the Inbox.',
            {
              count: BETRAYALS_SOCIAL_RECHARGE_DAILY_LIMIT,
              social: SOCIAL_RECHARGE_ENERGY,
              inbox: INBOX_RECHARGE_ENERGY,
            }
          )}
        </p>
        {IS_BETRAYALS_LIVE_HOSTED && (
          <p>
            {t(
              'A Live Chat ad grants {energy} temporary Energy. At the VIP castle-day limit, a verified ad also adds three replies for that castle day. Temporary Energy expires at midnight UTC.',
              { energy: LIVE_RECHARGE_ENERGY }
            )}
          </p>
        )}
      </section>
      <section className="betrayals-rules__section">
        <h4>{t('Rewind, rewards and saving')}</h4>
        <p>
          {t(
            'If the game offers Rewind after elimination, watch an ad to try again from the last checkpoint. When the start of the day is available, you can try the challenges again. You can also leave the castle or open advertising privacy settings.'
          )}
        </p>
        <p>
          {t(
            'If you finish last in a completed Immunity or Safety Challenge and Reverse Time is offered, watch an ad to replay the challenge once with a fresh setup. Choose Keep this result to continue with your original score.'
          )}
        </p>
        <p>
          {t(
            'Winning a new season credits your share of the pot to your Wallet in Eyeros. Challenge and survival rewards are paid separately. On Home, choose Save for later to resume or Abandon the castle to end your season.'
          )}
        </p>
      </section>
    </>
  )
}

function HandbookChapter({ chapter }: { chapter: (typeof chapters)[number]['key'] }) {
  const { t } = useBetrayalsLanguage()
  if (chapter === 'specials') return <HandbookSpecials />

  if (chapter === 'loyal')
    return (
      <>
        <p>
          {t(
            'You know your own role. The other guests must earn your trust. Listen in Social, compare stories and decide whose actions match their words.'
          )}
        </p>
        <section className="betrayals-rules__section">
          <h4>{t('What you can do')}</h4>
          <p>
            {t(
              'Speak and vote at the Round Table to banish someone you suspect. Compete to build the pot and earn protection. A Night Shield can save you if the Betrayers choose you after dark.'
            )}
          </p>
          <p>
            {t(
              'An offer to change allegiance may arrive before the finale. Be careful about promises, because relationships and suspicions can carry over after a conversion.'
            )}
          </p>
          <p>
            {t(
              'During an ultimatum, the lone Betrayer reveals their identity. Accept to join that night’s Conclave vote, or decline and leave the castle at dawn. A Night Shield or Doctor’s ward blocks the ultimatum before you meet. Skip goes straight to the decision.'
            )}
          </p>
        </section>
        <section className="betrayals-rules__feature">
          <h4>{t('How you win')}</h4>
          <p>{t('Survive until every Betrayer is out of the castle.')}</p>
        </section>
      </>
    )

  if (chapter === 'betrayer')
    return (
      <>
        <p>
          {t(
            'A new season starts with {count} Betrayers. Keep your role secret. By day, you talk, compete and vote alongside the Loyals.',
            { count: BALANCED_START_BETRAYERS }
          )}
        </p>
        <section className="betrayals-rules__section">
          <h4>{t('What you can do')}</h4>
          <p>
            {t(
              'At night, meet in the secret Conclave. You can propose an eligible Loyal and vote on whom to eliminate. By morning, you’re back among the guests. What you tell them is up to you.'
            )}
          </p>
          <p>
            {t(
              'Once you know a fellow Betrayer from the Conclave, you can plan a diversion, ask them to back you in public or agree to keep your distance. They can refuse. A new accepted agreement replaces your previous plan for public cover that day.'
            )}
          </p>
          <p>
            {t(
              'Use Secret meeting in Social to speak in daylight with the Betrayers you know. You can share a warning, arrange cover, compare night options or ask for support against a teammate.'
            )}
          </p>
          <p>
            {t(
              'If you turn the Round Table against a fellow Betrayer, they may confront you in private. Your reply can repair the relationship or give them a reason to come after you.'
            )}
          </p>
          <p>
            {t(
              'A lone Betrayer may send an ultimatum while at least {cast} guests remain. If the Loyal accepts, both vote on a murder that night. Full Immunity, Night Shields and protective wards can block the ultimatum.',
              { cast: BALANCED_CONVERSION_MIN_CAST }
            )}
          </p>
        </section>
        <section className="betrayals-rules__feature">
          <h4>{t('How you win')}</h4>
          <p>
            {t(
              'In a mixed finale, the surviving Betrayers take the pot. When only Betrayers remain, their final pours decide who gets paid.'
            )}
          </p>
        </section>
      </>
    )

  return (
    <>
      <section className="betrayals-rules__section">
        <h4>{t('Your first season')}</h4>
        <p>
          {t(
            'In your first season, meet Kian, Nova and Ivy in the Great Hall after the season intro. After you receive your role, you can accept a personal pact with Kian, decline, or approach Nova before the first Immunity Challenge.'
          )}
        </p>
        <p>
          {t(
            'Skipping the welcome conversations still takes you through the murder, your role guide and the personal pact offer.'
          )}
        </p>
        <p>
          {t(
            'The Big Eye TV shows your private allegiance. Open your role card to review your allegiance and any special power from Drama Mode. When you accept a personal pact, Social opens on your ally and shows the agreement on their profile.'
          )}
        </p>
        <p>
          {t(
            'Eligible signed-in players can claim Reality Mode and Drama Mode for their first season. The offer lasts for that season and requires no payment or automatic charge.'
          )}
        </p>
        <h4>{t('Breakfast to afternoon')}</h4>
        <p>
          {t(
            'At breakfast, find out who returned and check the Inbox. Play the Immunity Challenge, catch up at lunch and spend the afternoon comparing accounts, speaking privately or arranging cover for the Safety Challenge.'
          )}
        </p>
        <p>
          {t(
            'Immunity can protect you from banishment and the Conclave. Safety awards Night Shields. Before the challenge, open More details under the prize to see how the cast earns Eyeros. After the results, press Continue to reveal the prize on TV, then Play to add it to the pot.'
          )}
        </p>
        <p>
          {t(
            'Day 1 opens with Majority Rules for Immunity and Quick Tap Race for Safety. Hold the Wall can appear from Day {day} onward.',
            { day: HOLD_WALL_FIRST_DAY }
          )}
        </p>
        <p>
          {t(
            'Majority Rules continues until one guest survives. If two guests remain, a final dice duel decides the winner.'
          )}
        </p>
        <p>
          {t('In Capitalization, all guests answer nine questions. The highest total score wins.')}
        </p>
        <p>
          {t(
            'Solo Rush immunity protects through the early cuts. The highest bank in the final round wins.'
          )}
        </p>
      </section>
      <section className="betrayals-rules__feature">
        <h4>{t('Reply required')}</h4>
        <p>
          {t(
            'Messages marked Reply required pause the day until you answer or decline. Other guests can carry on ordinary conversations while you spend your time elsewhere.'
          )}
        </p>
      </section>
      <section className="betrayals-rules__section">
        <h4>{t('Round Table to nightfall')}</h4>
        <p>
          {t(
            'Hear the cases and cast your vote at the Round Table. Over cocktails, review the public ballot, talk through the result and make plans with your allies before the Conclave meets.'
          )}
        </p>
        <p>
          {t(
            'Guests remember who made a case or voted against them. In Social, you can revise a vote plan once and share one revised suspicion per guest each day.'
          )}
        </p>
      </section>
      <section className="betrayals-rules__section">
        <h4>{t('The finale')}</h4>
        <p>
          {t(
            'At {count} guests, play a shared round of Chain of Greed to grow the pot. Unless only Betrayers remain, the finalists must banish one guest without revealing their allegiance before deciding whether to end the season. An early Loyal sweep goes straight to a final pot challenge and winner reveal. All surviving Loyals share the payout.',
            { count: FINALE_CAST_SIZE }
          )}
        </p>
        <p>
          {t(
            'At the Dark Forest fire, consider the previous votes and promises. You may back or question a guest before the next vote. Water ends the season when everyone chooses it. Any gasoline calls for another blind banishment. Roles stay sealed until the result. The season ends at {count} guests unless both are Betrayers.',
            { count: FINAL_SURVIVOR_COUNT }
          )}
        </p>
        <p>
          {t(
            'When only Betrayers remain, unanimous water shares the pot. If some pour gasoline, only those guests split it. If everyone pours gasoline, the pot burns.'
          )}
        </p>
        <p>
          {t(
            'The cinematic finale loads when you enter the forest. You can follow the votes, banishments and winner reveal on the castle TV while offline.'
          )}
        </p>
        <p>
          {t(
            'The final result names every Betrayer. The final roster marks each guest’s allegiance.'
          )}
        </p>
        <p>
          {t(
            'Review the prize split and revealed Betrayers after the winner announcement. Select The End to play the credits and the Kolequant Games promo, then return to Home.'
          )}
        </p>
      </section>
    </>
  )
}

export function BetrayalsRules() {
  const { t } = useBetrayalsLanguage()
  const [selected, setSelected] = useState(0)
  const spreadId = useId()
  const titleId = useId()
  const chapter = chapters[selected]

  return (
    <div className="betrayals-rules">
      <nav className="betrayals-rules__bookmarks" aria-label={t('Handbook chapters')}>
        {chapters.map(({ key, bookmark }, index) => (
          <button
            key={key}
            type="button"
            aria-controls={spreadId}
            aria-pressed={index === selected}
            onClick={() => setSelected(index)}
          >
            {t(bookmark)}
          </button>
        ))}
      </nav>
      <article
        key={chapter.key}
        id={spreadId}
        aria-labelledby={titleId}
        className="betrayals-rules__spread"
        data-chapter={chapter.key}
      >
        <figure className="betrayals-rules__plate" aria-hidden="true">
          <img src={import.meta.env.BASE_URL + 'assets/betrayals/' + chapter.illustration} alt="" />
        </figure>
        <div className="betrayals-rules__leaf">
          <h3 id={titleId}>{t(chapter.title)}</h3>
          <HandbookChapter chapter={chapter.key} />
        </div>
      </article>
    </div>
  )
}
