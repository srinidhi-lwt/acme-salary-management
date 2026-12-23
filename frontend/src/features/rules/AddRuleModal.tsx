import { Alert, Button, Group, Modal, NumberInput, Select, SimpleGrid, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import type { RaiseRulesPage } from '../../api/raiseRules'
import { applyRaiseRule } from '../../api/raiseRules'
import { formatDate } from '../../lib/format'
import type { Cell } from './ruleGrid'
import { cellKey, percent, ratedByCell, rulesByCell } from './ruleGrid'

type Props = {
  page: RaiseRulesPage
  // Picked in advance when opened from a cell of the grid.
  start: Partial<Cell>
  opened: boolean
  onClose: () => void
}

// Adds a raise rule for one country, department and rating. Apply saves one
// new row, replacing any rule for the same group; nothing else happens.
export function AddRuleModal({ page, start, opened, onClose }: Props) {
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      size={560}
      radius="md"
      padding={24}
      title={
        <div>
          <Text fw={700} size="lg">
            Add a raise rule
          </Text>
          <Text size="sm" c="dimmed">
            {page.review_cycle.name} · saves the rule only, no pay changes
          </Text>
        </div>
      }
      styles={{ header: { alignItems: 'flex-start' } }}
    >
      {opened && <RuleForm page={page} start={start} onDone={onClose} />}
    </Modal>
  )
}

type Errors = Partial<Record<'country' | 'department' | 'rating_level' | 'raise_percent' | 'promotion_extra_percent', string>>

const asNumber = (value: string | number) => (value === '' ? null : Number(value))

