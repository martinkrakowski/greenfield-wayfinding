import { MAX_STOPS, storeSlug, type PlanResult, type PlanStop } from './plan'
import { openStatus } from './hours'
import { trafficRank } from '../config/traffic'
import { searchStores, type Store } from './stores'

/**
 * On-device trip planner: a plain-text request ("toys, lunch, then go home") becomes stops, with no
 * network and no model. Pure functions, so the same rules serve the Plan button and the Swap button.
 *
 * Order per clause: the whole clause is searched first (so "gift wrap" and "arts and crafts" match as
 * items), then a " and " is split, then each word is tried alone, then the meal and gift keyword rules.
 */

/** Leaving phrases only: a bare "home" (as in "home decor") is not a destination. */
const LEAVE = /\b((go|head|going|heading|went|get)\s+(back\s+)?home|(back\s+)?to (the|my) car|^\s*(the|my) car\s*$|leave)\b/i
const LEAVE_ALL = new RegExp(LEAVE.source, 'gi')
const MEAL = /\b(lunch|dinner|breakfast|brunch|coffee|snacks?|eat|food|a bite)\b/i
const GIFT = /\b(gifts?|presents?|something for (my |a |an |the )?(wife|husband|mom|mum|mother|dad|father|partner|friend|girlfriend|boyfriend|sister|brother))\b/i

/** Gift stores: first those that sell gifts, then jewelry, beauty and candle stores. */
const GIFT_PRIMARY = 'gifts'
const GIFT_SECONDARY = ['jewelry', 'jewellery', 'beauty', 'candles']

const FILLER = new Set([
  'i', 'im', 'i\'m', 'i’m', 'would', 'like', 'to', 'want', 'need', 'buy', 'get', 'grab', 'find', 'pick', 'up', 'some', 'a', 'an',
  'the', 'for', 'my', 'kids', 'children', 'please', 'me', 'and', 'before', 'after', 'then', 'looking', 'go', 'visit', 'shop', 'store',
])

const NO_MATCH = 'I couldn’t match that to a store. Try naming what you need, like “toys” or “lunch”.'

type Kind = 'meal' | 'gift' | 'search'
type Found = { need: string; store: Store; suggested?: boolean }
type Ctx = { stores: Store[]; now: Date; respectHours: boolean; taken: Set<string>; quietBias: boolean }

/** Clause boundaries: punctuation, line breaks and "then". "and" is handled separately, only when needed. */
const BOUNDARY = /\s*(?:[.;,]|\r?\n|\bthen\b)\s*/i

/** The words of a clause that are not filler, lower-cased. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'’ -]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(w))
}

function isOpen(s: Store, ctx: Ctx): boolean {
  return !ctx.respectHours || openStatus(s.displayName, ctx.now).open
}

function available(s: Store, ctx: Ctx): boolean {
  return !ctx.taken.has(s.displayName) && isOpen(s, ctx)
}

/**
 * Stores matching a query by name, category or what they sell (searchStores). Name and category hits
 * come first; then stores with more items matching the query, so Gamespot's three toy items beat a
 * store with one; then, among equal fits, quieter stores (config/traffic). `fit` is the part of the
 * rank before the traffic tie-break.
 */
type Ranked = { s: Store; fit: string }
function rankedSearch(query: string, stores: Store[], quietBias = true): Ranked[] {
  const q = query.toLowerCase().trim()
  if (!q) return []
  const parts = q.split(/\s+/)
  const itemScore = (s: Store) => s.sells.filter((item) => parts.every((w) => item.toLowerCase().includes(w))).length
  const nameHit = (s: Store) => s.displayName.toLowerCase().includes(q) || `${s.category} ${s.group}`.toLowerCase().includes(q)
  return searchStores(stores, q)
    .map((s, i) => ({ s, i, tier: nameHit(s) ? 0 : 1, n: itemScore(s) }))
    .sort((a, b) => a.tier - b.tier || b.n - a.n || (quietBias ? trafficRank(a.s) - trafficRank(b.s) : 0) || a.i - b.i)
    .map((x) => ({ s: x.s, fit: `${x.tier}:${x.n}` }))
}

