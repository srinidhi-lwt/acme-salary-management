import { Badge, Button, Checkbox, Combobox, Group, Text, useCombobox } from '@mantine/core'
import { useState } from 'react'

export type PickOption = { value: string; label: string }
export type PickGroup = { group: string; items: PickOption[] }

type Props = {
  label: string
  data: PickOption[] | PickGroup[]
  value: string[]
  onChange: (value: string[]) => void
  disabled?: boolean
  // A line above the options, e.g. why the list is narrowed.
  hint?: string
  // Shows a search field inside the list, for long lists.
  searchable?: boolean
}

function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

const isGrouped = (data: Props['data']): data is PickGroup[] => data.length > 0 && 'group' in data[0]

// A compact button that opens a list of ticks. It keeps one height
// however many are picked; the count shows on the button.
export function MultiPick({ label, data, value, onChange, disabled, hint, searchable }: Props) {
  const [search, setSearch] = useState('')
  const combobox = useCombobox({
    onDropdownClose: () => {
      combobox.resetSelectedOption()
      setSearch('')
    },
    onDropdownOpen: () => {
      if (searchable) combobox.focusSearchInput()
    },
  })

  const groups: PickGroup[] = isGrouped(data) ? data : [{ group: '', items: data }]
  const term = search.trim().toLowerCase()
  const visible = groups
    .map((g) => ({ ...g, items: g.items.filter((o) => o.label.toLowerCase().includes(term)) }))
    .filter((g) => g.items.length > 0)

  const toggle = (picked: string) =>
    onChange(value.includes(picked) ? value.filter((v) => v !== picked) : [...value, picked])

  const renderOption = (o: PickOption) => (
    <Combobox.Option value={o.value} key={o.value} active={value.includes(o.value)}>
      <Group gap="sm" wrap="nowrap">
        <Checkbox checked={value.includes(o.value)} onChange={() => {}} tabIndex={-1} aria-hidden size="xs" style={{ pointerEvents: 'none' }} />
        <span>{o.label}</span>
      </Group>
    </Combobox.Option>
  )

  return (
    <Combobox store={combobox} onOptionSubmit={toggle} position="bottom-start" width={260} shadow="md">
      <Combobox.Target targetType="button">
        <Button
          variant={value.length ? 'light' : 'default'}
          disabled={disabled}
          rightSection={<Chevron />}
          onClick={() => combobox.toggleDropdown()}
          aria-label={value.length ? `${label}, ${value.length} chosen` : label}
        >
          {label}
          {value.length > 0 && (
            <Badge size="sm" circle ml={8} aria-hidden>
              {value.length}
            </Badge>
          )}
        </Button>
      </Combobox.Target>

      <Combobox.Dropdown>
        {searchable && (
          <Combobox.Search value={search} onChange={(e) => setSearch(e.currentTarget.value)} placeholder={`Find a ${label.toLowerCase()}`} />
        )}
        {hint && (
          <Text size="xs" c="dimmed" px="sm" pt="xs">
            {hint}
          </Text>
        )}
        <Combobox.Options mah={320} style={{ overflowY: 'auto' }} aria-label={label}>
          {visible.length === 0 && <Combobox.Empty>Nothing matches</Combobox.Empty>}
          {visible.map((g) =>
            g.group ? (
              <Combobox.Group label={g.group} key={g.group}>
                {g.items.map(renderOption)}
              </Combobox.Group>
            ) : (
              g.items.map(renderOption)
            ),
          )}
        </Combobox.Options>
      </Combobox.Dropdown>
    </Combobox>
  )
}
