import { Group, MultiSelect, Paper, SegmentedControl, Select, Stack } from '@mantine/core'
import { useCallback } from 'react'

import type { FilterOptions } from '../../api/filterOptions'
import { jobTitleGroups, keepTitlesWithin, TENURE_LABELS } from './filterChoices'
import type { EmploymentType, ListQuery, Status, Tenure } from './listQuery'
import { TENURES } from './listQuery'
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
              { value: 'left', label: 'Left' },
              { value: 'all', label: 'All' },
            ]}
          />

          <MultiSelect
            w={200}
            aria-label="Country"
            placeholder={query.countries.length ? undefined : 'Country'}
            disabled={!options}
            searchable
            clearable
            data={options?.countries.map((c) => ({ value: c.code, label: c.name })) ?? []}
            value={query.countries}
            onChange={(countries) => update({ countries })}
          />

          <MultiSelect
            w={220}
            aria-label="Department"
            placeholder={query.departments.length ? undefined : 'Department'}
            disabled={!options}
            searchable
            clearable
            data={options?.departments.map((d) => ({ value: String(d.id), label: d.name })) ?? []}
            value={toValues(query.departments)}
            onChange={(values) => {
              const departments = toIds(values)
              const jobTitles = options ? keepTitlesWithin(options, departments, query.jobTitles) : query.jobTitles
              update({ departments, jobTitles })
            }}
          />

          <MultiSelect
            w={240}
            aria-label="Job title"
            placeholder={query.jobTitles.length ? undefined : 'Job title'}
            disabled={!options}
            searchable
            clearable
            nothingFoundMessage="No job title matches"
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
            w={210}
            aria-label="Years at ACME"
            allowDeselect={false}
            value={query.tenure}
            onChange={(tenure) => update({ tenure: (tenure ?? 'any') as Tenure })}
            data={TENURES.map((t) => ({ value: t, label: `At ACME: ${TENURE_LABELS[t].toLowerCase()}` }))}
          />
        </Group>
      </Stack>
    </Paper>
  )
}