function searchCandidates(query: string, stores: Store[], quietBias = true): Store[] {
  return rankedSearch(query, stores, quietBias).map((r) => r.s)
}

/**
 * The first available candidate, and whether it was a quieter pick among equal fits: another
 * available store with the same fit but more traffic came after it. That is the tie-break the
 * shopper never sees, so the plan says so ("Suggested by Greenfield").
 */
function pickFrom(ranked: Ranked[], ctx: Ctx): { store: Store; suggested: boolean } | undefined {
  const hit = ranked.find((r) => available(r.s, ctx))
  if (!hit) return undefined
  const suggested = ctx.quietBias && ranked.some((r) => r !== hit && r.fit === hit.fit && available(r.s, ctx) && trafficRank(r.s) > trafficRank(hit.s))
  return { store: hit.s, suggested }
}

/** Food stores, those selling the meal word first. */
function rankedMeals(need: string, stores: Store[], quietBias = true): Ranked[] {
  const food = stores.filter((s) => s.group === 'Food')
  const matching = food.filter((s) => s.sells.some((item) => item.toLowerCase().includes(need)))
  // Among equally good fits, the quieter place first: it's the visit that helps the mall most.
  const quiet = (a: Store, b: Store) => (quietBias ? trafficRank(a) - trafficRank(b) : 0)
  return [
    ...[...matching].sort(quiet).map((s) => ({ s, fit: 'sells' })),
    ...food.filter((s) => !matching.includes(s)).sort(quiet).map((s) => ({ s, fit: 'food' })),
  ]
}

function mealCandidates(need: string, stores: Store[], quietBias = true): Store[] {
  return rankedMeals(need, stores, quietBias).map((r) => r.s)
}

/** Gift stores: those selling gifts first, then jewelry, beauty and candle stores. */
function giftCandidates(stores: Store[]): Store[] {
  const gifts = stores.filter((s) => s.sells.includes(GIFT_PRIMARY))
  const others = stores.filter((s) => !gifts.includes(s) && s.sells.some((i) => GIFT_SECONDARY.includes(i)))
  return [...gifts, ...others]
}

function mealNeed(word: string): string {
  return word.toLowerCase().replace(/^snacks$/, 'snack')
}

/** Step 1 of a clause: the whole remainder, searched as one query. */
function resolveWhole(text: string, ctx: Ctx): Found | undefined {
  const ws = words(text)
  if (ws.length === 0) return undefined
  const q = ws.join(' ')
  const hit = pickFrom(rankedSearch(q, ctx.stores, ctx.quietBias), ctx)
  return hit ? { need: q, ...hit } : undefined
}

/** A clause on its own: whole remainder, then each word alone, then the meal and gift keyword rules. */
function resolveClause(text: string, ctx: Ctx): Found | undefined {
  const whole = resolveWhole(text, ctx)
  if (whole) return whole
  for (const w of words(text)) {
    const hit = pickFrom(rankedSearch(w, ctx.stores, ctx.quietBias), ctx)
    if (hit) return { need: w, ...hit }
  }
  const meal = MEAL.exec(text)
  if (meal) {
    const need = mealNeed(meal[1] ?? meal[0] ?? '')
    const hit = pickFrom(rankedMeals(need, ctx.stores, ctx.quietBias), ctx)
    if (hit) return { need, ...hit }
  }
  if (GIFT.test(text)) {
    const hit = giftCandidates(ctx.stores).find((s) => available(s, ctx))
    if (hit) return { need: 'gift', store: hit }
  }
  return undefined
}

/**
 * One segment between boundaries. The whole segment goes first; only if it finds nothing is it split
 * on " and " and each part resolved in turn. Each store picked is marked taken straight away.
 */
