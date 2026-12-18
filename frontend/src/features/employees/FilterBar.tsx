import { Button, CloseButton, Group, Paper, Pill, SegmentedControl, Select, Stack, Text } from '@mantine/core'
import { useCallback } from 'react'

import type { FilterOptions } from '../../api/filterOptions'
import { activeFilters, jobTitleGroups, keepTitlesWithin, TENURE_LABELS } from './filterChoices'
import type { EmploymentType, ListQuery, Status, Tenure } from './listQuery'
import { DEFAULT_QUERY, TENURES } from './listQuery'
import { MultiPick } from './MultiPick'
import { SearchBox } from './SearchBox'

type Props = {
  query: ListQuery
  update: (change: Partial<ListQuery>, options?: { replace?: boolean }) => void
  // Undefined until the choices have loaded.
  options: FilterOptions | undefined
}

const toIds = (values: string[]) => values.map(Number)
const toValues = (ids: number[]) => ids.map(String)

export function FilterBar({ query, update, options }: Props) {
  const onSearch = useCallback((q: string) => update({ q }, { replace: true }), [update])
  const filters = activeFilters(query, options)

  return (
    <Paper withBorder radius="md" p="md">
      <Stack gap="sm">
        <SearchBox value={query.q} onSearch={onSearch} />

        <Group gap="sm" align="center">
          <SegmentedControl
            aria-label="Status"
            value={query.status}
            onChange={(status) => update({ status: status as Status })}
            data={[
              { value: 'active', label: 'Active' },
              { value: 'on_notice', label: 'On notice' },
              { value: 'left', label: 'Left' },
              { value: 'all', label: 'All' },
            ]}
          />

          <MultiPick
            label="Country"
            disabled={!options}
            data={options?.countries.map((c) => ({ value: c.code, label: c.name })) ?? []}
            value={query.countries}
            onChange={(countries) => update({ countries })}
          />

          <MultiPick
            label="Department"
            disabled={!options}
            data={options?.departments.map((d) => ({ value: String(d.id), label: d.name })) ?? []}
            value={toValues(query.departments)}
            onChange={(values) => {
              const departments = toIds(values)
              const jobTitles = options ? keepTitlesWithin(options, departments, query.jobTitles) : query.jobTitles
              update({ departments, jobTitles })
            }}
          />

          <MultiPick
            label="Job title"
            searchable
            disabled={!options}
            hint={query.departments.length ? 'Only titles in the chosen departments' : 'Pick a department to narrow this list'}
            data={options ? jobTitleGroups(options, query.departments) : []}
            value={toValues(query.jobTitles)}
            onChange={(values) => update({ jobTitles: toIds(values) })}
          />

          <SegmentedControl
            aria-label="Employment type"
            value={query.type}
            onChange={(type) => update({ type: type as EmploymentType })}
            data={[
              { value: 'all', label: 'All types' },
              { value: 'full_time', label: 'Full-time' },
              { value: 'contractor', label: 'Contractor' },
            ]}
          />

          <Select
            w={200}
            aria-label="Years at ACME"
            allowDeselect={false}
            value={query.tenure}
            onChange={(tenure) => update({ tenure: (tenure ?? 'any') as Tenure })}
            data={TENURES.map((t) => ({ value: t, label: `At ACME: ${TENURE_LABELS[t].toLowerCase()}` }))}
          />

          {filters.length > 0 && (
            <Button variant="subtle" onClick={() => update(DEFAULT_QUERY)}>
              Clear filters
            </Button>
          )}
        </Group>

        {filters.length > 0 && (
          <Group gap="xs" aria-label="Filters in use">
            <Text size="sm" c="dimmed">
              Showing:
            </Text>
            {filters.map((f) => (
              <Pill key={f.key} size="md" bg="grape.0" c="grape.8">
                <Group gap={4} wrap="nowrap">
                  {f.label}
                  <CloseButton size="xs" c="grape.8" aria-label={`Remove ${f.label}`} onClick={() => update(f.remove)} />
                </Group>
              </Pill>
            ))}
          </Group>
        )}
      </Stack>
    </Paper>
  )
}
