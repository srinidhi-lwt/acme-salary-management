import { Alert, Button, Group, Modal, Select, Stack, Text } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '../../api/client'
import { createReviewCycle } from '../../api/rounds'
import { formatDate } from '../../lib/format'
import { navigate } from '../../lib/router'

// FY 2026–27: ratings 1 Apr 2026 – 31 Mar 2027, raise from 1 Apr 2027.
const fyName = (year: number) => `FY ${year}–${String((year + 1) % 100).padStart(2, '0')}`

// "Plan next appraisal": pick a financial year from FY 2023–24 to next; the cycle starts
// as a draft, with its ratings from Performance management.
export function NewCycle({ years }: { years: number[] }) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState<string | null>(years[0] !== undefined ? String(years[0]) : null)
  const queryClient = useQueryClient()
  const create = useMutation({
    mutationFn: () => createReviewCycle(Number(year)),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['review-cycles'] })
      notifications.show({
        color: 'green',
        title: `${data.review_cycle.name} created as a draft`,
        message: `${data.ratings.loaded} ratings from Performance management`,
      })
      setOpen(false)
      navigate(`/cycles/${data.review_cycle.id}`)
    },
  })
  if (years.length === 0) return null

  const start = Number(year)
  return (
    <>
      <Button leftSection={<Plus />} onClick={() => setOpen(true)}>
        Plan next appraisal
      </Button>
      <Modal opened={open} onClose={() => setOpen(false)} title="Plan next appraisal">
        <Stack>
          <Select
            label="Financial year"
            data={years.map((y) => ({ value: String(y), label: fyName(y) }))}
            value={year}
            onChange={setYear}
            allowDeselect={false}
          />
          {year && (
            <Text size="sm" c="dimmed" data-testid="new-cycle-dates">
              Ratings {formatDate(`${start}-04-01`)} – {formatDate(`${start + 1}-03-31`)} · raise from{' '}
              {formatDate(`${start + 1}-04-01`)}
            </Text>
          )}
          <Text size="sm" c="dimmed">
            Starts as a draft · ratings come from Performance management
          </Text>
          {create.isError && (
            <Alert color="red">
              {create.error instanceof ApiError && create.error.messages.length > 0
                ? create.error.messages.join(' · ')
                : "Couldn't create the cycle. Please try again."}
            </Alert>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => create.mutate()} loading={create.isPending} disabled={!year}>
              Create draft
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  )
}

function Plus() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M7 1.5v11M1.5 7h11" />
    </svg>
  )
}
