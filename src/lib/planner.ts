import { MAX_STOPS, storeSlug, type PlanResult, type PlanStop } from './plan'
import { openStatus } from './hours'
import { searchStores, type Store } from './stores'

/**
 * On-device trip planner: a plain-text request ("toys, lunch, then go home") becomes stops, with no
 * network and no model. Pure functions, so the same rules serve the Plan button and the Swap button.
 */

const HOME = /\b(go home|head home|back to (the|my) car|home|leave)\b/i
const MEAL = /\b(lunch|dinner|breakfast|brunch|coffee|snacks?|eat|food|a bite)\b/i
const GIFT = /\b(gifts?|presents?|something for (my |a |an |the )?(wife|husband|mom|mum|mother|dad|father|partner|friend|girlfriend|boyfriend|sister|brother))\b/i

/** Gift stores: first those that sell gifts, then jewelry, beauty and candle stores. */
const GIFT_PRIMARY = 'gifts'
const GIFT_SECONDARY = ['jewelry', 'jewellery', 'beauty', 'candles']

const FILLER = new Set([
  'i', 'would', 'like', 'to', 'want', 'need', 'buy', 'get', 'grab', 'find', 'pick', 'up', 'some', 'a', 'an', 'the',
  'for', 'my', 'kids', 'children', 'please', 'me',
])

const NO_MATCH = 'I couldn’t match that to a store. Try naming what you need, like “toys” or “lunch”.'

type Kind = 'meal' | 'gift' | 'search'

/** Clauses in request order: split on commas, semicolons, "then", "and then" and "and". */
function splitClauses(text: string): string[] {
  return text
    .split(/\s*(?:[,;]|\band then\b|\bthen\b|\band\b)\s*/i)
    .map((c) => c.trim())
    .filter(Boolean)
}

/** Normalised text with filler words removed: "I would like to buy some toys for the kids" -> "toys". */
function remainder(clause: string): string {
  return clause
    .toLowerCase()
    .replace(/[^a-z0-9'’ -]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !FILLER.has(w))
    .join(' ')
}

/** Does the store sell an item containing this word? ("food" matches "chinese food"; "snack" matches "snacks".) */
function sellsWord(s: Store, word: string): boolean {
  return s.sells.some((item) => item.toLowerCase().includes(word))
}

/** Stores worth trying for a need, best first, before the open-now and not-yet-picked filters. */
function candidatesFor(kind: Kind, need: string, stores: Store[]): Store[] {
  if (kind === 'meal') {
    const food = stores.filter((s) => s.group === 'Food')
    const matching = food.filter((s) => sellsWord(s, need))
    return [...matching, ...food.filter((s) => !matching.includes(s))]
  }
  if (kind === 'gift') {
    const gifts = stores.filter((s) => s.sells.includes(GIFT_PRIMARY))
    const others = stores.filter((s) => !gifts.includes(s) && s.sells.some((i) => GIFT_SECONDARY.includes(i)))
    return [...gifts, ...others]
  }
  return searchStores(stores, need)
}

function isOpen(s: Store, now: Date): boolean {
  return openStatus(s.displayName, now).open
}

function mealNeed(word: string): string {
  return word.toLowerCase().replace(/^snacks$/, 'snack')
}

/** Which kind of need a clause names, or undefined when the clause names nothing usable. */
function classify(clause: string): { kind: Kind; need: string } | undefined {
  const meal = MEAL.exec(clause)
  if (meal) return { kind: 'meal', need: mealNeed(meal[1] ?? meal[0]) }
  if (GIFT.test(clause)) return { kind: 'gift', need: 'gift' }
  const need = remainder(clause)
  return need ? { kind: 'search', need } : undefined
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
export function planOnDevice(text: string, stores: Store[], now: Date, opts?: { respectHours?: boolean }): PlanResult {
  const respectHours = opts?.respectHours !== false
  const stops: PlanStop[] = []
  const named: { need: string; name: string }[] = []
  const taken = new Set<string>()
  let home = false

  for (const clause of splitClauses(text)) {
    if (HOME.test(clause)) {
      home = true
      continue
    }
    const found = classify(clause)
    if (!found || stops.length >= MAX_STOPS) continue

    const pick = candidatesFor(found.kind, found.need, stores).find(
      (s) => !taken.has(s.displayName) && (!respectHours || isOpen(s, now)),
    )
    if (!pick) continue

    taken.add(pick.displayName)
    stops.push({ slug: storeSlug(pick.displayName), need: found.need })
    named.push({ need: found.need, name: pick.displayName })
  }

  return { stops, home, source: 'device', summary: summarize(named, home) }
}

/**
 * Up to three other open stores for the same need, for the Swap button. `exclude` takes store slugs
 * or display names; excluded stores are left out.
 */
export function alternativesFor(need: string, stores: Store[], now: Date, exclude: string[]): Store[] {
  const kind: Kind = need === 'gift' ? 'gift' : MEAL.test(need) ? 'meal' : 'search'
  return candidatesFor(kind, need, stores)
    .filter((s) => isOpen(s, now) && !exclude.includes(storeSlug(s.displayName)) && !exclude.includes(s.displayName))
    .slice(0, 3)
}
