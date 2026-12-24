import { SOCIAL_PAGES } from './contact'
import { SOCIAL_LOGOS } from './socialLogos'
import styles from './SocialLinks.module.css'

/** Castle Vision on other sites, as one row of logos. */
export function SocialLinks() {
  return (
    <ul className={styles.row} aria-label="Castle Vision elsewhere">
      {SOCIAL_PAGES.map(({ name, logo, href }) => (
        <li key={name}>
          <a href={href} target="_blank" rel="noreferrer" className={styles.link} title={name}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={SOCIAL_LOGOS[logo]} />
            </svg>
            <span className="visually-hidden">{name}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
