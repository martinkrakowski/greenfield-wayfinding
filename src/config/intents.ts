import type { Store } from '../lib/stores'

/**
 * "What brings you in?": one optional tap that tells the app what kind of visit this is, so the
 * Discover strip can point at the quieter stores that fit it. Browsers are the visitors the mall can
 * actually redirect; "Quick errand" lets task-focused shoppers say "stay out of my way".
 */
export type IntentId = 'browse' | 'bite' | 'gift' | 'kids' | 'errand'

export type Intent = {
  id: IntentId
  label: string
  emoji: string
  /** The Discover strip's heading for this visit. */
  discoverHint: string
  /** Which stores fit; omitted means any store (browsing). */
  fits?: (s: Store) => boolean
  /** Quick errand: Discover shows at most this many cards (the nearest open quiet store), not a strip. */
  discoverLimit?: number
}

const sellsAny = (s: Store, words: string[]) => s.sells.some((item) => words.some((w) => item.toLowerCase().includes(w)))

export const INTENTS: readonly Intent[] = [
  { id: 'browse', label: 'Just browsing', emoji: '🛍', discoverHint: 'Local shops worth the walk' },
  { id: 'bite', label: 'Grab a bite', emoji: '🍽', discoverHint: 'Quieter places to eat', fits: (s) => s.group === 'Food' },
  { id: 'gift', label: 'Find a gift', emoji: '🎁', discoverHint: 'Gift ideas from local shops', fits: (s) => sellsAny(s, ['gift', 'jewel', 'candle', 'beauty']) },
  { id: 'kids', label: 'For the kids', emoji: '🧸', discoverHint: 'Treats and crafts for kids', fits: (s) => sellsAny(s, ['toy', 'craft', 'candy', 'sweets']) },
  { id: 'errand', label: 'Quick errand', emoji: '⚡', discoverHint: 'Nearest quiet shop', discoverLimit: 1 },
]

export function intentById(id: string | undefined): Intent | undefined {
  return INTENTS.find((i) => i.id === id)
}
