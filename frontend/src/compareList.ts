import { useSyncExternalStore } from 'react'

export const MAX_COMPARED = 3
const KEY = 'aqarivo-compare'

function read(): number[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(value) ? value.filter(Number.isInteger).slice(0, MAX_COMPARED) : []
  } catch {
    return []
  }
}

let selected = read()
const listeners = new Set<() => void>()

function update(ids: number[]) {
  selected = ids
  listeners.forEach((listener) => listener())
  try {
    localStorage.setItem(KEY, JSON.stringify(ids))
  } catch {
    // Storage can be blocked; the list still works until the page is closed
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

// The comparison list works without an account and stays in this browser
export function useCompare() {
  const ids = useSyncExternalStore(subscribe, () => selected)
  return {
    ids,
    full: ids.length >= MAX_COMPARED,
    toggle: (id: number) =>
      update(ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id].slice(0, MAX_COMPARED)),
    clear: () => update([]),
  }
}
