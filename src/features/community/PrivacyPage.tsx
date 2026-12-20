import { Link } from 'react-router'
import { CONTACT_EMAIL } from '@/app/contact'
import { ABOUT_PATH } from '@/features/about/paths'
import { ACCOUNT_PATH } from './paths'
import styles from './PrivacyPage.module.css'

/** When this page last changed in substance; players are told what changed and when. */
const UPDATED = '20 December 2026'

/** What Castle Vision keeps, where, who else sees what, and how to delete it: plainly, for every player. */
export function PrivacyPage() {
  return (
    <article className={styles.page}>
      <h1 className={styles.title}>privacy</h1>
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
          Your profiles, progress, games, puzzles and settings are saved in this browser, on this device, and
          nowhere else. Castle Vision has no account for training. A backup file leaves your device only if
          you move it yourself.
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
          Signing in is optional; training never needs it. You can sign in with Discord, Google or Lichess,
          and link more than one of them to the same Castle Vision account. Each tells Castle Vision only who
          you are there, never your email:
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
          A cookie that scripts cannot read keeps you signed in on that profile for 30 days. Apart from one
          that lasts ten minutes while you sign in, it is the only cookie Castle Vision sets. As the community
          grows, what you post or play there will be kept too, and this page will say so.
        </p>
        <p>You need to be 13 or older to sign in.</p>
      </section>

      <section>
        <h2>Deleting it</h2>
        <p>
          On the <Link to={ACCOUNT_PATH}>profile page</Link>, choose Delete my account: everything Castle
          Vision keeps about your account is removed at once. Signing out keeps your account for next time.
          Deleting a profile, or clearing this site’s data in your browser, removes what is on your device.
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
