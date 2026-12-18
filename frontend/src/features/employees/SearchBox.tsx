import { CloseButton, TextInput } from '@mantine/core'
import { useDebouncedValue } from '@mantine/hooks'
import { useEffect, useState } from 'react'

const WAIT_MS = 300

function SearchIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </svg>
  )
}

// Searches once typing pauses, instead of on every key.
export function SearchBox({ value, onSearch }: { value: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(value)
  const [settled] = useDebouncedValue(text, WAIT_MS)

  // Follow outside changes, such as the back button or "Clear filters".
  const [lastValue, setLastValue] = useState(value)
  if (value !== lastValue) {
    setLastValue(value)
    setText(value)
  }

  useEffect(() => {
    // Only once typing has paused (settled caught up with text), and only if it differs.
    if (settled === text && settled !== value) onSearch(settled)
  }, [settled, text, value, onSearch])

  return (
    <TextInput
      size="md"
      type="search"
      aria-label="Search employees"
      placeholder="Search by name, email or employee code (for example ACM-00042 or 42)"
      leftSection={<SearchIcon />}
      value={text}
      onChange={(event) => setText(event.currentTarget.value)}
      rightSection={text ? <CloseButton aria-label="Clear search" onClick={() => setText('')} /> : null}
    />
  )
}