function resolveSegment(text: string, ctx: Ctx): Found[] {
  const pieces: Found[] = []
  const accept = (f: Found | undefined) => {
    if (!f) return
    ctx.taken.add(f.store.displayName)
    pieces.push(f)
  }
  const whole = resolveWhole(text, ctx)
  if (whole) {
    accept(whole)
  } else if (/\s+and\s+/i.test(text)) {
    for (const part of text.split(/\s+and\s+/i)) accept(resolveClause(part, ctx))
  } else {
    accept(resolveClause(text, ctx))
  }
  return pieces
}

function summarize(parts: { need: string; name: string }[], home: boolean): string {
  if (parts.length === 0) return home ? 'Back to your car.' : NO_MATCH
  const items = parts.map((p) => `${p.need === 'gift' ? 'a gift' : p.need} at ${p.name}`)
  const head = `${parts.length} stop${parts.length === 1 ? '' : 's'}: ${items.join(', ')}`
  return home ? `${head}, then back to your car.` : `${head}.`
}

/**
 * Plan a trip from a typed request without a network call. Closed stores are skipped unless
 * `respectHours` is false; a store is never picked twice; at most MAX_STOPS stops.
 */
export function planOnDevice(text: string, stores: Store[], now: Date, opts?: { respectHours?: boolean; quietBias?: boolean }): PlanResult {
  const ctx: Ctx = { stores, now, respectHours: opts?.respectHours !== false, taken: new Set(), quietBias: opts?.quietBias !== false }
  const stops: PlanStop[] = []
  const named: { need: string; name: string }[] = []
  const dropped: string[] = []
  let home = false

  for (let seg of text.split(BOUNDARY).map((c) => c.trim()).filter(Boolean)) {
    if (LEAVE.test(seg)) {
      home = true
      seg = seg.replace(LEAVE_ALL, ' ')
    }
    const need = words(seg).join(' ')
    if (!need) continue
    if (stops.length >= MAX_STOPS) {
      dropped.push(`${need} (${MAX_STOPS}-stop limit)`)
      continue
    }
    const found = resolveSegment(seg, ctx)
    for (const f of found) {
      if (stops.length >= MAX_STOPS) {
        dropped.push(`${f.need} (${MAX_STOPS}-stop limit)`)
        continue
      }
      stops.push({ slug: storeSlug(f.store.displayName), need: f.need, ...(f.suggested ? { suggested: true } : {}) })
      named.push({ need: f.need, name: f.store.displayName })
    }
    // Nothing open matched: say so if a closed store would have, rather than dropping the need silently.
    if (found.length === 0 && ctx.respectHours && resolveSegment(seg, { ...ctx, respectHours: false, taken: new Set(ctx.taken) }).length > 0) dropped.push(`${need} (closed)`)
  }

  return { stops, home, source: 'device', summary: summarize(named, home), dropped }
}

/** "Left out: toys (closed), lunch (5-stop limit)", or undefined when nothing was dropped. */
export function leftOutNotice(dropped: readonly string[] | undefined): string | undefined {
  return dropped && dropped.length > 0 ? `Left out: ${dropped.join(', ')}` : undefined
}

/**
 * Up to three other open stores for the same need, for the Swap button. `exclude` takes store slugs
 * or display names; excluded stores are left out.
 */
export function alternativesFor(need: string, stores: Store[], now: Date, exclude: string[], respectHours = true, quietBias = true): Store[] {
  const kind: Kind = need === 'gift' ? 'gift' : MEAL.test(need) ? 'meal' : 'search'
  const candidates =
    kind === 'gift' ? giftCandidates(stores) : kind === 'meal' ? mealCandidates(mealNeed(need), stores, quietBias) : searchCandidates(need, stores, quietBias)
  return candidates
    .filter((s) => isOpen(s, { stores, now, respectHours, taken: new Set(), quietBias }))
    .filter((s) => !exclude.includes(storeSlug(s.displayName)) && !exclude.includes(s.displayName))
    .slice(0, 3)
}
