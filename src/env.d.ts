/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SHARED_BUILD?: string
  readonly VITE_SIGN_IN_REQUIRED?: string
  readonly VITE_FEEDBACK_URL?: string
  readonly VITE_MAIA_URL?: string
  readonly VITE_SOURCE_URL?: string
  /** package.json's version, set by vite.config.ts. */
  readonly VITE_APP_VERSION: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
