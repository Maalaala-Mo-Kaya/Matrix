import logo from './assets/aclc-mandaue-logo.jpg'

interface LogoProps {
  className?: string
  /** Small caption under the name, for example the school. */
  caption?: string
  size?: 'md' | 'lg'
}

/** Sched Matrix brand: the client's ACLC Mandaue seal plus the wordmark. */
export function Logo({ className = '', caption, size = 'md' }: LogoProps) {
  const px = size === 'lg' ? 48 : 36
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <img src={logo} alt="" width={px} height={px} className="shrink-0 rounded-full" />
      <span className="flex min-w-0 flex-col leading-tight">
        <span className={`font-display font-bold tracking-tight text-fg ${size === 'lg' ? 'text-2xl' : 'text-lg'}`}>
          Sched Matrix
        </span>
        {caption && <span className="truncate text-[11px] font-medium tracking-wide text-muted uppercase">{caption}</span>}
      </span>
    </span>
  )
}
