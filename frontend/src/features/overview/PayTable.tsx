import { Table, UnstyledButton } from '@mantine/core'

export type PayTableRow = { key: string | number; name: string; cells: string[] }
type Props = {
  label: string
  headings: string[]
  rows: PayTableRow[]
  selected: string | number
  onPick: (key: string | number) => void
  minWidth: number
}

// Countries or departments: the name picks the row, and average pay, the
// second figure, stands out.
export function PayTable({ label, headings, rows, selected, onPick, minWidth }: Props) {
  return (
    <Table.ScrollContainer minWidth={minWidth}>
      <Table verticalSpacing="xs" aria-label={label}>
        <Table.Thead>
          <Table.Tr>
            {headings.map((heading, i) => (
              <Table.Th key={heading} ta={i === 0 ? undefined : 'right'}>
                {heading}
              </Table.Th>
            ))}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((row) => {
            const on = row.key === selected
            return (
              <Table.Tr key={row.key} bg={on ? 'grape.0' : undefined} style={{ cursor: 'pointer' }} onClick={() => onPick(row.key)}>
                <Table.Th scope="row">
                  {/* The row's own click handles it; the button is for the keyboard. */}
                  <UnstyledButton fz="sm" fw={on ? 700 : 600} c={on ? 'dark' : 'grape.8'} aria-pressed={on}>
                    {row.name}
                  </UnstyledButton>
                </Table.Th>
                {row.cells.map((cell, i) => (
                  <Table.Td key={headings[i + 1]} ta="right" fw={i === 1 ? 700 : undefined} style={{ whiteSpace: 'nowrap' }}>
                    {cell}
                  </Table.Td>
                ))}
              </Table.Tr>
            )
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  )
}
