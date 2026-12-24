import { Link } from 'react-router'
import { APP_VERSION, FEEDBACK_URL, SOURCE_URL } from '@/app/buildConfig'
import { PRIVACY_PATH } from '@/features/community/paths'
import { SocialLinks } from '@/app/SocialLinks'
import styles from './AboutPage.module.css'

interface Credit {
  what: string
  who: string
  licence: string
  href: string
}

/** Everything the app ships that others made, with the licence it comes under. */
const CREDITS: readonly Credit[] = [
  {
    what: 'The board',
    who: 'chessground, by Lichess',
    licence: 'GPL-3.0',
    href: 'https://github.com/lichess-org/chessground',
  },
  {
    what: 'The engine',
    who: 'Stockfish 19, by the Stockfish developers, in Stockfish.js by Nathan Rugg',
    licence: 'GPL-3.0',
    href: 'https://stockfishchess.org',
  },
  {
    what: 'The human-like opponent',
    who: 'Maia-3, by the CSSLab at the University of Toronto, run with ONNX Runtime Web',
    licence: 'GPL-3.0 and MIT',
    href: 'https://www.maiachess.com',
  },
  {
    what: 'Endgame tables',
    who: 'Syzygy, by Ronald de Man; the reader follows Fathom and Stockfish',
    licence: 'free to redistribute; MIT and GPL-3.0',
    href: 'https://github.com/syzygy1/tb',
  },
  {
    what: 'Puzzles, opening names and game statistics',
    who: 'the Lichess open database',
    licence: 'CC0',
    href: 'https://database.lichess.org',
  },
  {
    what: 'Boards and pieces',
    who: 'the Lichess artists, each set credited in the list',
    licence: 'per set',
    href: '/pieces/LICENSES.md',
  },
  {
    what: 'The Wood 3D board and pieces',
    who: 'Screaming Brain Studios',
    licence: 'CC0',
    href: 'https://opengameart.org/content/2d-chess-pack',
  },
  {
    what: 'Sounds',
    who: 'Kenney',
    licence: 'CC0',
    href: 'https://kenney.nl/assets/impact-sounds',
  },
  {
    what: 'Colour themes',
    who: 'Monkeytype',
    licence: 'GPL-3.0',
    href: 'https://github.com/monkeytypegame/monkeytype',
  },
  {
    what: 'Memory scheduling',
    who: 'ts-fsrs, by the Open Spaced Repetition project',
    licence: 'MIT',
    href: 'https://github.com/open-spaced-repetition/ts-fsrs',
  },
  {
    what: 'Chess rules',
    who: 'chess.js, by Jeff Hlywa',
    licence: 'BSD-2-Clause',
    href: 'https://github.com/jhlywa/chess.js',
  },
  {
    what: 'Fonts',
    who: 'Figtree and Roboto Mono, through Fontsource',
    licence: 'SIL Open Font License',
    href: 'https://fontsource.org',
  },
  {
    what: 'Icons',
    who: 'Lucide',
    licence: 'ISC',
    href: 'https://lucide.dev',
  },
  {
    what: 'The app itself',
    who: 'React, React Router, zod and the Anthropic SDK',
    licence: 'MIT and Apache-2.0',
    href: 'https://react.dev',
  },
]

/** What Castle Vision is, that it is a beta, where its source is, and who made what it is built from. */
export function AboutPage() {
  return (
    <article className={styles.page}>
      <h1 className={styles.title}>About</h1>

      <section>
        <p>
          Castle Vision is a free chess trainer for everyone who loves the game, from the first moves to club
          play and beyond: courses with a coach who speaks, puzzles, games against a human-like opponent,
          endgames checked against the tablebases, and a review of your own games.
        </p>
      </section>

      <section aria-labelledby="about-beta">
        <h2 id="about-beta">A beta</h2>
        <p>
          Castle Vision is new, and some things will change or go wrong. Your progress is saved in this
          browser, so download a backup on the <Link to="/profile">profile page</Link> now and then.
          {FEEDBACK_URL && (
            <>
              {' '}
              Found something to improve?{' '}
              <a href={FEEDBACK_URL} target="_blank" rel="noreferrer">
                Send feedback
              </a>
              .
            </>
          )}
        </p>
        <p className={styles.version}>Version {APP_VERSION}</p>
      </section>

      <section aria-labelledby="about-follow">
        <h2 id="about-follow">Follow Castle Vision</h2>
        <div className={styles.social}>
          <SocialLinks />
        </div>
      </section>

      <section aria-labelledby="about-source">
        <h2 id="about-source">Free software</h2>
        <p>
          Castle Vision is free software under the{' '}
          <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noreferrer">
            GNU General Public License
          </a>
          , version 3 or later: you may use it, study it, share it and change it.{' '}
          {SOURCE_URL ? (
            <a href={SOURCE_URL} target="_blank" rel="noreferrer">
              Its source code
            </a>
          ) : (
            'Its source code'
          )}{' '}
          {SOURCE_URL ? 'is open to all.' : 'will be published here soon.'}
        </p>
      </section>

      <section aria-labelledby="about-credits">
        <h2 id="about-credits">Built with the work of others</h2>
        <ul className={styles.credits}>
          {CREDITS.map((credit) => (
            <li key={credit.what}>
              <span className={styles.what}>{credit.what}</span>{' '}
              <a href={credit.href} target="_blank" rel="noreferrer">
                {credit.who}
              </a>{' '}
              <span className={styles.licence}>({credit.licence})</span>
            </li>
          ))}
        </ul>
        <p>
          The logos of other sites are from{' '}
          <a href="https://simpleicons.org" target="_blank" rel="noreferrer">
            Simple Icons
          </a>{' '}
          (CC0) and belong to their owners. The coach’s voice was recorded with Google’s Gemini
          text-to-speech. The coaches’ portraits and the course text were made for Castle Vision.
        </p>
      </section>

      <section aria-labelledby="about-privacy">
        <h2 id="about-privacy">Your data</h2>
        <p>
          What Castle Vision keeps, and how to delete it, is on the{' '}
          <Link to={PRIVACY_PATH}>privacy page</Link>.
        </p>
      </section>
    </article>
  )
}
