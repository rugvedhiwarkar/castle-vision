import { Suspense, useEffect, useId, useState } from 'react'
import { Info, LogIn, MessageSquare, Settings, UserRound } from 'lucide-react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useMatches } from 'react-router'
import { ActionBarSlot } from '@/components/ui/actionBarSlot'
import { FocusBarSlot } from '@/components/ui/focusBarSlot'
import { Logo } from '@/components/ui/Logo'
import { useBackgroundGameAnalysis } from '@/features/games/backgroundAnalysis'
import { useProfiles } from '@/features/profiles/actions'
import { Avatar } from '@/features/profiles/components/Avatar'
import { activeProfile } from '@/features/profiles/model'
import { cx } from '@/lib/cx'
import { ABOUT_PATH } from '@/features/about/paths'
import { accountMenu } from '@/features/community/account'
import { useAccount } from '@/features/community/accountStore'
import { ACCOUNT_PATH } from '@/features/community/paths'
import { FEEDBACK_URL } from './buildConfig'
import { ExternalMenuItem, LinkMenuItem, MenuExpander, MenuItem, MenuSidePages, NavMenu } from './NavMenu'
import { SocialLinks } from './SocialLinks'
import { titleAt } from './pageMeta'
import { TabBar } from './TabBar'
import { UpdateBar } from './UpdateBar'
import { CloudBar } from '@/features/cloud/CloudSave'
import { NAV, entryContains, sectionContains, type Section } from './sections'
import styles from './AppLayout.module.css'

/** What a route can tell the shell through its `handle`. */
export interface RouteHandle {
  /** The page uses the full width of wide screens, like the game review's three columns. */
  wide?: boolean
}

function Brand() {
  return (
    <div className={styles.brandRow}>
      <Link to="/" className={styles.brand} aria-label="Castle Vision, home">
        <Logo className={styles.mark} size={36} />
        <span className={styles.brandText}>
          castle vision
          <span className={styles.brandSub}>chess training</span>
        </span>
      </Link>
      <Link to={ABOUT_PATH} className={styles.beta} title="Castle Vision is in beta: about it">
        beta
      </Link>
    </div>
  )
}

/**
 * App shell, as on Lichess: a top bar with the menus over the full width of the page.
 * On narrow screens the bar keeps the logo and the profile's menu, and the areas are tabs along
 * the bottom edge. A training screen there takes both bars' place with its own (FocusBar).
 */
