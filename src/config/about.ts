/**
 * "About this mall" content, one per property. Greenfield Mall is the fictional customer from the
 * brief, so everything here is invented demo copy; on a real deployment the mall's marketing team
 * owns it (and it would come from their CMS, not the code).
 */
export const about = {
  welcome: 'Welcome to Greenfield Mall',
  intro:
    'Over 20 shops, a sunny food court and everything you need for the week, all on one easy level. Find a store, get walking directions from where you parked, and we’ll remember the way back to your car.',
  hours: [
    { days: 'Monday – Saturday', time: '10:00 am – 9:00 pm' },
    { days: 'Sunday', time: '11:00 am – 6:00 pm' },
    { days: 'Food court', time: 'Opens 8:00 am daily' },
  ],
  hoursNote: 'Holiday hours vary; some stores keep their own hours.',
  amenities: [
    { icon: '🚻', label: 'Washrooms', detail: 'Next to Dan’s Thrift Shop, with a family room' },
    { icon: '♿', label: 'Step-free routes', detail: 'Turn on “Step-free route” in directions' },
    { icon: '📶', label: 'Free Wi-Fi', detail: 'Join “Greenfield-Guest”, no password' },
    { icon: '🛒', label: 'Stroller & wheelchair loans', detail: 'Free at Mall Reception' },
  ],
  guestServices: {
    /** Must match a place name in the map's directory, so "Show me the way" can route there. */
    placeName: 'Mall Reception',
    detail: 'Lost and found, gift cards, and anything else you need.',
  },
  demoNote: 'Demo content: Greenfield Mall is a fictional mall.',
} as const
