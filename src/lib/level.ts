import { useEffect, useReducer } from 'react'
import type { MapPoint } from '../map/types'

export type LevelFollow = {
  /** The level the visitor's place is on. */
  hereLevelId?: string
  /** The levels the route on screen touches, in the order they are walked. */
  routeLevelIds?: readonly string[]
  /** The route's listed steps, and the one being read (null on the overview). */
  steps: readonly { readonly at: MapPoint }[]
  activeStep: number | null
  selectedLevelId?: string
  /** Shown when nothing else says. */
  fallbackLevelId: string
}

/**
 * The level the map follows: the active step's, else the route's first, else the selected store's,
 * else the visitor's. A level-change step sits where it starts; the next step sits on the new level.
 */
export function followedLevel(f: LevelFollow): string {
  const stepLevel = f.activeStep === null ? undefined : f.steps[f.activeStep]?.at.levelId
  return stepLevel ?? f.routeLevelIds?.[0] ?? f.selectedLevelId ?? f.hereLevelId ?? f.fallbackLevelId
}

export type LevelState = { readonly manual?: string }
export type LevelAction = { type: 'choose'; levelId: string } | { type: 'follow' }

/** A tap on the switcher holds until the next follow event. */
export function levelReducer(state: LevelState, action: LevelAction): LevelState {
  if (action.type === 'choose') return { manual: action.levelId }
  return state.manual === undefined ? state : {}
}

export function shownLevel(followed: string, state: LevelState): string {
  return state.manual ?? followed
}

/** What counts as an event the level follows again: any of these changing drops a manual choice. */
export type LevelEvents = { route: unknown; activeStep: number | null; selectedId?: string; herePlace?: string }

export function useShownLevel(followed: string, events: LevelEvents): { levelId: string; choose: (levelId: string) => void } {
  const [state, dispatch] = useReducer(levelReducer, {})
  const { route, activeStep, selectedId, herePlace } = events
  useEffect(() => dispatch({ type: 'follow' }), [route, activeStep, selectedId, herePlace])
  const levelId = shownLevel(followed, state)
  // The map echoes every level it is given; only a different level is a choice.
  return {
    levelId,
    choose: (chosen) => {
      if (chosen !== levelId) dispatch({ type: 'choose', levelId: chosen })
    },
  }
}
