import { createElement } from 'react'
import { loadCommons } from '../../venue/commons'
import { tenantExtras } from '../../venues/commons/pack'
import type { MapCanvasProps, VenueRuntime } from '../types'
import { MapCanvas } from './MapCanvas'
import { createWayfindSource } from './source'

/** The Greenfield Commons runtime: the source over the SDK's local router, and the plain map that draws it. */
export function createWayfindRuntime(): VenueRuntime {
  const venue = loadCommons()
  const Canvas = (props: MapCanvasProps) => createElement(MapCanvas, { ...props, venue })
  return { source: createWayfindSource(venue, { extras: tenantExtras }), MapCanvas: Canvas }
}
