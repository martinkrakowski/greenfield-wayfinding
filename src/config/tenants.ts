/**
 * Per-tenant data the map doesn't carry: opening hours and what each store sells.
 *
 * Greenfield Mall is the fictional customer from the brief, so this is invented demo data keyed by
 * the store's display name on the map. In production it would come from Greenfield's leasing /
 * tenant system (or Mappedin's location profiles, which support hours), not from code.
 */

/** Opening hours for one day, in 24h "HH:MM" mall-local time; null means closed all day. */
export type DayHours = { open: string; close: string } | null
/** Sunday-first, matching Date.getDay(). */
export type WeekHours = [DayHours, DayHours, DayHours, DayHours, DayHours, DayHours, DayHours]

const h = (open: string, close: string): DayHours => ({ open, close })

/** The mall's own hours (also shown in the About dialog). */
export const MALL_HOURS: WeekHours = [h('11:00', '18:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00'), h('10:00', '21:00')]
/** Food court and restaurants open earlier for breakfast. */
const FOOD_HOURS: WeekHours = [h('10:00', '18:00'), h('08:00', '21:00'), h('08:00', '21:00'), h('08:00', '21:00'), h('08:00', '21:00'), h('08:00', '21:00'), h('08:00', '21:00')]

export type Tenant = {
  /** What the store sells, matched by search ("toys", "magazines"). Lower case. */
  sells: string[]
  /** Omit to use the mall's hours. */
  hours?: WeekHours
}

export const tenants: Record<string, Tenant> = {
  'Bead Boutique': { sells: ['jewelry', 'jewellery', 'necklaces', 'bracelets', 'earrings', 'beads', 'gifts', 'rings'] },
  "Bob's Burger Club": { sells: ['burgers', 'fries', 'milkshakes', 'lunch', 'dinner', 'vegetarian'], hours: FOOD_HOURS },
  'Confectionary Goods': { sells: ['candy', 'chocolate', 'sweets', 'gummies', 'treats', 'gifts', 'party favours'] },
  "Dan's Thrift Shop": { sells: ['second-hand clothing', 'vintage', 'jackets', 'books', 'records', 'used clothes'] },
  'Discount Shop': { sells: ['household goods', 'party supplies', 'cleaning supplies', 'snacks', 'toys', 'seasonal decor', 'batteries'] },
  'Drug Store': { sells: ['pharmacy', 'prescriptions', 'vitamins', 'first aid', 'sunscreen', 'toiletries', 'baby supplies', 'magazines', 'greeting cards'], hours: [h('10:00', '18:00'), h('08:00', '22:00'), h('08:00', '22:00'), h('08:00', '22:00'), h('08:00', '22:00'), h('08:00', '22:00'), h('09:00', '22:00')] },
  'Electronics Lab': { sells: ['cameras', 'photography', 'lenses', 'phone accessories', 'chargers', 'headphones', 'batteries', 'memory cards'] },
  'Fill Your Closets': { sells: ['clothing', 'jeans', 't-shirts', 'jackets', 'shoes', 'unisex fashion', 'hats'] },
  Gamespot: { sells: ['video games', 'consoles', 'board games', 'children’s toys', 'kids toys', 'toys', 'collectibles', 'trading cards'] },
  'Grocery Store': { sells: ['groceries', 'produce', 'bread', 'milk', 'flowers', 'magazines', 'snacks', 'drinks', 'baby food'], hours: [h('08:00', '20:00'), h('07:00', '22:00'), h('07:00', '22:00'), h('07:00', '22:00'), h('07:00', '22:00'), h('07:00', '22:00'), h('07:00', '22:00')] },
  "Lyn's Bakery": { sells: ['bread', 'pastries', 'cakes', 'birthday cakes', 'coffee', 'croissants', 'breakfast'], hours: FOOD_HOURS },
  'Mall Office': { sells: ['leasing', 'management', 'lost and found'], hours: [null, h('09:00', '17:00'), h('09:00', '17:00'), h('09:00', '17:00'), h('09:00', '17:00'), h('09:00', '17:00'), null] },
  'Mall Reception': { sells: ['gift cards', 'information', 'stroller rental', 'wheelchair loan', 'lost and found', 'phone charging'] },
  'Mediterranean Tonite': { sells: ['shawarma', 'falafel', 'hummus', 'salads', 'lunch', 'dinner', 'vegetarian'], hours: FOOD_HOURS },
  'Pancake Stack': { sells: ['pancakes', 'waffles', 'breakfast', 'brunch', 'coffee'], hours: [h('09:00', '15:00'), h('07:00', '15:00'), h('07:00', '15:00'), h('07:00', '15:00'), h('07:00', '15:00'), h('07:00', '15:00'), h('08:00', '15:00')] },
  'Paper and Stationary': { sells: ['stationery', 'notebooks', 'pens', 'greeting cards', 'magazines', 'books', 'gift wrap', 'art supplies', 'school supplies'] },
  "Ron's Construction Depot": { sells: ['tools', 'hardware', 'paint', 'lumber', 'garden supplies', 'light bulbs', 'batteries'], hours: [h('09:00', '18:00'), h('07:00', '21:00'), h('07:00', '21:00'), h('07:00', '21:00'), h('07:00', '21:00'), h('07:00', '21:00'), h('07:00', '21:00')] },
  'Soap Stop': { sells: ['soap', 'bath bombs', 'skincare', 'lotion', 'candles', 'gifts', 'beauty'] },
  'Sun Restaurant': { sells: ['chinese food', 'dumplings', 'noodles', 'rice', 'lunch', 'dinner', 'vegetarian'], hours: FOOD_HOURS },
  'Taco Tuesday': { sells: ['tacos', 'burritos', 'nachos', 'mexican food', 'lunch', 'dinner', 'vegetarian'], hours: FOOD_HOURS },
  'The Calzone Zone': { sells: ['calzones', 'pizza', 'italian food', 'salads', 'lunch', 'dinner', 'vegetarian'], hours: FOOD_HOURS },
  'The Korean BBQ Corner': { sells: ['korean bbq', 'bibimbap', 'kimchi', 'rice bowls', 'lunch', 'dinner'], hours: FOOD_HOURS },
  // Closed Mondays: gives the demo a store that is closed during mall hours.
  "Vanessa's Craft Store": { sells: ['arts and crafts', 'yarn', 'knitting', 'paint', 'art supplies', 'children’s crafts', 'kids crafts', 'scrapbooking', 'fabric'], hours: [h('11:00', '17:00'), null, h('10:00', '19:00'), h('10:00', '19:00'), h('10:00', '19:00'), h('10:00', '19:00'), h('10:00', '19:00')] },
  Washroom: { sells: ['restroom', 'toilet', 'bathroom', 'family room', 'baby changing'] },
}
