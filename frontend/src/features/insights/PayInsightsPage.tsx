import { Alert, Button, Group, Paper, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useState } from 'react'

import { fetchFilterOptions } from '../../api/filterOptions'
import type { PayInsights } from '../../api/payInsights'
import { fetchPayInsights, payByJobDownload } from '../../api/payInsights'
import { DownloadButton } from '../../components/DownloadButton'
import { readParam, writeParams } from '../../lib/addressParams'
import { formatDate, formatMoneyWords } from '../../lib/format'
import { BarRows } from './BarRows'
import { GrowthChart } from './GrowthChart'

const FIRST_COUNTRY = 'IN'
const count = (n: number) => n.toLocaleString('en-IN')

// How ACME pays people in one country: pay is never added up across
// currencies, so there is always one country picked.
export function PayInsightsPage() {
  const [country, setCountry] = useState(() => readParam('country') || FIRST_COUNTRY)
  const options = useQuery({ queryKey: ['filter-options'], queryFn: fetchFilterOptions, staleTime: Infinity })
  const insights = useQuery({
    queryKey: ['pay-insights', country],
    queryFn: () => fetchPayInsights(country),
    placeholderData: keepPreviousData,
  })
  const data = insights.data

  function pick(code: string) {
    setCountry(code)
    writeParams({ country: code })
  }

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <div>
          <Title order={2}>Pay insights</Title>
          <Text c="dimmed" size="sm">
            How we pay the people working here today, contractors included
          </Text>
        </div>
        <DownloadButton href={payByJobDownload(country)} disabled={!data || data.totals.people === 0} />
      </Group>

      <Group gap="xs" role="group" aria-label="Country">
        {options.data?.countries.map((c) => (
          <Button key={c.code} radius="xl" size="sm" variant={c.code === country ? 'filled' : 'default'} aria-pressed={c.code === country} onClick={() => pick(c.code)}>
            {c.name}
          </Button>
        ))}
      </Group>

      {insights.isError ? (
        <Alert color="red" title="Couldn't load the pay figures">
          Pick a country, or try again in a moment.
        </Alert>
      ) : !data ? (
        <Skeleton height={520} radius="md" />
      ) : data.totals.people === 0 ? (
        <Text c="dimmed">No one works in {data.country.name} today.</Text>
      ) : (
        <Stack gap="md" aria-busy={insights.isPlaceholderData} style={{ opacity: insights.isPlaceholderData ? 0.45 : 1 }}>
          <Figures data={data} />
          <ByJob key={data.country.code} data={data} />
          <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
            <Card title="Where the money goes" note="Total yearly pay by team">
              <BarRows
                label="Total pay by team"
                rows={data.by_department.map((d) => ({
                  key: d.id, name: d.name, people: d.people, value: d.total, text: formatMoneyWords(d.total, data.country.currency),
                }))}
              />
            </Card>
            <Card title="Pay by years here" note="Middle pay. Do long-serving people earn more?">
              <BarRows
                label="Middle pay by years here"
                rows={data.by_years.map((y) => ({
                  key: y.years, name: y.years, people: y.people, value: y.median ?? 0,
                  text: y.median === null ? '—' : formatMoneyWords(y.median, data.country.currency),
                }))}
              />
            </Card>
          </SimpleGrid>
          <Card title="Salary cost growth" note={`Total yearly pay on ${dayAndMonth(data.growth)} each year, with the number of people`}>
            <GrowthChart growth={data.growth} currency={data.country.currency} />
          </Card>
        </Stack>
      )}
    </Stack>
  )
}

// "25 Dec" for the day the years are compared on.
const dayAndMonth = (growth: PayInsights['growth']) => formatDate(growth[growth.length - 1].on).replace(/ \d{4}$/, '')

function Figures({ data }: { data: PayInsights }) {
  const { totals, country } = data
  const money = (amount: number | null) => (amount === null ? '—' : formatMoneyWords(amount, country.currency))
  return (
    <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="md">
      <Figure label="Total pay a year" value={money(totals.total)} note={`${count(totals.people)} people`} strong />
      <Figure label="Middle pay" value={money(totals.median)} note="half earn less, half more" strong />
      <Figure label="Average pay" value={money(totals.average)} note="the total, shared equally" />
      <Figure label="Lowest to highest" value={`${money(totals.lowest)} to ${money(totals.highest)}`} note="yearly pay" small />
    </SimpleGrid>
  )
}

function Figure({ label, value, note, strong, small }: { label: string; value: string; note: string; strong?: boolean; small?: boolean }) {
  return (
    <Paper withBorder radius="md" p="md" bg={strong ? 'grape.0' : undefined} data-testid={`figure-${label}`}>
      <Text size="sm" c="dimmed">
        {label}
      </Text>
      <Text fz={small ? 20 : 26} fw={800} lh={1.4} c={strong ? 'grape.8' : undefined}>
        {value}
      </Text>
      <Text size="xs" c="dimmed">
        {note}
      </Text>
    </Paper>
  )
}

function ByJob({ data }: { data: PayInsights }) {
  const [departmentId, setDepartmentId] = useState(data.by_department[0].id)
  const department = data.by_department.find((d) => d.id === departmentId) ?? data.by_department[0]
  const money = (amount: number) => formatMoneyWords(amount, data.country.currency)
  return (
    <Card title={`Pay by job · ${department.name}`} note="Middle pay, then the average">
      <Group gap={6} mb="sm" role="group" aria-label="Team">
        {data.by_department.map((d) => (
          <Button key={d.id} size="compact-sm" radius="xl" variant={d.id === department.id ? 'light' : 'subtle'} color={d.id === department.id ? 'grape' : 'gray'} aria-pressed={d.id === department.id} onClick={() => setDepartmentId(d.id)}>
            {d.name}
          </Button>
        ))}
      </Group>
      <BarRows
        label={`Middle pay by job in ${department.name}`}
        rows={data.by_job
          .filter((job) => job.department_id === department.id)
          .map((job) => ({ key: job.id, name: job.title, people: job.people, value: job.median, text: money(job.median), extra: `avg ${money(job.average)}` }))}
      />
    </Card>
  )
}

function Card({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <Paper withBorder radius="md" p="md" component="section" aria-label={title}>
      <Title order={3} fz={17}>
        {title}
      </Title>
      <Text size="sm" c="dimmed" mb="xs">
        {note}
      </Text>
      {children}
    </Paper>
  )
}
