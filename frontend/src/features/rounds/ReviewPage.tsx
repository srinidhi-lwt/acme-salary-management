import { Alert, Badge, Button, Group, Loader, Modal, Pagination, Skeleton, Stack, Table, Tabs, Text, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import type { ReviewCycle } from '../../api/raiseRules'
import type { Publication, ReviewPick } from '../../api/rounds'
import { fetchPublication, fetchRound, NOT_RATED_SCORE, publishRound } from '../../api/rounds'
import { formatDate, formatDateTime, formatMoney } from '../../lib/format'
import { Link } from '../../lib/Link'
import { percent } from '../rules/ruleSet'

const NUM = { whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const
const count = (n: number) => n.toLocaleString('en-IN')
const Dash = () => <Text span c="dimmed">—</Text>

// A cycle's review page, one country and one department at a time, so it
// stays quick with 10,000 people. Before publishing it shows what publishing
// would add, with the Publish button; after, the same page shows the pay
// changes it made, read only.
export function ReviewPage({ id }: { id: number }) {
  const round = useQuery({ queryKey: ['round', id], queryFn: () => fetchRound(id) })
  const cycle = round.data?.review_cycle

  return (
    <Stack gap="md">
      <Link to={`/cycles/${id}`} size="sm">
        ← {cycle ? cycle.name : 'Appraisal cycle'}
      </Link>
      {round.isError ? (
        <Alert color="red">Couldn't load this cycle. Please try again.</Alert>
      ) : !cycle ? (
        <Skeleton height={420} radius="md" />
      ) : (
        <Review cycle={cycle} />
      )}
    </Stack>
  )
}

function Review({ cycle }: { cycle: ReviewCycle }) {
  const [pick, setPick] = useState<ReviewPick>({ countryId: null, departmentId: null, page: 1 })
  const [confirming, setConfirming] = useState(false)
  const draft = cycle.status === 'draft'
  const review = useQuery({
    queryKey: ['publication', cycle.id, pick],
    queryFn: () => fetchPublication(cycle.id, pick),
    placeholderData: keepPreviousData,
  })
  const data = review.data

  return (
    <>
      <Group justify="space-between" align="flex-end">
        <Stack gap={4}>
          <Title order={2}>{draft ? `Review ${cycle.name} before publishing` : `${cycle.name} pay changes`}</Title>
          {data && <Heading data={data} cycle={cycle} />}
        </Stack>
        {draft && (
          <Button
            color="grape"
            size="md"
            onClick={() => setConfirming(true)}
            disabled={!data || data.problems.length > 0 || data.all_people === 0}
          >
            Publish cycle
          </Button>
        )}
      </Group>

      {data && data.problems.length === 0 && (
        <>
          {draft && data.months_early > 0 && <Early data={data} cycle={cycle} />}
          {data.set_aside.length > 0 && <SetAside people={data.set_aside} draft={draft} />}
        </>
      )}

      {review.isError ? (
        <Alert color="red">Couldn't work out the cycle. Please try again.</Alert>
      ) : !data ? (
        <Skeleton height={360} radius="md" />
      ) : data.problems.length > 0 ? (
        <Alert color="red" title="Can't publish yet" data-testid="problems">
          {data.problems.map((problem) => (
            <Text key={problem} size="sm">
              {problem}
            </Text>
          ))}
        </Alert>
      ) : data.all_people === 0 ? (
        <Text c="dimmed">No one in this cycle gets a new pay line.</Text>
      ) : (
        <Body data={data} pick={pick} onPick={setPick} loading={review.isPlaceholderData} draft={draft} />
      )}

      {confirming && data && <ConfirmPublish cycle={cycle} data={data} onClose={() => setConfirming(false)} />}
    </>
  )
}

// Publishing ahead of the raise date is allowed, never by surprise.
function Early({ data, cycle }: { data: Publication; cycle: ReviewCycle }) {
  const months = `${data.months_early} ${data.months_early === 1 ? 'month' : 'months'}`
  return (
    <Alert color="yellow" title={`This is ${months} early`} data-testid="early">
      These raises start on {formatDate(cycle.raise_effective_on)}. Anyone who resigns after you publish will still have the raise on
      record.
    </Alert>
  )
}

const SHOWN_ASIDE = 10

function SetAside({ people, draft }: { people: Publication['set_aside']; draft: boolean }) {
  const more = people.length - SHOWN_ASIDE
  return (
    <Alert
      color="blue"
      title={`${count(people.length)} ${people.length === 1 ? 'employee' : 'employees'} set aside for you`}
      data-testid="set-aside"
    >
      <Text size="sm">
        {draft ? 'They get no raise from this cycle; everyone else goes ahead.' : 'They got no raise from this cycle.'} Check their pay
        yourself.
      </Text>
      {people.slice(0, SHOWN_ASIDE).map((p) => (
        <Text key={p.employee_id} size="sm" mt={4}>
          <Link to={`/employees/${p.employee_id}`} fw={600} size="sm">
            {p.full_name}
          </Link>{' '}
          · {p.reason}
        </Text>
      ))}
      {more > 0 && (
        <Text size="sm" mt={4}>
          and {count(more)} more
        </Text>
      )}
    </Alert>
  )
}

function Heading({ data, cycle }: { data: Publication; cycle: ReviewCycle }) {
  const draft = !data.published
  const people = `${count(data.all_people)} ${draft ? 'employees get' : 'employees got'} a new pay line from ${formatDate(cycle.raise_effective_on)} · ${count(data.all_promotions)} promoted`
  if (draft) return <Text c="dimmed">{people}</Text>
  return (
    <Group gap="sm">
      <Badge color="green" variant="light">
        Published · read only
      </Badge>
      <Text c="dimmed" data-testid="published-by">
        {data.published?.by && data.published.at ? (
          <>
            Published by <b>{data.published.by}</b> on {formatDateTime(data.published.at)} ·{' '}
          </>
        ) : null}
        {people}
      </Text>
    </Group>
  )
}

type BodyProps = { data: Publication; pick: ReviewPick; onPick: (pick: ReviewPick) => void; loading: boolean; draft: boolean }

function Body({ data, pick, onPick, loading, draft }: BodyProps) {
  // What was clicked shows at once, before its figures arrive.
  const countryId = pick.countryId ?? data.country_id
  const departmentId = pick.departmentId ?? data.department_id
  const country = data.countries.find((c) => c.id === data.country_id)
  const department = data.departments.find((d) => d.id === data.department_id)
  const totals = data.by_currency[0]
  const pages = Math.ceil(data.people / data.per_page)
  const from = (data.page - 1) * data.per_page

  return (
    <>
      <Tabs
        value={String(countryId)}
        onChange={(value) => value && onPick({ countryId: Number(value), departmentId: null, page: 1 })}
        color="grape"
      >
        <Tabs.List aria-label="Country">
          {data.countries.map((c) => (
            <Tabs.Tab key={c.id} value={String(c.id)} fz="md">
              {c.name}{' '}
              <Text span c="dimmed" fz="sm">
                {count(c.people)}
              </Text>
            </Tabs.Tab>
          ))}
        </Tabs.List>
      </Tabs>

      <Group gap="xs" role="group" aria-label="Department">
        {data.departments.map((d) => (
          <Button
            key={d.id}
            radius="xl"
            size="sm"
            color="grape"
            variant={d.id === departmentId ? 'light' : 'default'}
            aria-pressed={d.id === departmentId}
            onClick={() => onPick({ countryId, departmentId: d.id, page: 1 })}
          >
            {d.name} · {count(d.people)}
          </Button>
        ))}
        {loading && (
          <Group gap={6} data-testid="review-loading">
            <Loader size="sm" color="grape" />
            <Text size="sm" c="dimmed">
              Loading…
            </Text>
          </Group>
        )}
      </Group>

      <Stack gap="md" aria-busy={loading} style={{ opacity: loading ? 0.45 : 1, transition: 'opacity 150ms' }}>
        <Group gap="xl" style={{ rowGap: 4 }} data-testid="review-summary">
          <Text>
            <b>{count(data.people)}</b>{' '}
            <Text span c="dimmed">
              {draft ? 'employees' : 'employees changed'}
            </Text>
          </Text>
          <Text>
            <b>{count(data.promotions)}</b>{' '}
            <Text span c="dimmed">
              promoted
            </Text>
          </Text>
          {totals && (
            <>
              <Text style={NUM}>
                <Text span c="dimmed">
                  pay{' '}
                </Text>
                {formatMoney(totals.salary_before, totals.currency)}{' '}
                <Text span c="dimmed">
                  →
                </Text>{' '}
                <b>{formatMoney(totals.salary_after, totals.currency)}</b>
              </Text>
              <Text style={NUM}>
                {/* RSUs are carried forward: held after = held before + the new grants. */}
                <Text span c="dimmed">
                  RSUs held{' '}
                </Text>
                {formatMoney(totals.rsu_held, totals.currency)}{' '}
                <Text span c="dimmed">
                  →
                </Text>{' '}
                <b>{formatMoney(totals.rsu_held + totals.rsu, totals.currency)}</b>
              </Text>
            </>
          )}
          {data.not_rated > 0 && (
            <Text c="dimmed">
              {count(data.not_rated)} not rated: counted as {NOT_RATED_SCORE}
            </Text>
          )}
          {data.unchanged > 0 && (
            <Text c="dimmed">
              {count(data.unchanged)} with a 0% raise: no change
            </Text>
          )}
        </Group>

        <Table.ScrollContainer minWidth={1100}>
          <Table verticalSpacing="sm" horizontalSpacing="sm" aria-label={`${country?.name} · ${department?.name}`} layout="fixed">
            <Table.Thead>
              <Table.Tr>
                <Table.Th w="16%">Employee</Table.Th>
                <Table.Th w="15%">Rating</Table.Th>
                <Table.Th w="15%">Promotion</Table.Th>
                <Table.Th w="10%" ta="right" c="dimmed">
                  {draft ? 'Salary now' : 'Salary before'}
                </Table.Th>
                <Table.Th w="7%" ta="right">
                  Raise
                </Table.Th>
                <Table.Th w="10%" ta="right">
                  New salary
                </Table.Th>
                <Table.Th w="9%" ta="right" c="dimmed">
                  RSUs held
                </Table.Th>
                <Table.Th w="9%" ta="right">
                  New RSUs
                </Table.Th>
                <Table.Th w="9%" ta="right">
                  Variable pay
                </Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {data.lines.map((line) => (
                <Table.Tr key={line.employee_id} style={{ verticalAlign: 'top' }}>
                  <Table.Td>
                    <Link to={`/employees/${line.employee_id}`} fw={600} c="dark">
                      {line.full_name}
                    </Link>
                    <Text size="sm" c="dimmed">
                      {line.title_before}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Stack gap={4} align="flex-start">
                      <b>{line.score}</b>
                      {/* Plain words, not badges: they wrap instead of being cut off. */}
                      {!line.rated && (
                        <Text size="xs" fw={600} c="blue.8" lh={1.3}>
                          Not rated: counted as {NOT_RATED_SCORE}
                        </Text>
                      )}
                      {line.half && (
                        <Text size="xs" fw={600} c="orange.9" lh={1.3}>
                          Half: joined 6–12 months before
                        </Text>
                      )}
                    </Stack>
                  </Table.Td>
                  <Table.Td>
                    {line.promoted ? (
                      <Text c="grape.8" fw={600}>
                        → {line.job_title}
                      </Text>
                    ) : (
                      <Dash />
                    )}
                  </Table.Td>
                  <Table.Td ta="right" c="dimmed" style={NUM}>
                    {formatMoney(line.salary_before, line.currency)}
                  </Table.Td>
                  <Table.Td ta="right" c="green.8" fw={600} style={NUM}>
                    +{percent(line.percent)}
                  </Table.Td>
                  <Table.Td ta="right" fw={700} style={NUM}>
                    {formatMoney(line.salary_after, line.currency)}
                  </Table.Td>
                  <Table.Td ta="right" c="dimmed" style={NUM}>
                    {line.rsu_held ? formatMoney(line.rsu_held, line.currency) : <Dash />}
                  </Table.Td>
                  <Table.Td ta="right" fw={700} style={NUM}>
                    {line.rsu ? (
                      <>
                        +{formatMoney(line.rsu, line.currency)}
                        <Text size="xs" c="dimmed" fw={400}>
                          {formatMoney((line.rsu_held ?? 0) + line.rsu, line.currency)} held
                        </Text>
                      </>
                    ) : (
                      <Dash />
                    )}
                  </Table.Td>
                  <Table.Td ta="right" fw={700} style={NUM}>
                    {line.variable_pay ? formatMoney(line.variable_pay, line.currency) : <Dash />}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>

        {data.people > 0 && (
          <Group justify="space-between">
            <Text size="sm" c="dimmed" data-testid="review-range">
              {count(from + 1)}–{count(from + data.lines.length)} of {count(data.people)} in {country?.name} · {department?.name}
            </Text>
            {pages > 1 && (
              <Pagination
                color="grape"
                total={pages}
                value={data.page}
                onChange={(page) => onPick({ countryId: data.country_id, departmentId: data.department_id, page })}
              />
            )}
          </Group>
        )}
      </Stack>
    </>
  )
}

function ConfirmPublish({ cycle, data, onClose }: { cycle: ReviewCycle; data: Publication; onClose: () => void }) {
  const queryClient = useQueryClient()
  const publish = useMutation({
    mutationFn: () => publishRound(cycle.id),
    onSuccess: (result) => {
      notifications.show({
        color: 'green',
        title: `${cycle.name} published`,
        message:
          `${count(result.published)} pay lines added, from ${formatDate(cycle.raise_effective_on)}` +
          (result.set_aside > 0 ? `. ${count(result.set_aside)} set aside for you.` : ''),
      })
      void queryClient.invalidateQueries()
      onClose()
    },
  })
  return (
    <Modal opened onClose={onClose} title={`Publish ${cycle.name}?`} styles={{ title: { fontWeight: 700, fontSize: 20 } }}>
      <Stack gap="md">
        <Text>
          Adds <b>{count(data.all_people)}</b> new pay lines, from {formatDate(cycle.raise_effective_on)}. Pay lines can't be changed
          afterwards.
        </Text>
        {data.months_early > 0 && <Early data={data} cycle={cycle} />}
        {publish.isError && <Alert color="red">{publish.error.message}</Alert>}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            No, go back
          </Button>
          <Button color="grape" onClick={() => publish.mutate()} loading={publish.isPending}>
            Yes, publish
          </Button>
        </Group>
      </Stack>
    </Modal>
  )
}
