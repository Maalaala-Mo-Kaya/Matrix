import logo from './assets/aclc-mandaue-logo.jpg'

interface LogoProps {
  className?: string
  /** Small caption under the name, for example the school. */
  caption?: string
  size?: 'md' | 'lg'
  /** 'ink' = white wordmark for dark backgrounds. */
  tone?: 'default' | 'ink'
  /** Only the seal, no wordmark. */
  markOnly?: boolean
}

/** Sched Matrix brand: the client's ACLC Mandaue seal plus the wordmark. */
export function Logo({ className = '', caption, size = 'md', tone = 'default', markOnly = false }: LogoProps) {
  const px = size === 'lg' ? 48 : 32
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <img src={logo} alt="" width={px} height={px} className="shrink-0 rounded-full" />
      {!markOnly && <span className="flex min-w-0 flex-col leading-tight">
        <span className={`font-display font-bold tracking-tight ${tone === 'ink' ? 'text-white' : 'text-fg'} ${size === 'lg' ? 'text-2xl' : 'text-xl'}`}>
          Sched Matrix
        </span>
        {caption && <span className="truncate text-sm text-muted">{caption}</span>}
      </span>}
    </span>
  )
}
