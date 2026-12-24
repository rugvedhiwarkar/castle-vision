import { useId } from 'react'
import { Link } from 'react-router'
import type { Hub, PageLink } from './sections'
import styles from './HubPage.module.css'

/** A tab's own page: everything in that area, one tap away. The top bar's menus list the same pages. */
export function HubPage({ hub }: { hub: Hub }) {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>{hub.label}</h1>
      {hub.groups.map((group) => (
        <HubGroup key={group.title} title={group.title} pages={group.pages} />
      ))}
    </div>
  )
}

function HubGroup({ title, pages }: { title: string; pages: readonly PageLink[] }) {
  const titleId = useId()
  return (
    <section className={styles.group} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.groupTitle}>
        {title}
      </h2>
      <ul className={styles.tiles}>
        {pages.map((page) => (
          <li key={page.path}>
            <Link to={page.path} className={styles.tile}>
              <span className={styles.icon}>
                <page.icon size={20} aria-hidden="true" />
              </span>
              {page.label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
