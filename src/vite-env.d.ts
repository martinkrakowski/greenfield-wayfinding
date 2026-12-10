/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_MAPPEDIN_KEY: string
  readonly VITE_MAPPEDIN_SECRET: string
  readonly VITE_MAPPEDIN_MAP_ID: string
  /** `commons` builds on Greenfield Commons; unset or `legacy` is the previous runtime. */
  readonly VITE_VENUE?: 'legacy' | 'commons'
}
