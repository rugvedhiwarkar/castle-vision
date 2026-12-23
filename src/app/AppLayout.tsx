import { Suspense, useCallback, useEffect, useId, useState } from 'react'
import { CircleUserRound, Info, LogIn, MessageSquare, Menu, Settings, UserRound, X } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useMatches } from 'react-router'
import { ActionBarSlot } from '@/components/ui/actionBarSlot'
import { Logo } from '@/components/ui/Logo'
import { useBackgroundGameAnalysis } from '@/features/games/backgroundAnalysis'
import { useProfiles } from '@/features/profiles/actions'
import { Avatar } from '@/features/profiles/components/Avatar'
import { activeProfile } from '@/features/profiles/model'
import { cx } from '@/lib/cx'
import { ABOUT_PATH } from '@/features/about/paths'
import { accountLink, type AccountLink } from '@/features/community/account'
import { useAccount } from '@/features/community/accountStore'
import { ACCOUNT_PATH } from '@/features/community/paths'
import { FEEDBACK_URL } from './buildConfig'
import { ExternalMenuItem, LinkMenuItem, MenuExpander, MenuItem, MenuSidePages, NavMenu } from './NavMenu'
import { SocialLinks } from './SocialLinks'
import { titleAt } from './pageMeta'
import { UpdateBar } from './UpdateBar'
import { CloudBar } from '@/features/cloud/CloudSave'
import { HOME, NAV, entryContains, sectionContains, type Section } from './sections'
import styles from './AppLayout.module.css'

const DRAWER_ID = 'app-drawer'

/** What a route can tell the shell through its `handle`. */
export interface RouteHandle {
  /** The page uses the full width of wide screens, like the game review's three columns. */
  wide?: boolean
}

function Brand({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className={styles.brandRow}>
      <Link to="/" className={styles.brand} onClick={onNavigate} aria-label="Castle Vision, home">
        <Logo className={styles.mark} size={36} />
        <span className={styles.brandText}>
          castle vision
          <span className={styles.brandSub}>chess training</span>
        </span>
      </Link>
      <Link
        to={ABOUT_PATH}
        className={styles.beta}
        onClick={onNavigate}
        title="Castle Vision is in beta: about it"
      >
        beta
      </Link>
    </div>
  )
}

/**
 * App shell, as on Lichess: a top bar with the menus over the full width of the page.
 * On narrow screens the bar keeps the logo and a menu button, which slides every page in
 * as a drawer.
 */
export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [actionBarSlot, setActionBarSlot] = useState<HTMLElement | null>(null)
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])
  const { pathname } = useLocation()
  const wide = useMatches().some((match) => (match.handle as RouteHandle | undefined)?.wide)
  const profile = activeProfile(useProfiles())
  const account = accountLink(useAccount(profile.id))

  // The page first opened arrives with its own title, which would otherwise stay on every page after it.
  useEffect(() => {
    document.title = titleAt(pathname)
  }, [pathname])

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen])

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
              {account && (
                <li>
                  <LinkMenuItem
                    to={ACCOUNT_PATH}
                    icon={<AccountIcon account={account} size={18} />}
                    label={account.label}
                    description={account.description}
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

        <button
          type="button"
          className={styles.menuButton}
          aria-label="Open menu"
          aria-controls={DRAWER_ID}
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(true)}
        >
          <Menu size={22} aria-hidden="true" />
        </button>
      </header>

      <aside
        id={DRAWER_ID}
        className={cx(styles.drawer, 'glass', drawerOpen && styles.open)}
        aria-label="Main menu"
      >
        <div className={styles.drawerHeader}>
          <Brand onNavigate={closeDrawer} />
          <button type="button" className={styles.closeButton} aria-label="Close menu" onClick={closeDrawer}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <DrawerNav pathname={pathname} onNavigate={closeDrawer} />
        <div className={styles.drawerFooter}>
          <NavLink to="/profile" className={drawerItemClass} onClick={closeDrawer}>
            <Avatar profile={profile} size={22} />
            {profile.name}
          </NavLink>
          {account && (
            <Link to={ACCOUNT_PATH} className={styles.drawerItem} onClick={closeDrawer}>
              <AccountIcon account={account} size={18} />
              {account.signedIn ? account.description : account.label}
            </Link>
          )}
          <NavLink to="/preferences" className={drawerItemClass} onClick={closeDrawer}>
            <Settings size={18} aria-hidden="true" />
            Preferences
          </NavLink>
          <NavLink to={ABOUT_PATH} className={drawerItemClass} onClick={closeDrawer}>
            <Info size={18} aria-hidden="true" />
            About
          </NavLink>
          {FEEDBACK_URL && (
            <a href={FEEDBACK_URL} target="_blank" rel="noreferrer" className={styles.drawerItem}>
              <MessageSquare size={18} aria-hidden="true" />
              Send feedback
            </a>
          )}
          <div className={styles.social}>
            <SocialLinks />
          </div>
        </div>
      </aside>

      {drawerOpen && <div className={styles.scrim} aria-hidden="true" onClick={closeDrawer} />}

      <UpdateBar />
      <CloudBar />

      <main className={styles.main}>
        <div className={cx(styles.content, wide && styles.wide)}>
          <ActionBarSlot value={actionBarSlot}>
            <Suspense fallback={<p className={styles.loading}>Loading…</p>}>
              <Outlet />
            </Suspense>
          </ActionBarSlot>
        </div>
      </main>

      {/* Pages' action bars render here, pinned to the window's bottom edge (see ActionBar). */}
      <div ref={setActionBarSlot} className={cx(styles.actionBarSlot, wide && styles.wide)} />
    </div>
  )
}

function AccountIcon({ account, size }: { account: AccountLink; size: number }) {
  const Icon = account.signedIn ? CircleUserRound : LogIn
  return <Icon size={size} aria-hidden="true" />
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

const drawerItemClass = ({ isActive }: { isActive: boolean }) =>
  cx(styles.drawerItem, isActive && styles.drawerItemActive)

/** Every page, by the top bar's grouping, for the narrow screens' drawer. */
function DrawerNav({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  const link = (section: Section) => (
    <li key={section.path}>
      <NavLink
        to={section.path}
        end={section.end}
        className={() => drawerItemClass({ isActive: sectionContains(section, pathname) })}
        onClick={onNavigate}
      >
        <section.icon size={18} aria-hidden="true" />
        {section.label}
      </NavLink>
      {section.children && (
        <ul className={styles.drawerNested} aria-label={`${section.label} pages`}>
          {section.children.map((page) => (
            <li key={page.path}>
              <NavLink
                to={page.path}
                end={page.end ?? false}
                className={({ isActive }) => cx(styles.drawerNestedLink, isActive && styles.drawerItemActive)}
                onClick={onNavigate}
              >
                <page.icon size={15} aria-hidden="true" />
                {page.label}
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </li>
  )

  return (
    <nav aria-label="Main" className={styles.drawerNav}>
      <ul className={styles.drawerList}>{link(HOME)}</ul>
      {NAV.map((entry) =>
        entry.kind === 'menu' ? (
          <div key={entry.label} className={styles.drawerGroup}>
            <p className={styles.drawerGroupTitle} id={`drawer-${entry.label}`}>
              {entry.label}
            </p>
            <ul className={styles.drawerList} aria-labelledby={`drawer-${entry.label}`}>
              {entry.sections.map(link)}
            </ul>
          </div>
        ) : (
          <ul key={entry.section.path} className={styles.drawerList}>
            {link(entry.section)}
          </ul>
        ),
      )}
    </nav>
  )
}
