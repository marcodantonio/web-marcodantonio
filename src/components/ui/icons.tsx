/** Local SVG artwork adapted from Lucide 1.96.0. ISC and Feather MIT notices in /lucide-LICENSE.txt. */
import { svgIcon, type IconComponent } from './icon'

export type { IconComponent, IconProps } from './icon'

/** Lucide `arrow-down`. */
export const ArrowDown: IconComponent = (props) => svgIcon(props, <path d="M12 5v14M19 12l-7 7-7-7" />)

/** Lucide `arrow-down-to-line`. */
export const ArrowDownToLine: IconComponent = (props) => svgIcon(props, <path d="M12 17V3M6 11l6 6 6-6M19 21H5" />)

/** Lucide `arrow-right`. */
export const ArrowRight: IconComponent = (props) => svgIcon(props, <path d="M5 12h14M12 5l7 7-7 7" />)

/** Lucide `arrow-up`. */
export const ArrowUp: IconComponent = (props) => svgIcon(props, <path d="m5 12 7-7 7 7M12 19V5" />)

/** Lucide `camera`. */
export const Camera: IconComponent = (props) =>
  svgIcon(
    props,
    <>
      <path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z" />
      <circle cx="12" cy="13" r="3" />
    </>
  )

/** Lucide `check`. */
export const Check: IconComponent = (props) => svgIcon(props, <path d="M20 6 9 17l-5-5" />)

/** Lucide `circle-question-mark`. */
export const CircleHelp: IconComponent = (props) =>
  svgIcon(
    props,
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5M12 17h.01" />
    </>
  )

/** Lucide `flag`. */
export const Flag: IconComponent = (props) =>
  svgIcon(
    props,
    <path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528" />
  )

/** Lucide `map`. */
export const Map: IconComponent = (props) =>
  svgIcon(
    props,
    <path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0zM15 5.764v15M9 3.236v15" />
  )

/** Lucide `menu`. */
export const Menu: IconComponent = (props) => svgIcon(props, <path d="M4 5h16M4 12h16M4 19h16" />)

/** Lucide `monitor`. */
export const Monitor: IconComponent = (props) =>
  svgIcon(
    props,
    <>
      <rect width="20" height="14" x="2" y="3" rx="2" />
      <line x1="8" x2="16" y1="21" y2="21" />
      <line x1="12" x2="12" y1="17" y2="21" />
    </>
  )

/** Lucide `moon`. */
export const Moon: IconComponent = (props) =>
  svgIcon(
    props,
    <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
  )

/** Lucide `rotate-ccw`. */
export const RotateCcw: IconComponent = (props) =>
  svgIcon(props, <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5" />)

/** Lucide `sun`. */
export const Sun: IconComponent = (props) =>
  svgIcon(
    props,
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </>
  )

/** Lucide `users`. */
export const Users: IconComponent = (props) =>
  svgIcon(
    props,
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M16 3.128a4 4 0 0 1 0 7.744M22 21v-2a4 4 0 0 0-3-3.87" />
      <circle cx="9" cy="7" r="4" />
    </>
  )

/** Lucide `volume-2`. */
export const Volume2: IconComponent = (props) =>
  svgIcon(
    props,
    <path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298zM16 9a5 5 0 0 1 0 6M19.364 18.364a9 9 0 0 0 0-12.728" />
  )

/** Lucide `volume-x`. */
export const VolumeX: IconComponent = (props) =>
  svgIcon(
    props,
    <path d="M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298zM16.5 14.5l5-5M16.5 9.5l5 5" />
  )

/** Lucide `x`. */
export const X: IconComponent = (props) => svgIcon(props, <path d="M18 6 6 18M6 6l12 12" />)
