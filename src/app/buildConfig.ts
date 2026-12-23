/**
 * What differs between the owner's own build and the build shared with beta testers
 * (`npm run build:beta`, settings in `.env.beta`). Read once at build time.
 */

/** A build others will use: assets licensed for personal use only are left out. */
export const SHARED_BUILD = import.meta.env.VITE_SHARED_BUILD === 'true'

/**
 * Whether courses, your games, the Training Plan and the rest of `GATED_FEATURES` need an account
 * (docs/plans/sign-in-wall.md). Only for a build with an account server behind it: ours, once the owner turns it on.
 */
export const SIGN_IN_REQUIRED = import.meta.env.VITE_SIGN_IN_REQUIRED === 'true'

/** Where testers send feedback; no link is shown without one. */
export const FEEDBACK_URL = import.meta.env.VITE_FEEDBACK_URL?.trim() || null

/** Where the app's source code is published (the GPL's offer of it); the About page links it once set. */
export const SOURCE_URL = import.meta.env.VITE_SOURCE_URL?.trim() || null

/** The release, from package.json. */
export const APP_VERSION = import.meta.env.VITE_APP_VERSION

/**
 * Where the Maia-3 model is downloaded from, when not from this site's own /models (static
 * hosts limit file size). The app checks its SHA-256 digest whatever the source.
 */
export const MAIA_URL = import.meta.env.VITE_MAIA_URL?.trim() || null
