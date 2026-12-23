import { ActionIcon } from '@mantine/core'

// The round + / × button that opens and closes a section. The sign is drawn
// (not a text character), so it sits in the exact middle of the circle.
export function OpenCloseButton({ open, label, onClick }: { open: boolean; label: string; onClick: () => void }) {
  return (
    <ActionIcon
      variant={open ? 'subtle' : 'filled'}
      color={open ? 'gray' : 'grape'}
      size="lg"
      radius="xl"
      aria-label={label}
      aria-expanded={open}
      onClick={onClick}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style={{ display: 'block' }}>
        <path
          d={open ? 'M3.5 3.5 L12.5 12.5 M12.5 3.5 L3.5 12.5' : 'M8 2.5 V13.5 M2.5 8 H13.5'}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </ActionIcon>
  )
}
