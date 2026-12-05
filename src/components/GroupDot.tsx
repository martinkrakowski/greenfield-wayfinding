import { GROUP_COLOR } from '../lib/colors'
import type { CategoryGroup } from '../lib/stores'

/** Small square swatch for a category group, the same colour as the store's fill on the map. */
export function GroupDot({ group }: Readonly<{ group: CategoryGroup }>) {
  return <span aria-hidden="true" className="size-3 shrink-0 rounded-[3px]" style={{ backgroundColor: GROUP_COLOR[group] }} />
}
