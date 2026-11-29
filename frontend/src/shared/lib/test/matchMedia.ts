type Listener = (event: MediaQueryListEvent) => void

export interface MatchMediaController {
  /** Simulates the OS switching between light and dark. */
  setDark(dark: boolean): void
}

/** jsdom has no matchMedia. This fake answers prefers-color-scheme and can flip it live. */
export function installMatchMedia(initialDark: boolean): MatchMediaController {
  let dark = initialDark
  const listeners = new Set<Listener>()
  const isDarkQuery = (query: string) => query.includes('prefers-color-scheme: dark')

  window.matchMedia = (query: string): MediaQueryList => {
    const list = {
      media: query,
      get matches() {
        return isDarkQuery(query) && dark
      },
      onchange: null,
      addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
      removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
      addListener: (listener: Listener) => listeners.add(listener),
      removeListener: (listener: Listener) => listeners.delete(listener),
      dispatchEvent: () => true,
    }
    return list as unknown as MediaQueryList
  }

  return {
    setDark(next) {
      dark = next
      const event = { matches: next, media: '(prefers-color-scheme: dark)' } as MediaQueryListEvent
      listeners.forEach((listener) => listener(event))
    },
  }
}
