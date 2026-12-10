/** A `?e=<entrance id>` URL parameter (the entry QR): the id if it is one of `valid`, else undefined. Kept beside `urlClock` in spirit; a separate file so settings.tsx stays components-only. */
export function urlEntrance(valid: readonly string[], search: string = typeof location === 'undefined' ? '' : location.search): string | undefined {
  const e = new URLSearchParams(search).get('e')
  return e && valid.includes(e) ? e : undefined
}
