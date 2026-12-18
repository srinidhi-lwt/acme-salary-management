import '@testing-library/jest-dom/vitest'

import { notifications } from '@mantine/notifications'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Messages like "Exit cancelled" live in one shared list: start each test empty.
afterEach(() => {
  cleanup()
  notifications.clean()
})

// jsdom lacks these browser APIs, which Mantine's components use.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }),
})

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
window.ResizeObserver = ResizeObserverStub

// jsdom doesn't scroll; screens call this when they change.
window.scrollTo = () => {}

// Mantine's dropdowns scroll the chosen option into view.
Element.prototype.scrollIntoView = () => {}
