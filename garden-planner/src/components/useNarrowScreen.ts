import { useSyncExternalStore } from 'react'

/**
 * The narrow-screen breakpoint used throughout index.css (480px at the default font size,
 * so also a 960px window at 200% zoom). Keep the two in step.
 */
export const NARROW_SCREEN_QUERY = '(max-width: 30rem)'

function mediaQuery(): MediaQueryList | undefined {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(NARROW_SCREEN_QUERY)
    : undefined
}

function subscribe(onChange: () => void): () => void {
  const query = mediaQuery()
  query?.addEventListener('change', onChange)
  return () => query?.removeEventListener('change', onChange)
}

function snapshot(): boolean {
  return mediaQuery()?.matches ?? false
}

/**
 * Whether the screen is narrow (see NARROW_SCREEN_QUERY), following resizes and zoom.
 * False where matchMedia is missing (such as jsdom in tests), which gives the wide layout.
 * For layout that CSS can't change without losing meaning, such as which columns a table
 * has; prefer CSS media queries for everything else.
 */
export function useNarrowScreen(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => false)
}
