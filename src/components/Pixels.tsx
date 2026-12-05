// Pixelarticons by Gerrit Halfmann (MIT). Nutrition glyphs drawn for Macros.
import type { SVGProps } from 'react'
type IconProps = SVGProps<SVGSVGElement> & { size?: number | string }
function glyph(name: string, path: string) {
  return function PixelIcon({ size = 22, className = '', ...props }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        shapeRendering="crispEdges"
        {...props}
        className={'pixel-icon pixel-' + name + ' ' + className}
      >
        <path d={path} fill="currentColor" fillRule="evenodd" stroke="none" />
      </svg>
    )
  }
}
export const Activity = glyph(
  'analytics',
  'M3 3h18v18H3V3zm16 2H5v14h14V5zM7 12h2v5H7v-5zm10-5h-2v10h2V7zm-6 3h2v2h-2v-2zm2 4h-2v3h2v-3z',
)
export const Apple = glyph(
  'heart',
  'M9 2H5v2H3v2H1v6h2v2h2v2h2v2h2v2h2v2h2v-2h2v-2h2v-2h2v-2h2v-2h2V6h-2V4h-2V2h-4v2h-2v2h-2V4H9V2zm0 2v2h2v2h2V6h2V4h4v2h2v6h-2v2h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5v-2H3V6h2V4h4z',
)
export const ArrowDownRight = glyph(
  'corner-down-right',
  'M6 16h10v2h2v-2h2v-2h-2v-2h-2v2H6V4H4v12h2zm10-4v-2h-2v2h2zm0 6v2h-2v-2h2z',
)
export const ArrowLeft = glyph(
  'arrow-left',
  'M20 11v2H8v2H6v-2H4v-2h2V9h2v2h12zM10 7H8v2h2V7zm0 0h2V5h-2v2zm0 10H8v-2h2v2zm0 0h2v2h-2v-2z',
)
export const ArrowRight = glyph(
  'arrow-right',
  'M4 11v2h12v2h2v-2h2v-2h-2V9h-2v2H4zm10-4h2v2h-2V7zm0 0h-2V5h2v2zm0 10h2v-2h-2v2zm0 0h-2v2h2v-2z',
)
export const BookOpen = glyph(
  'book-open',
  'M3 3h8v2H3v12h8V5h2v12h8V5h-8V3h10v16H13v2h-2v-2H1V3h2zm16 7h-4v2h4v-2zm-4-3h4v2h-4V7zm2 6h-2v2h2v-2z',
)
export const Bookmark = glyph(
  'bookmark',
  'M18 2H6v2h12v16h-2v-2h-2v-2h-4v2H8v2H6V2H4v20h4v-2h2v-2h4v2h2v2h4V2h-2z',
)
export const CalendarDays = glyph(
  'calendar-week',
  'M17 2h-2v2H9V2H7v2H3v18h18V4h-4V2zM7 6h12v2H5V6h2zM5 20V10h14v10H5zm12-8H7v2h10v-2z',
)
export const Camera = glyph(
  'camera',
  'M9 3H7v2H2v16h20V5h-5V3H9zm8 4h3v12H4V7h5V5h6v2h2zm-7 2h4v2h-4V9zm4 6h-4v2h4v-2h2v-4h-2v4zm-6-4h2v4H8v-4z',
)
export const CameraOff = glyph(
  'video-off',
  'M4 5H2v14h14v-4h2v2h2v2h2V5h-2v2h-2v2h-2V5H4zm10 12H4V7h10v10zm-4-6H8V9H6v2h2v2H6v2h2v-2h2v2h2v-2h-2v-2zm0 0V9h2v2h-2z',
)
export const ChartNoAxesColumn = glyph(
  'chart-bar',
  'M13 5h2v14h-2V5zm-2 4H9v10h2V9zm-4 4H5v6h2v-6zm12 0h-2v6h2v-6z',
)
export const ChevronDown = glyph(
  'chevron-down',
  'M7 8H5v2h2v2h2v2h2v2h2v-2h2v-2h2v-2h2V8h-2v2h-2v2h-2v2h-2v-2H9v-2H7V8z',
)
export const ChevronLeft = glyph(
  'chevron-left',
  'M16 5v2h-2V5h2zm-4 4V7h2v2h-2zm-2 2V9h2v2h-2zm0 2H8v-2h2v2zm2 2v-2h-2v2h2zm0 0h2v2h-2v-2zm4 4v-2h-2v2h2z',
)
export const ChevronRight = glyph(
  'chevron-right',
  'M8 5v2h2V5H8zm4 4V7h-2v2h2zm2 2V9h-2v2h2zm0 2h2v-2h-2v2zm-2 2v-2h2v2h-2zm0 0h-2v2h2v-2zm-4 4v-2h2v2H8z',
)
export const CircleCheck = glyph(
  'check',
  'M2 2h20v20H2z M4 4v16h16V4z M6 11h2v2h2v2h2v2H9v-2H7v-2H6z M12 13h2v2h-2z M14 11h2v2h-2z M16 9h2v2h-2z',
)
export const Clock3 = glyph('clock', 'M19 3H5v2H3v14h2v2h14v-2h2V5h-2V3zm0 2v14H5V5h14zm-8 2h2v6h4v2h-6V7z')
export const Copy = glyph('copy', 'M4 2h11v2H6v13H4V2zm4 4h12v16H8V6zm2 2v12h8V8h-8z')
export const Database = glyph(
  'server',
  'M3 3h18v18H3V3zm2 2v6h14V5H5zm14 8H5v6h14v-6zM7 7h2v2H7V7zm2 8H7v2h2v-2z',
)
export const Disc3 = glyph(
  'circle',
  'M17 3H7v2H5v2H3v10h2v2h2v2h10v-2h2v-2h2V7h-2V5h-2V3zm0 2v2h2v10h-2v2H7v-2H5V7h2V5h10z',
)
export const Download = glyph(
  'download',
  'M13 17V3h-2v10H9v-2H7v2h2v2h2v2h2zm8 2v-4h-2v4H5v-4H3v6h18v-2zm-8-6v2h2v-2h2v-2h-2v2h-2z',
)
export const Droplets = glyph(
  'drop',
  'M13 2h-2v2H9v4H7v4H5v6h2v2h2v2h6v-2h2v-2h2v-6h-2V8h-2V4h-2V2zm0 2v4h2v4h2v6h-2v2H9v-2H7v-6h2V8h2V4h2z',
)
export const Flashlight = glyph(
  'lightbulb-on',
  'M13 2h-2v4h2V2Zm2 6H9v2H7v4h2v4h6v-4h2v-4h-2V8Zm0 2v4h-2v2h-2v-2H9v-4h6ZM9 20h6v2H9v-2Zm14-9v2h-4v-2h4ZM5 13v-2H1v2h4Zm12-7h2v2h-2V6Zm2 0h2V4h-2v2ZM5 6h2v2H5V6Zm0 0V4H3v2h2Z',
)
export const ImagePlus = glyph(
  'image-plus',
  'M4 3h10v2H4v14h16v-8h2v10H2V3h2zm10 6h-2v2h-2v2H8v2H6v2h2v-2h2v-2h2v-2h2v2h2v2h2v-2h-2v-2h-2V9zM8 7H6v2h2V7zm10-4h2v2h2v2h-2v2h-2V7h-2V5h2V3z',
)
export const LibraryBig = glyph('book', 'M8 2h12v20H4V2h4zm4 8h-2v2H8V4H6v16h12V4h-4v8h-2v-2z')
export const Moon = glyph(
  'moon',
  'M6 2h8v2h-2v2h-2V4H6V2ZM4 6V4h2v2H4Zm0 10H2V6h2v10Zm2 2H4v-2h2v2Zm2 2H6v-2h2v2Zm10 0v2H8v-2h10Zm2-2v2h-2v-2h2Zm-2-4h2v4h2v-8h-2v2h-2v2Zm-6 0v2h6v-2h-6Zm-2-2h2v2h-2v-2Zm0 0V6H8v6h2Z',
)
export const NotebookPen = glyph(
  'home',
  'M14 2h-4v2H8v2H6v2H4v2H2v2h2v10h7v-6h2v6h7V12h2v-2h-2V8h-2V6h-2V4h-2V2zm0 2v2h2v2h2v2h2v2h-2v8h-3v-6H9v6H6v-8H4v-2h2V8h2V6h2V4h4z',
)
export const Pencil = glyph(
  'edit',
  'M18 2h-2v2h-2v2h-2v2h-2v2H8v2H6v2H4v2H2v6h6v-2h2v-2h2v-2h2v-2h2v-2h2v-2h2V8h2V6h-2V4h-2V2zm0 8h-2v2h-2v2h-2v2h-2v2H8v-2H6v-2h2v-2h2v-2h2V8h2V6h2v2h2v2zM6 16H4v4h4v-2H6v-2z',
)
export const Plug = glyph(
  'power',
  'M20 2h-2v4H6v2H4v8h2v2h2v4h8v-2h4v-2h-4v-2h4v-2h-4v-2H8v4H6V8h12V6h2V2zm-6 18h-4v-6h4v6z',
)
export const Plus = glyph('plus', 'M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7V4z')
export const Minus = glyph('minus', 'M4 11h16v2H4z')
export const RotateCcw = glyph(
  'undo',
  'M8 4h2v2H8V4zm10 6V8H8V6H6v2H4v2h2v2h2v2h2v-2H8v-2h10zm0 8v-8h2v8h-2zm0 0v2h-6v-2h6z',
)
export const Scale = glyph(
  'weighing-scale',
  'M4 2h16v2h2v16h-2v2H4v-2H2V4h2zM5 5v14h14V5z M7 6h10v2h1v3h-2v2H8v-2H6V8h1z M9 8v2h2v1h2V9h2V8h-2v1h-2V8z',
)
export const ScanLine = glyph(
  'label',
  'M3 2h18v20H3z M5 4v16h14V4z M7 6h10v3H7z M7 11h6v2H7z M15 11h2v2h-2z M7 15h6v2H7z M15 15h2v2h-2z',
)
export const Search = glyph(
  'search',
  'M6 2h8v2H6V2zM4 6V4h2v2H4zm0 8H2V6h2v8zm2 2H4v-2h2v2zm8 0v2H6v-2h8zm2-2h-2v2h2v2h2v2h2v2h2v-2h-2v-2h-2v-2h-2v-2zm0-8h2v8h-2V6zm0 0V4h-2v2h2z',
)
export const Settings2 = glyph(
  'gear',
  'M9 1h6v3h2V3h3v2h1v3h-2v2h4v5h-4v2h2v3h-2v1h-3v-2h-2v4H9v-4H7v2H4v-2H3v-3h2v-2H1V9h4V7H3V4h2V3h3v2h1z M10 8v1H8v5h1v2h5v-1h2v-5h-1V8z',
)
export const Share2 = glyph(
  'external-link',
  'M21 11V3h-8v2h4v2h-2v2h-2v2h-2v2H9v2h2v-2h2v-2h2V9h2V7h2v4h2zM11 5H3v16h16v-8h-2v6H5V7h6V5z',
)
export const ShieldCheck = glyph(
  'shield',
  'M22 2H2v12h2V4h16v10h2V2zM6 14H4v2h2v-2zm0 2h2v2h2v2H8v-2H6v-2zm4 4v2h4v-2h2v-2h-2v2h-4zm10-6h-2v2h-2v2h2v-2h2v-2z',
)
export const SlidersHorizontal = glyph(
  'sliders-horizontal',
  'M2 6h3V3h6v3h11v2H11v3H5V8H2z M7 5v4h2V5z M2 16h11v-3h6v3h3v2h-3v3h-6v-3H2z M15 15v4h2v-4z',
)
export const Sparkles = glyph(
  'zap',
  'M12 1h2v8h8v4h-2v-2h-8V5h-2V3h2V1zM8 7V5h2v2H8zM6 9V7h2v2H6zm-2 2V9h2v2H4zm10 8v2h-2v2h-2v-8H2v-4h2v2h8v6h2zm2-2v2h-2v-2h2zm2-2v2h-2v-2h2zm0 0h2v-2h-2v2z',
)
export const Star = glyph(
  'star',
  'M10 1h4v4h2v3h7v4h-3v2h-2v3h1v5h-4v-2h-3v-1h-1v1H8v2H4v-5h1v-3H3v-2H1V8h7V5h2z M11 7v3H5v1h2v2h1v5h1v-1h2v-1h2v1h2v1h1v-5h1v-2h2v-1h-6V7z',
)
export const Sun = glyph(
  'sun',
  'M13 3h-2v2h2V3zm4 2h2v2h-2V5zm-6 6h2v2h-2v-2zm-8 0h2v2H3v-2zm18 0h-2v2h2v-2zM5 5h2v2H5V5zm14 14h-2v-2h2v2zm-8 2h2v-2h-2v2zm-4-2H5v-2h2v2zM9 7h6v2H9V7zm0 8H7V9h2v6zm0 0v2h6v-2h2V9h-2v6H9z',
)
export const Sunrise = glyph(
  'sun-alt',
  'M13 0h-2v4h2V0ZM0 11v2h4v-2H0Zm24 0v2h-4v-2h4ZM13 24h-2v-4h2v4ZM8 6h8v2H8V6ZM6 8h2v8H6V8Zm2 10v-2h8v2H8Zm10-2h-2V8h2v8Zm2-14h2v2h-2V2Zm0 2v2h-2V4h2Zm2 18h-2v-2h2v2Zm-2-2h-2v-2h2v2ZM4 2H2v2h2v2h2V4H4V2ZM2 22h2v-2h2v-2H4v2H2v2Z',
)
export const Target = glyph(
  'bullseye',
  'M18 2H6v2H4v2H2v12h2v2h2v2h12v-2h2v-2h2V6h-2V4h-2V2zm0 2v2h2v12h-2v2H6v-2H4V6h2V4h12zm-8 6h4v4h-4v-4zM8 6h8v2H8V6zm0 10H6V8h2v8zm8 0v2H8v-2h8zm0 0h2V8h-2v8z',
)
export const Trash2 = glyph(
  'trash',
  'M16 2v4h6v2h-2v14H4V8H2V6h6V2h8zm-2 2h-4v2h4V4zm0 4H6v12h12V8h-4zm-5 2h2v8H9v-8zm6 0h-2v8h2v-8z',
)
export const Upload = glyph(
  'upload',
  'M11 5V3h2v2h2v2h2v2h-2V7h-2v10h-2V7H9v2H7V7h2V5h2zM3 15v6h18v-6h-2v4H5v-4H3z',
)
export const X = glyph(
  'close',
  'M5 5h2v2H5V5zm4 4H7V7h2v2zm2 2H9V9h2v2zm2 0h-2v2H9v2H7v2H5v2h2v-2h2v-2h2v-2h2v2h2v2h2v2h2v-2h-2v-2h-2v-2h-2v-2zm2-2v2h-2V9h2zm2-2v2h-2V7h2zm0 0V5h2v2h-2z',
)
export const Steps = glyph(
  'human-run',
  'M10 3H8v2H6v2h2V5h2v2h2v2h-2v2H8v2H6v2H4v-2H2v2h2v2h2v-2h4v2h2v2h-2v2h2v-2h2v-2h-2v-4h2v-2h2v2h2v2h2v-2h2v-2h-2v2h-2v-2h-2V9h2V5h-4v2h-2V5h-2V3z',
)
export const Flame = glyph(
  'flame',
  'M12 1h3v3h2v4h2v-2h2v5h2v7h-2v3h-3v2H7v-2H4v-3H2v-6h2V9h3v3h2V7h2V4h1z M11 13v3H9v3h2v2h4v-2h2v-3h-2v-4h-2v1z',
)
export const Protein = glyph('protein', 'M13 2h6v2h3v7h-2v3h-4v2h-4v-2h-2l-4 4v3H2v-2H0v-4h4l5-5V7h2V4h2z')
export const Carbs = glyph(
  'carbs',
  'M15 1h3v5h-3v2h-3V4h3z M9 5h3v6H9V9H7V5z M16 9h6v3h-2v2h-6v-3h2z M5 10h3v3h2v5H7v-2H4v-6z M11 16h7v3h-3v2h-6v-3h2z M11 12h3v3h-3v3H8v3H5v2H2v-3h3v-3h3v-3h3z',
)
export const Fat = glyph(
  'fat',
  'M12 1h5v2h2v5h2v5h2v5h-2v3h-3v2H7v-2H4v-3H2v-5h2v-3h3V7h2V4h3z M10 13v2H8v3h2v2h5v-2h2v-3h-2v-2z',
)
export const ScanBarcode = glyph(
  'scanbarcode',
  'M2 3h6v2H4v4H2zM16 3h6v6h-2V5h-4zM6 7h2v10H6zm4 0h3v10h-3zm5 0h2v10h-2zm3 0h1v10h-1zM2 15h2v4h4v2H2zm18 0h2v6h-6v-2h4z',
)
export const Utensils = glyph(
  'utensils',
  'M2 2h2v6h2V2h2v6h2V2h2v8h-2v2H8v10H6V12H4v-2H2zM18 2h3v20h-3v-9h-3V6h1V4h2z',
)