export function AppLayout() {
  const [focusBarSlot, setFocusBarSlot] = useState<HTMLElement | null>(null)
  const [actionBarSlot, setActionBarSlot] = useState<HTMLElement | null>(null)
  const { pathname } = useLocation()
  const wide = useMatches().some((match) => (match.handle as RouteHandle | undefined)?.wide)
  const profile = activeProfile(useProfiles())
  const account = accountMenu(useAccount(profile.id))

  // The page first opened arrives with its own title, which would otherwise stay on every page after it.
  useEffect(() => {
    document.title = titleAt(pathname)
  }, [pathname])

  // Imported games are analysed in the background while the app is open.
  useBackgroundGameAnalysis()

  return (
    <div className={styles.shell}>
      <header className={cx(styles.topBar, 'glass')}>
        <Brand />

        <nav aria-label="Main" className={styles.barNav}>
          {NAV.map((entry) =>
            entry.kind === 'menu' ? (
              <NavMenu key={entry.label} trigger={entry.label} active={entryContains(entry, pathname)}>
                <MenuSections sections={entry.sections} pathname={pathname} />
              </NavMenu>
            ) : (
              <NavLink
                key={entry.section.path}
                to={entry.section.path}
                end={entry.section.end}
                className={({ isActive }) => cx(styles.barLink, isActive && styles.barLinkActive)}
                title={entry.section.shortLabel ? entry.section.label : undefined}
              >
                {entry.section.shortLabel ?? entry.section.label}
              </NavLink>
            ),
          )}
        </nav>

        <div className={styles.account}>
          <NavMenu
            align="end"
            label={`${profile.name}: profile and preferences`}
            active={pathname === '/profile' || pathname === '/preferences' || pathname === ABOUT_PATH}
            trigger={
              <>
                <Avatar profile={profile} size={24} />
                <span className={styles.accountName}>{profile.name}</span>
              </>
            }
          >
            <ul className={styles.menuList}>
              {account?.signedIn === false && (
                <li>
                  <LinkMenuItem
                    to={ACCOUNT_PATH}
                    icon={<LogIn size={18} aria-hidden="true" />}
                    label="Sign in"
                    description={`With ${account.ways}`}
                  />
                </li>
              )}
              <li>
                <MenuItem
                  page={{
                    path: '/profile',
                    label: 'Profile',
                    icon: UserRound,
                  }}
                  description={account?.signedIn ? `Signed in as ${account.name}` : undefined}
                />
              </li>
              <li>
                <MenuItem
                  page={{
                    path: '/preferences',
                    label: 'Preferences',
                    icon: Settings,
                  }}
                />
              </li>
              <li>
                <MenuItem
                  page={{
                    path: ABOUT_PATH,
                    label: 'About',
                    icon: Info,
                  }}
                />
              </li>
              {FEEDBACK_URL && (
                <li>
                  <ExternalMenuItem
                    href={FEEDBACK_URL}
                    icon={<MessageSquare size={18} />}
                    label="Send feedback"
                  />
                </li>
              )}
              <li className={styles.social}>
                <SocialLinks />
              </li>
            </ul>
          </NavMenu>
        </div>
      </header>

      {/* A training screen's slim bar renders here on phones, in place of the bars above and below (see FocusBar). */}
      <div ref={setFocusBarSlot} className={cx(styles.focusBarSlot, 'glass')} />

      <UpdateBar />
      <CloudBar />

      <main className={styles.main}>
        <div className={cx(styles.content, wide && styles.wide)}>
          <FocusBarSlot value={focusBarSlot}>
            <ActionBarSlot value={actionBarSlot}>
              <Suspense fallback={<p className={styles.loading}>Loading…</p>}>
                <Outlet />
              </Suspense>
            </ActionBarSlot>
          </FocusBarSlot>
        </div>
      </main>

      {/* Pages' action bars render here, pinned to the window's bottom edge (see ActionBar). */}
      <div ref={setActionBarSlot} className={cx(styles.actionBarSlot, wide && styles.wide)} />

      <TabBar pathname={pathname} />

      {/* A new page opens at its top, one opened before where it was left, as tabs do in a phone's own apps. */}
      <ScrollRestoration getKey={(location) => location.pathname} />
    </div>
  )
}

/** A menu's sections in a list; the sub-pages of one that has them open in a column to its right. */
function MenuSections({ sections, pathname }: { sections: readonly Section[]; pathname: string }) {
  const baseId = useId()
  const [folded, setFolded] = useState<readonly string[]>([])
  const sideId = (section: Section) => `${baseId}${section.path}`
  const toggle = (path: string) =>
    setFolded((current) =>
      current.includes(path) ? current.filter((other) => other !== path) : [...current, path],
    )
  return (
    <>
      <ul className={styles.menuList}>
        {sections.map((section) => (
          <li key={section.path}>
            {section.children ? (
              <MenuExpander
                page={section}
                open={!folded.includes(section.path)}
                active={sectionContains(section, pathname)}
                controls={sideId(section)}
                onToggle={() => toggle(section.path)}
              />
            ) : (
              <MenuItem page={section} />
            )}
          </li>
        ))}
      </ul>
      {sections.map(
        (section) =>
          section.children && (
            <MenuSidePages
              key={section.path}
              id={sideId(section)}
              title={section.label}
              pages={section.children}
              hidden={folded.includes(section.path)}
            />
          ),
      )}
    </>
  )
}
