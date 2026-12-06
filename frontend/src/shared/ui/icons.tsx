import type { ComponentProps } from 'react'
import {
  AcademicCapIcon as HeroAcademicCap,
  AdjustmentsHorizontalIcon as HeroAdjustmentsHorizontal,
  ArchiveBoxIcon as HeroArchiveBox,
  ArrowDownTrayIcon as HeroArrowDownTray,
  ArrowLeftIcon as HeroArrowLeft,
  ArrowPathIcon as HeroArrowPath,
  ArrowRightStartOnRectangleIcon as HeroArrowRightStartOnRectangle,
  ArrowUpTrayIcon as HeroArrowUpTray,
  Bars3Icon as HeroBars3,
  BookOpenIcon as HeroBookOpen,
  BriefcaseIcon as HeroBriefcase,
  BuildingOffice2Icon as HeroBuildingOffice2,
  CalendarDaysIcon as HeroCalendarDays,
  CheckIcon as HeroCheck,
  ChevronDownIcon as HeroChevronDown,
  ChevronLeftIcon as HeroChevronLeft,
  ChevronRightIcon as HeroChevronRight,
  ChevronUpIcon as HeroChevronUp,
  CameraIcon as HeroCamera,
  ClockIcon as HeroClock,
  CubeIcon as HeroCube,
  ExclamationTriangleIcon as HeroExclamationTriangle,
  EyeIcon as HeroEye,
  EyeSlashIcon as HeroEyeSlash,
  KeyIcon as HeroKey,
  LockClosedIcon as HeroLockClosed,
  MapPinIcon as HeroMapPin,
  PlusIcon as HeroPlus,
  RectangleGroupIcon as HeroRectangleGroup,
  Square3Stack3DIcon as HeroSquare3Stack3D,
  Squares2X2Icon as HeroSquares2X2,
  UsersIcon as HeroUsers,
  XCircleIcon as HeroXCircle,
  XMarkIcon as HeroXMark,
} from '@heroicons/react/24/outline'

type IconProps = ComponentProps<'svg'>

/* Heroicons outline (24px grid, 1.5 stroke). Default 18px; callers override via props. */

export function EyeIcon(props: IconProps) {
  return <HeroEye width={18} height={18} aria-hidden="true" {...props} />
}

export function EyeOffIcon(props: IconProps) {
  return <HeroEyeSlash width={18} height={18} aria-hidden="true" {...props} />
}

export function GridIcon(props: IconProps) {
  return <HeroSquares2X2 width={18} height={18} aria-hidden="true" {...props} />
}

export function SlidersIcon(props: IconProps) {
  return <HeroAdjustmentsHorizontal width={18} height={18} aria-hidden="true" {...props} />
}

export function CalendarIcon(props: IconProps) {
  return <HeroCalendarDays width={18} height={18} aria-hidden="true" {...props} />
}

export function RefreshIcon(props: IconProps) {
  return <HeroArrowPath width={18} height={18} aria-hidden="true" {...props} />
}

export function AlertTriangleIcon(props: IconProps) {
  return <HeroExclamationTriangle width={18} height={18} aria-hidden="true" {...props} />
}

export function ArchiveIcon(props: IconProps) {
  return <HeroArchiveBox width={18} height={18} aria-hidden="true" {...props} />
}

export function LogOutIcon(props: IconProps) {
  return <HeroArrowRightStartOnRectangle width={18} height={18} aria-hidden="true" {...props} />
}

export function MenuIcon(props: IconProps) {
  return <HeroBars3 width={18} height={18} aria-hidden="true" {...props} />
}

export function XIcon(props: IconProps) {
  return <HeroXMark width={18} height={18} aria-hidden="true" {...props} />
}

export function ChevronDownIcon(props: IconProps) {
  return <HeroChevronDown width={18} height={18} aria-hidden="true" {...props} />
}

export function ChevronLeftIcon(props: IconProps) {
  return <HeroChevronLeft width={18} height={18} aria-hidden="true" {...props} />
}

export function ChevronRightIcon(props: IconProps) {
  return <HeroChevronRight width={18} height={18} aria-hidden="true" {...props} />
}

export function CheckIcon(props: IconProps) {
  return <HeroCheck width={18} height={18} aria-hidden="true" {...props} />
}

export function CircleXIcon(props: IconProps) {
  return <HeroXCircle width={18} height={18} aria-hidden="true" {...props} />
}

export function LockIcon(props: IconProps) {
  return <HeroLockClosed width={18} height={18} aria-hidden="true" {...props} />
}

export function UsersIcon(props: IconProps) {
  return <HeroUsers width={18} height={18} aria-hidden="true" {...props} />
}

export function BuildingIcon(props: IconProps) {
  return <HeroBuildingOffice2 width={18} height={18} aria-hidden="true" {...props} />
}

export function BookIcon(props: IconProps) {
  return <HeroBookOpen width={18} height={18} aria-hidden="true" {...props} />
}

export function DoorIcon(props: IconProps) {
  return <HeroMapPin width={18} height={18} aria-hidden="true" {...props} />
}

export function GraduationIcon(props: IconProps) {
  return <HeroAcademicCap width={18} height={18} aria-hidden="true" {...props} />
}

export function NetworkIcon(props: IconProps) {
  return <HeroRectangleGroup width={18} height={18} aria-hidden="true" {...props} />
}

export function LayersIcon(props: IconProps) {
  return <HeroSquare3Stack3D width={18} height={18} aria-hidden="true" {...props} />
}

export function BoxesIcon(props: IconProps) {
  return <HeroCube width={18} height={18} aria-hidden="true" {...props} />
}

export function PlusIcon(props: IconProps) {
  return <HeroPlus width={18} height={18} aria-hidden="true" {...props} />
}

export function UploadIcon(props: IconProps) {
  return <HeroArrowUpTray width={18} height={18} aria-hidden="true" {...props} />
}

export function CameraIcon(props: IconProps) {
  return <HeroCamera width={18} height={18} aria-hidden="true" {...props} />
}

export function DownloadIcon(props: IconProps) {
  return <HeroArrowDownTray width={18} height={18} aria-hidden="true" {...props} />
}

export function ArrowUpIcon(props: IconProps) {
  return <HeroChevronUp width={18} height={18} aria-hidden="true" {...props} />
}

export function ArrowLeftIcon(props: IconProps) {
  return <HeroArrowLeft width={18} height={18} aria-hidden="true" {...props} />
}

export function KeyIcon(props: IconProps) {
  return <HeroKey width={18} height={18} aria-hidden="true" {...props} />
}

export function ClockIcon(props: IconProps) {
  return <HeroClock width={18} height={18} aria-hidden="true" {...props} />
}

export function BriefcaseIcon(props: IconProps) {
  return <HeroBriefcase width={18} height={18} aria-hidden="true" {...props} />
}