function RuleForm({ page, start, onDone }: { page: RaiseRulesPage; start: Partial<Cell>; onDone: () => void }) {
  const queryClient = useQueryClient()
  const [countryId, setCountryId] = useState<string | null>(start.country_id ? String(start.country_id) : null)
  const [departmentId, setDepartmentId] = useState<string | null>(start.department_id ? String(start.department_id) : null)
  const [levelId, setLevelId] = useState<string | null>(start.rating_level_id ? String(start.rating_level_id) : null)
  const [raise, setRaise] = useState<string | number>('')
  const [promotion, setPromotion] = useState<string | number>('')
  const [errors, setErrors] = useState<Errors>({})
  const [problem, setProblem] = useState<string | null>(null)

  const level = page.rating_levels.find((l) => String(l.id) === levelId)
  const country = page.countries.find((c) => String(c.id) === countryId)
  const department = page.departments.find((d) => String(d.id) === departmentId)
  const cell = country && department && level ? { country_id: country.id, department_id: department.id, rating_level_id: level.id } : null
  const inForce = cell ? rulesByCell(page.rules).get(cellKey(cell)) : undefined
  const rated = cell ? (ratedByCell(page.rated).get(cellKey(cell)) ?? 0) : null

  const mutation = useMutation({
    mutationFn: () =>
      applyRaiseRule(page.review_cycle.id, {
        country_id: country!.id,
        department_id: department!.id,
        rating_level_id: level!.id,
        raise_percent: Number(raise),
        promotion_extra_percent: level!.promotion_allowed ? Number(promotion) : null,
      }),
    onSuccess: ({ rule }) => {
      void queryClient.invalidateQueries({ queryKey: ['raise-rules', page.review_cycle.id] })
      void queryClient.invalidateQueries({ queryKey: ['review-cycles'] })
      notifications.show({
        color: 'green',
        title: 'Rule applied',
        message: `${country!.name} · ${department!.name} · rating ${level!.score}: ${percent(rule.raise_percent)}${
          rule.promotion_extra_percent === null ? '' : `, +${percent(rule.promotion_extra_percent)} if promoted`
        }`,
      })
      onDone()
    },
    onError: (error) => {
      if (error instanceof ApiError) {
        const fields = error.fieldErrors
        setErrors({
          country: fields.country?.[0],
          department: fields.department?.[0],
          rating_level: fields.rating_level?.[0],
          raise_percent: fields.raise_percent?.[0],
          promotion_extra_percent: fields.promotion_extra_percent?.[0],
        })
        setProblem(fields.base?.[0] ?? (Object.keys(fields).length === 0 ? error.message : null))
      } else {
        setProblem("Couldn't apply the rule. Please try again.")
      }
    },
  })

  const check = (): Errors => {
    const found: Errors = {}
    if (!country) found.country = 'Pick a country'
    if (!department) found.department = 'Pick a department'
    if (!level) found.rating_level = 'Pick a rating'
    const r = asNumber(raise)
    if (r === null) found.raise_percent = 'Enter the raise'
    else if (r < 0 || r > 100) found.raise_percent = 'Between 0% and 100%'
    if (level?.promotion_allowed) {
      const p = asNumber(promotion)
      if (p === null) found.promotion_extra_percent = 'Enter what a promotion adds'
      else if (p < 0 || p > 100) found.promotion_extra_percent = 'Between 0% and 100%'
    }
    return found
  }

  const submit = () => {
    const found = check()
    setErrors(found)
    setProblem(null)
    if (Object.keys(found).length === 0) mutation.mutate()
  }

  return (
    <Stack gap="md">
      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
        <Select
          label="Country"
          placeholder="Pick a country"
          data={page.countries.map((c) => ({ value: String(c.id), label: c.name }))}
          value={countryId}
          onChange={setCountryId}
          error={errors.country}
          allowDeselect={false}
        />
        <Select
          label="Department"
          placeholder="Pick a department"
          data={page.departments.map((d) => ({ value: String(d.id), label: d.name }))}
          value={departmentId}
          onChange={setDepartmentId}
          error={errors.department}
          allowDeselect={false}
        />
      </SimpleGrid>
      <Select
        label="Rating"
        placeholder="Pick a rating"
        data={page.rating_levels.map((l) => ({ value: String(l.id), label: `${l.score} · ${l.label}` }))}
        value={levelId}
        onChange={(value) => {
          setLevelId(value)
          setPromotion('')
        }}
        error={errors.rating_level}
        allowDeselect={false}
      />
      <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
        <NumberInput
          label="Raise"
          placeholder="e.g. 14"
          value={raise}
          onChange={setRaise}
          min={0}
          max={100}
          decimalScale={2}
          rightSection="%"
          error={errors.raise_percent}
        />
        {level?.promotion_allowed ? (
          <NumberInput
            label="Promotion adds"
            description="On top of the raise, if promoted"
            placeholder="e.g. 5"
            value={promotion}
            onChange={setPromotion}
            min={0}
            max={100}
            decimalScale={2}
            rightSection="%"
            error={errors.promotion_extra_percent}
          />
        ) : (
          level && (
            <Text size="sm" c="dimmed" mt={26} data-testid="no-promotion">
              No promotion with a rating of {level.score}: only 8 and above.
            </Text>
          )
        )}
      </SimpleGrid>

      {cell && (
        <Text size="sm" c="dimmed" data-testid="rated-count">
          {rated === 1 ? '1 person' : `${(rated ?? 0).toLocaleString()} people`} rated {level!.score} in {country!.name} ·{' '}
          {department!.name}, {page.review_cycle.name}
        </Text>
      )}
      {inForce && (
        <Alert color="orange" variant="light" title="Replaces the rule in force" data-testid="replaces">
          {percent(inForce.raise_percent)}
          {inForce.promotion_extra_percent !== null && `, +${percent(inForce.promotion_extra_percent)} if promoted`} · applied by{' '}
          {inForce.created_by} on {formatDate(inForce.created_at.slice(0, 10))}. It stays in the list of rules applied.
        </Alert>
      )}
      {problem && (
        <Alert color="red" variant="light">
          {problem}
        </Alert>
      )}

      <Group justify="flex-end" gap="sm">
        <Button variant="default" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={submit} loading={mutation.isPending}>
          Apply
        </Button>
      </Group>
    </Stack>
  )
}
