/**
 * The tab icon doubles as the logo, so the top bar, the welcome, the tab and the installed app
 * (its icons are made from the same drawing by scripts/build-app-icons.py) always match.
 */
const LOGO_URL = `${import.meta.env.BASE_URL}favicon.svg`

interface LogoProps {
  /** Width and height in CSS pixels. */
  size: number
  className?: string
}

/** Decorative: every place that shows it also says "castle vision" in text. */
export function Logo({ size, className }: LogoProps) {
  return <img className={className} src={LOGO_URL} alt="" width={size} height={size} draggable={false} />
}
