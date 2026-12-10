import type { ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function Svg({ size = 20, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      {children}
    </svg>
  )
}

export const SearchIcon = (p: IconProps) => <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>
export const CloseIcon = (p: IconProps) => <Svg {...p}><path d="M18 6 6 18M6 6l12 12" /></Svg>
export const BackIcon = (p: IconProps) => <Svg {...p}><path d="M15 18l-6-6 6-6" /></Svg>
export const NextIcon = (p: IconProps) => <Svg {...p}><path d="M9 18l6-6-6-6" /></Svg>
export const CarIcon = (p: IconProps) => <Svg {...p}><path d="M5 17h14M6 17v2M18 17v2M4 13l2-5a2 2 0 0 1 1.9-1.4h8.2A2 2 0 0 1 18 8l2 5v4H4z" /><circle cx="7.5" cy="13.5" r=".5" fill="currentColor" /><circle cx="16.5" cy="13.5" r=".5" fill="currentColor" /></Svg>
export const PinIcon = (p: IconProps) => <Svg {...p}><path d="M12 21s-7-6-7-11.5A7 7 0 0 1 19 9.5C19 15 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></Svg>
export const WalkIcon = (p: IconProps) => <Svg {...p}><circle cx="13" cy="4" r="1.6" /><path d="M10 21l2-6 3 3v3M8 12l2-4 4 1 2 4M12 9l-1 5" /></Svg>
export const AccessibleIcon = (p: IconProps) => <Svg {...p}><circle cx="12" cy="4" r="1.6" /><path d="M10 8h3l1 5h4M10 8l-1 5a5 5 0 1 0 6 5" /></Svg>
export const HistoryIcon = (p: IconProps) => <Svg {...p}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l2.5 2.5" /></Svg>
export const ResetIcon = (p: IconProps) => <Svg {...p}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></Svg>
export const ChevronDownIcon = (p: IconProps) => <Svg {...p}><path d="m6 9 6 6 6-6" /></Svg>

/** Direction glyphs for steps. */
export const TurnLeftIcon = (p: IconProps) => <Svg {...p}><path d="M14 20v-7a4 4 0 0 0-4-4H5" /><path d="m9 5-4 4 4 4" /></Svg>
export const TurnRightIcon = (p: IconProps) => <Svg {...p}><path d="M10 20v-7a4 4 0 0 1 4-4h5" /><path d="m15 5 4 4-4 4" /></Svg>
export const StraightIcon = (p: IconProps) => <Svg {...p}><path d="M12 20V5" /><path d="m7 9 5-5 5 5" /></Svg>
export const UTurnIcon = (p: IconProps) => <Svg {...p}><path d="M8 20V9a4 4 0 0 1 8 0v4" /><path d="m12 10 4 4 4-4" /></Svg>
export const ElevatorIcon = (p: IconProps) => <Svg {...p}><rect x="5" y="3" width="14" height="18" rx="2" /><path d="m9 9 3-3 3 3M9 15l3 3 3-3" /></Svg>
export const EscalatorIcon = (p: IconProps) => <Svg {...p}><path d="M3 19h4l10-10h4" /><path d="M14 5h4v4" /></Svg>
export const StairsIcon = (p: IconProps) => <Svg {...p}><path d="M4 20h4v-4h4v-4h4V8h4" /></Svg>
export const FlagIcon = (p: IconProps) => <Svg {...p}><path d="M5 21V4M5 4h11l-2 4 2 4H5" /></Svg>

export const ChevronUpIcon = (p: IconProps) => <Svg {...p}><path d="m6 15 6-6 6 6" /></Svg>
export const PlusIcon = (p: IconProps) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>
export const MinusIcon = (p: IconProps) => <Svg {...p}><path d="M5 12h14" /></Svg>
export const RecenterIcon = (p: IconProps) => <Svg {...p}><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></Svg>
export const TagIcon = (p: IconProps) => <Svg {...p}><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z" /><circle cx="7.5" cy="7.5" r="1.5" /></Svg>
