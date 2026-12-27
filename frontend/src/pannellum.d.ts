// Pannellum has no TypeScript types, so describe only what we use
declare module 'pannellum/build/pannellum.js'

interface PannellumViewer {
  on(event: 'error', listener: () => void): void
  destroy(): void
}

interface Window {
  pannellum: {
    viewer(container: HTMLElement, options: Record<string, unknown>): PannellumViewer
  }
}
