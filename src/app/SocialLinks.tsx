import { SOCIAL_PAGES } from './contact'
import styles from './SocialLinks.module.css'

/** Castle Vision on other sites, as one row of equal links; a page that does not exist yet is greyed out. */
export function SocialLinks() {
  return (
    <ul className={styles.row} aria-label="Castle Vision elsewhere">
      {SOCIAL_PAGES.map(({ name, href }) => (
        <li key={name}>
          {href ? (
            <a href={href} target="_blank" rel="noreferrer" className={styles.link}>
              {name}
            </a>
          ) : (
            <span className={styles.soon} title="Coming soon">
              {name}
              <span className="visually-hidden">, coming soon</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
