import { Link } from 'react-router'
import { CONTACT_EMAIL } from '@/app/contact'
import { ABOUT_PATH } from '@/features/about/paths'
import { PREFERENCES_PATH } from '@/features/preferences/paths'
import { SIGN_IN_REQUIRED } from '@/app/buildConfig'
import { ACCOUNT_PATH } from './paths'
import styles from './PrivacyPage.module.css'

/** When this page last changed in substance; players are told what changed and when. */
const UPDATED = '23 December 2026'

/** What Castle Vision keeps, where, who else sees what, and how to delete it: plainly, for every player. */
export function PrivacyPage() {
  return (
    <article className={styles.page}>
      <h1 className={styles.title}>Privacy</h1>
      <p className={styles.updated}>Last updated {UPDATED}.</p>

      <section>
        <p>
          Castle Vision is a free chess trainer made by an independent developer. It has no adverts, sells
          nothing and keeps as little about you as it can. This page says what is kept, where, who else sees
          what, and how to delete it.
        </p>
      </section>

      <section>
        <h2>On your device</h2>
        <p>
          Your profiles, progress, games, puzzles and settings are saved in this browser, on this device.
          {SIGN_IN_REQUIRED ? 'Without an account' : 'Training needs no account, and without one'} nothing
          leaves your device: a backup file goes only where you move it yourself. If you sign in, a copy of
          your progress is kept with your account too (see Your cloud save, below).
        </p>
        <p>
          An AI key you add (Gemini or Claude) stays in this browser too. It is sent only to that company,
          with the facts of the position you ask about, when you ask the coach to write.
        </p>
      </section>

      <section>
        <h2>Who else your browser talks to</h2>
        <p>
          Like any website, Castle Vision is delivered by its host, <strong>Cloudflare</strong>, which sees
          your internet address and the pages you load, and uses the address for a few seconds to stop anyone
          flooding the site with requests. Cloudflare also counts visits for us with{' '}
          <strong>Cloudflare Web Analytics</strong>: which pages are opened, from which country and on what
          kind of device. It uses no cookies, nothing that recognises you on another visit, and we see only
          the totals.
        </p>
        <p>
          The human-like opponent, Maia, is downloaded once from Cloudflare too, so no one else sees that.
          Some things you choose to do ask other services directly from your browser, with only what that
          needs:
        </p>
        <ul className={styles.list}>
          <li>
            <strong>Lichess</strong>: importing your games or looking up your rating (the username you type),
            the opening explorer, the endgame tablebase for positions the app does not hold itself, and the
            Lichess connection if you make one.
          </li>
          <li>
            <strong>Chess.com</strong>: importing your games or looking up your rating (the username you
            type).
          </li>
          <li>
            <strong>Google Gemini or Anthropic’s Claude</strong>: only with your own key, as above.
          </li>
        </ul>
        <p>Each of them handles what it receives under its own privacy policy.</p>
      </section>

      <section>
        <h2>Your account, if you sign in</h2>
        <p>
          {SIGN_IN_REQUIRED
            ? 'Some of Castle Vision needs a free account: courses after the first lesson, your games, the Training Plan, your stats, Woodpecker and Blunder Puzzles.'
            : 'Signing in is optional; training never needs it.'}{' '}
          You can sign in with Discord, Google or Lichess, and link more than one of them to the same Castle
          Vision account. Each tells Castle Vision only who you are there, never your email:
        </p>
        <ul className={styles.list}>
          <li>
            <strong>Discord</strong>: your Discord id, display name and avatar (not your servers).
          </li>
          <li>
            <strong>Google</strong>: your Google account id, name and profile picture.
          </li>
          <li>
            <strong>Lichess</strong>: your Lichess id and username (signing in is separate from the Lichess
            connection above, and reads nothing else).
          </li>
        </ul>
        <p>
          We keep, on Cloudflare: an account number of our own, which of these you linked with the id and name
          each gave, the name and picture you last signed in with, and when you first and last signed in. Each
          service’s sign-in token is used once to read those details and then thrown away.
        </p>
        <p>
          A cookie that scripts cannot read keeps you signed in on that profile until 30 days pass without a
          visit. Apart from one that lasts ten minutes while you sign in, it is the only cookie Castle Vision
          sets. As the community grows, what you post or play there will be kept too, and this page will say
          so.
        </p>
        <p>You need to be 13 or older to sign in.</p>
      </section>

      <section>
        <h2>Your cloud save</h2>
        <p>
          A signed-in profile is saved to your account, so you can carry on from another device. The save
          holds your training progress (courses, puzzles, reviews, plans and stats), the games you imported,
          which include your opponents’ public usernames, and the profile’s name, picture, colour, rating goal
          and level.
        </p>
        <p>
          It never holds your AI keys, your Lichess connection, your background picture or this device’s look
          and settings: those stay on the device where you set them.
        </p>
        <p>
          The save is kept on Cloudflare, encrypted on its disks, and only your own sign-in can open it. It is
          kept until you delete it, or until two years pass without you signing in or saving to it: then the
          account and its save are deleted. We hold no email address, so we cannot warn you first.
        </p>
      </section>

      <section>
        <h2>Usage counts</h2>
        <p>
          To see what helps players, Castle Vision counts what is done with it: the app opened (installed or
          in a tab, and on a phone, tablet or computer), the welcome finished (with the level chosen), course
          chapters started and finished, tests taken, puzzles solved, Daily Puzzles finished and shared,
          Woodpecker sets finished, games against Maia or the coach finished, games imported, game reviews
          opened, questions to the coach and endgame play-outs, pages that asked for a sign-in, and sign-in
          buttons pressed. To see whether players come back, your device also remembers the week it was first
          used. To see where new visitors stop, a device used for the first time also remembers that day and
          counts, once each: the first visit, getting past the welcome, the first training finished, the first
          press of a sign-in button, and coming back the next day and the next week. If one of our own links
          first brought you here, such as one in a video, from your chess club or in a friend’s Daily Puzzle,
          your device remembers and counts which link it was.
        </p>
        <p>
          Your device adds these up by day and sends the totals shortly after you open the app and when you
          leave it. We keep only the day, what was done and how many times, and for a new device’s steps and
          visits the week it first came: no account, nothing that tells one device from another, no internet
          address. Signing in is counted on our side the same way: the day, the way you signed in, whether it
          made a new account and which of our links had brought you, and whether a sign-in was cancelled or
          failed.
        </p>
        <p>
          You can turn the counts off in <Link to={`${PREFERENCES_PATH}#privacy`}>Preferences</Link>, under
          Privacy; that stops them for everyone using this device, and forgets any not yet sent.
        </p>
      </section>

      <section>
        <h2>Getting and deleting it</h2>
        <p>
          Under Manage on the <Link to={ACCOUNT_PATH}>profile page</Link>, Download gives you everything your
          account’s save holds, as a backup file you can restore as a profile, and Delete removes your account
          and its save at once. Signing out keeps your account for next time, and lets you choose whether the
          profile stays on the device. Deleting a profile, or clearing this site’s data in your browser,
          removes what is on your device.
        </p>
      </section>

      <section>
        <h2>Questions</h2>
        <p>
          Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> about anything on this page, or to
          ask what your account holds.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>
          When what Castle Vision keeps changes, this page changes first, with a new date at the top. More is
          explained on the <Link to={ABOUT_PATH}>about page</Link>.
        </p>
      </section>
    </article>
  )
}
