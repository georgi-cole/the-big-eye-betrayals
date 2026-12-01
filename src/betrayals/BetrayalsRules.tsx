import { useId, useState, type ReactNode } from 'react'
import {
  CLAIRVOYANT_MAX_USES,
  INFLUENCE_ROLE_MAX_USES,
  MAYOR_LAST_DAY,
  MAYOR_MAX_USES,
  CHANGE_OF_HEART_CAST,
  DRAMA_ROLE_ODDS,
  SECRET_BETRAYER_CAST,
} from './castleRoles'
import { FINALE_CAST_SIZE, FINAL_SURVIVOR_COUNT, MIN_BETRAYERS, phaseLabel } from './seasonPhases'
import { INBOX_RECHARGE_ENERGY, SOCIAL_RECHARGE_ENERGY } from './socialResources'
import './betrayalsRules.css'

type HandbookChapter = {
  key: string
  bookmark: string
  title: string
  illustration: string
  body: ReactNode
}

const chapters: readonly HandbookChapter[] = [
  {
    key: 'loyal',
    bookmark: 'Loyals',
    title: 'The Loyal',
    illustration: 'loyal-wings.webp',
    body: (
      <>
        <p>
          You know your own role. The other guests must earn your trust. Listen in{' '}
          {phaseLabel.social}, compare stories, and decide whose actions match their words.
        </p>
        <p>
          <strong>What you can do.</strong> Speak and vote at the {phaseLabel['round-table']} to
          banish someone you suspect. Compete to build the pot and earn protection. A Night Shield
          can save you if the Betrayers choose you after dark.
        </p>
        <p>
          An anonymous invitation lets you join the Betrayers or stay Loyal. You can tell an ally
          about it in Social if you stay Loyal. During an ultimatum, the lone Betrayer reveals their
          identity to you. Accept to join or decline to leave the castle. A Night Shield or ward
          blocks the ultimatum before you meet. Read the terms in the Night scene and then choose.
          Skipping the scene goes straight to the decision.
        </p>
        <p className="betrayals-rules__oath">
          <strong>How you win.</strong> Stay in the castle until the season ends with only Loyals
          remaining.
        </p>
      </>
    ),
  },
  {
    key: 'betrayer',
    bookmark: 'Betrayers',
    title: 'The Betrayer',
    illustration: 'conclave-mantle.png',
    body: (
      <>
        <p>
          The season starts with at least {MIN_BETRAYERS} Betrayers. Keep your role secret. By day,
          you talk, compete and vote alongside the Loyals.
        </p>
        <p>
          <strong>What you can do.</strong> At night, meet in the secret Conclave. You can propose
          an eligible Loyal and vote on whom to eliminate. By morning, you’re back among the guests.
          What you tell them is up to you.
        </p>
        <p>
          With two Betrayers and at least seven guests, both can agree to recruit an eligible Loyal
          by anonymous invitation in place of the murder vote. A lone Betrayer with at least six
          guests uses an ultimatum when it is available. The Conclave has one attempt of each kind
          per season. Full Immunity blocks both offers. Recruitment closes at the Final Five.
        </p>
        <p className="betrayals-rules__oath">
          <strong>How you win.</strong> In a mixed finale, any Betrayers who survive take the pot.
          When only Betrayers remain, their final pours decide who gets paid.
        </p>
      </>
    ),
  },
  {
    key: 'season',
    bookmark: 'The Season',
    title: 'A Day in the Castle',
    illustration: 'council.jpg',
    body: (
      <>
        <p>
          At breakfast, find out who returned and check the Inbox for guests who want to talk. Play
          the {phaseLabel.immunity}, then catch up at lunch and spend the afternoon speaking
          privately, comparing accounts, or arranging cover for the {phaseLabel.safety}.
        </p>
        <p>
          The {phaseLabel.immunity} is a chance to earn protection from both banishment and the
          Conclave. The {phaseLabel.safety} offers Night Shields. Your performances help build the
          shared pot.
        </p>
        <p>
          Messages marked Reply required pause the day until you answer or decline. Ordinary
          conversations can carry on among other guests while you spend your time elsewhere.
        </p>
        <p>
          At the {phaseLabel['round-table']}, hear the cases and cast your vote. Over cocktails,
          review the public ballot, talk through the result, and make plans with your allies before
          Night.
        </p>
        <p>
          At {FINALE_CAST_SIZE} guests, play a shared round of Chain of Greed to grow the pot. An
          early Loyal sweep goes straight to one ranked pot challenge. The top {FINALE_CAST_SIZE}{' '}
          stand at the fire, and all Loyals who survived the sweep share the payout.
        </p>
        <p>
          In the Dark Forest, choose water to end the season or gasoline to banish again. The fire
          goes out when everyone chooses water. Any gasoline means another Round Table and another
          visit to the fire. Roles from finale banishments stay sealed until the result. The season
          ends automatically when only {FINAL_SURVIVOR_COUNT} guests remain, unless both are
          Betrayers.
        </p>
        <p>
          When only Betrayers remain, everyone pouring water shares the pot. If some pour gasoline,
          only those guests split it. If everyone pours gasoline, the pot burns and the season ends
          with no payout.
        </p>
        <p>
          The cinematic finale loads when you enter the forest. You can follow the votes,
          banishments and winner reveal on the castle TV while offline.
        </p>
        <p>
          Select The End after the winner reveal to play the credits and Kolequant Games promo. You
          can revisit the result from the Intro Hub and replay the credits.
        </p>
      </>
    ),
  },
  {
    key: 'notes',
    bookmark: 'Castle Notes',
    title: 'Notes for Your Stay',
    illustration: 'wax-envelope.webp',
    body: (
      <>
        <p>
          The Public Shield protects its holder at the Round Table. Night Shields protect against
          the Conclave. The game shows which protection you hold. A guest who gives you a Night
          Shield won't ask you for one that evening. In a private Shield Trial, you see your own
          result. Shield wins revealed by your role may also appear.
        </p>
        <p>
          Social cards show what each move costs. Each morning restores some Energy. Check in for
          Influence, or hear a suspicion and explore the castle for Info. You can still vote when
          your reserves are empty. At zero Energy, you can watch one available ad per real day. It
          restores {SOCIAL_RECHARGE_ENERGY} Energy in Social or {INBOX_RECHARGE_ENERGY} Energy in
          Incoming when you tap a reply you cannot afford.
        </p>
        <p>
          With Reality Mode, choose a guest in Social to observe them, ask around, or set a lookout.
          My Pulse keeps your accounts, commitments and votes together.
        </p>
        <p>
          Enable Drama Mode in Settings before starting a season to deal three Castle Roles. You
          have an {DRAMA_ROLE_ODDS.special}% chance of a Castle Role, a {DRAMA_ROLE_ODDS.betrayer}%
          chance of being a regular Betrayer, and a {DRAMA_ROLE_ODDS.loyal}% chance of being a
          regular Loyal.
        </p>
        <p>
          The Doctor can protect one guest per night and can choose themselves once per season. The
          Mayor can double their first ballot at up to {MAYOR_MAX_USES} Round Tables through Day{' '}
          {MAYOR_LAST_DAY}. Extrasense can check one other guest for a special role each night. The
          Doctor and Mayor powers close with seven guests remaining. All role powers expire when the
          Final Five begins.
        </p>
        <p>
          The Good Witch can stop one murder before the Conclave. The Illusionist can redirect one
          letter to a random different guest, including a Betrayer. Immunity and shields protect the
          final recipient. A Cursed guest joins the Betrayers at dawn if the Conclave's original
          letter would have killed them. These three powers close with seven guests remaining.
        </p>
        <p>
          Columbus can check a group of five other guests once per season and learn whether the
          group includes a Betrayer. The Clairvoyant automatically sees the winners on the first{' '}
          {CLAIRVOYANT_MAX_USES} hidden Shield Trial results. Public results use no charge. Shields
          can still change hands afterward.
        </p>
        <p>
          After Nightfall, the Secret Betrayer opens a private portrait gallery and chooses the
          murder target from the Conclave's shortlist. They may join the private Conclave early when
          they are one of the last two Betrayers. Otherwise they join when {SECRET_BETRAYER_CAST}{' '}
          guests remain. Alpha Betrayer can double an opening vote at up to{' '}
          {INFLUENCE_ROLE_MAX_USES} Conclaves. Bad Witch plays for the Betrayers and can cast a
          sleep spell when the Round Table opens, cancelling that ballot. The Politician can direct
          another guest’s first ballot at up to {INFLUENCE_ROLE_MAX_USES} Round Tables. The Dark
          Angel stops a secretly bound Betrayer from targeting them at one Conclave. Change of Heart
          can choose to join the Betrayers at dawn once {CHANGE_OF_HEART_CAST} or fewer guests
          remain. These active powers close when seven guests remain.
        </p>
        <p>
          The Medium can speak to one murdered guest and bring them back at dawn. Last Will can
          reveal one guest’s allegiance and Castle Role after leaving. Kamikaze can try to take a
          guest with them when they leave. Immunity and shields protect the target. Those three
          powers close when seven guests remain.
        </p>
        <p>
          On even-numbered days, the Introvert can answer messages and vote while Social is closed.
          The Fatigued must sit out either Immunity or the Shield Trial each day. The Diva can ask
          one guest per day for a private, truthful answer about their shield or most recent vote.
        </p>
        <p>
          When a role prompts you to act, select the portraits or ready the power with its on-screen
          control, then confirm with Play. Tap your choice again to clear it. Press Play with no
          choice to skip optional powers. Open the Castle Role card to see how and when your power
          works.
        </p>
        <p>
          If you hold a Loyal Castle Role in Drama Mode, choose a guest in Social and use Reveal
          role to tell them privately. They may pass on what you tell them. Clairvoyant and Diva
          keep their powers secret.
        </p>
        <p>
          If you're eliminated and Rewind is offered, you can watch an ad to return to the
          checkpoint or leave the castle. If advertising privacy needs setup, you can open it from
          the rewind prompt. Eyeros you earn go to your Wallet. The season pot is shared by the
          surviving winners.
        </p>
        <p>
          Open Home and choose Save for later to resume the same season. Abandon the castle ends
          your current season. The next season starts at Day 1.
        </p>
      </>
    ),
  },
]

export function BetrayalsRules() {
  const [selected, setSelected] = useState(0)
  const spreadId = useId()
  const titleId = useId()
  const chapter = chapters[selected]

  return (
    <div className="betrayals-rules">
      <nav className="betrayals-rules__bookmarks" aria-label="Handbook chapters">
        {chapters.map(({ key, bookmark }, index) => (
          <button
            key={key}
            type="button"
            aria-controls={spreadId}
            aria-pressed={index === selected}
            onClick={() => setSelected(index)}
          >
            {bookmark}
          </button>
        ))}
      </nav>
      <article
        id={spreadId}
        aria-labelledby={titleId}
        className="betrayals-rules__spread"
        data-chapter={chapter.key}
      >
        <figure className="betrayals-rules__plate" aria-hidden="true">
          <img src={import.meta.env.BASE_URL + 'assets/betrayals/' + chapter.illustration} alt="" />
        </figure>
        <div className="betrayals-rules__leaf">
          <h3 id={titleId}>{chapter.title}</h3>
          {chapter.body}
        </div>
      </article>
    </div>
  )
}
