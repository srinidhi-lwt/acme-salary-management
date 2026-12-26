import { Alert, Button, Group, Paper, SegmentedControl, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useState } from 'react'

import type { Overview } from '../../api/overview'
import { fetchOverview, PAY_BY_JOB_DOWNLOAD } from '../../api/overview'
import type { PayInsights } from '../../api/payInsights'
import { fetchPayInsights } from '../../api/payInsights'
import { DownloadButton } from '../../components/DownloadButton'
import { readParam, writeParams } from '../../lib/addressParams'
import { currencySymbol, formatMoneyWords } from '../../lib/format'
import { ActiveEmployees } from './ActiveEmployees'
import { BarRows } from './BarRows'
import { PayTable } from './PayTable'

const count = (n: number) => n.toLocaleString('en-IN')

// The company at a glance: active employees month by month, then how ACME
// pays them, by country, department, job and years here.
export function OverviewPage() {
  const { data, isError } = useQuery({ queryKey: ['overview'], queryFn: fetchOverview })

  return (
    <Stack gap="md">
      <Group justify="space-between">
        <Title order={2}>Overview</Title>
        <DownloadButton href={PAY_BY_JOB_DOWNLOAD} disabled={!data || data.countries.length === 0} />
      </Group>
      {isError ? (
        <Alert color="red" title="Couldn't load the overview">
          Please try again in a moment.
        </Alert>
      ) : !data ? (
        <Skeleton height={420} radius="md" />
      ) : (
        <>
          <ActiveEmployees months={data.months} />
          {data.countries.length > 0 && <Pay overview={data} />}
        </>
      )}
    </Stack>
  )
}

type View = 'country' | 'department'

// Pay is never added up across currencies, so one country is always picked:
// its departments, jobs and years here follow it. The choices stay in the
// address, for a reload or a shared link.
function Pay({ overview }: { overview: Overview }) {
  const { countries, variable_pay_year } = overview
  const [asked, setAsked] = useState(() => readParam('country'))
  const [view, setView] = useState<View>(() => (readParam('by') === 'department' ? 'department' : 'country'))
  const [departmentId, setDepartmentId] = useState<number | null>(null)
  const country = countries.find((c) => c.code === asked) ?? countries[0]
  const insights = useQuery({
    queryKey: ['pay-insights', country.code],
    queryFn: () => fetchPayInsights(country.code),
    placeholderData: keepPreviousData,
  })
  const data = insights.data
  // The one asked for, or the one that costs the most.
  const department = data?.by_department.find((d) => d.id === departmentId) ?? data?.by_department[0]

  function show(code: string, by: View) {
    setAsked(code)
    setView(by)
    writeParams({ country: code, by: by === 'department' ? by : '' })
  }

  return (
    <>
      <Paper withBorder radius="md" p="md" component="section" aria-label="Pay">
        <Group justify="space-between" gap="xs">
          <Title order={3} fz={17}>
            {view === 'country' ? 'Pay by country' : `Pay by department · ${country.name}`}
          </Title>
          <SegmentedControl
            aria-label="Show pay by"
            color="grape"
            value={view}
            onChange={(by) => show(country.code, by as View)}
            data={[
              { value: 'country', label: 'By country' },
              { value: 'department', label: 'By department' },
            ]}
          />
        </Group>
        {view === 'country' ? (
          <>
            <Text size="sm" c="dimmed" mb="xs">
              In each country’s own money. Click a country to see its departments.
            </Text>
            <PayTable
              label="Pay by country"
              minWidth={820}
              headings={['Country', 'Employees', 'Average pay', 'Total salaries per year', `Total variable pay ${variable_pay_year}`, 'Total RSUs held']}
              selected={country.code}
              onPick={(code) => show(String(code), 'department')}
              rows={countries.map((c) => ({
                key: c.code,
                name: c.name,
                cells: [
                  count(c.employees), wholeAmount(c.average, c.currency), formatMoneyWords(c.total, c.currency),
                  amountOrDash(c.variable_pay, c.currency), amountOrDash(c.rsus_held, c.currency),
                ],
              }))}
            />
          </>
        ) : (
          <>
            <Text size="sm" c="dimmed">
              {data && !insights.isPlaceholderData ? totalsText(data) : 'Loading…'}
            </Text>
            <Group gap="xs" my="xs" role="group" aria-label="Country">
              {countries.map((c) => (
                <Button key={c.code} radius="xl" size="sm" variant={c.code === country.code ? 'filled' : 'default'} aria-pressed={c.code === country.code} onClick={() => show(c.code, 'department')}>
                  {c.name}
                </Button>
              ))}
            </Group>
            {data && department && (
              <Faded when={insights.isPlaceholderData}>
                <PayTable
                  label="Pay by department"
                  minWidth={420}
                  headings={['Department', 'Employees', 'Average pay', 'Total salaries per year']}
                  selected={department.id}
                  onPick={(id) => setDepartmentId(Number(id))}
                  rows={data.by_department.map((d) => ({
                    key: d.id,
                    name: d.name,
                    cells: [count(d.employees), wholeAmount(d.average, data.country.currency), formatMoneyWords(d.total, data.country.currency)],
                  }))}
                />
              </Faded>
            )}
          </>
        )}
      </Paper>

      {insights.isError ? (
        <Alert color="red" title={`Couldn't load the pay figures for ${country.name}`}>
          Pick another country, or try again in a moment.
        </Alert>
      ) : !data || !department ? (
        <Skeleton height={260} radius="md" />
      ) : (
        <Faded when={insights.isPlaceholderData}>
          <ByJobAndYears data={data} department={department} />
        </Faded>
      )}
    </>
  )
}

function ByJobAndYears({ data, department }: { data: PayInsights; department: PayInsights['by_department'][number] }) {
  const { country } = data
  const money = (amount: number) => formatMoneyWords(amount, country.currency)
  return (
    <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
      <Card title={`Average pay per year by job role · ${department.name}, ${country.name}`}>
        <BarRows
          label="Average pay per year by job role"
          rows={data.by_job
            .filter((job) => job.department_id === department.id)
            .map((job) => ({ key: job.id, name: job.title, employees: job.employees, value: job.average, text: money(job.average) }))}
        />
      </Card>
      <Card title={`Average pay per year by time at ACME · ${country.name}`} note="Do long-serving employees earn more?">
        <BarRows
          label="Average pay per year by time at ACME"
          rows={data.by_years.map((y) => ({
            key: y.years, name: `${y.years} ${y.years === 'Under 1' ? 'year' : 'years'}`, employees: y.employees, value: y.average ?? 0, text: y.average === null ? '—' : money(y.average),
          }))}
        />
      </Card>
    </SimpleGrid>
  )
}

// C$ and S$ here: the dollars sit in one column.
const wholeAmount = (amount: number, currency: string) =>
  currencySymbol(currency) + Math.round(amount).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US')
const amountOrDash = (amount: number, currency: string) => (amount === 0 ? '—' : formatMoneyWords(amount, currency))

function totalsText({ totals, country }: PayInsights) {
  const money = (amount: number | null) => (amount === null ? '—' : formatMoneyWords(amount, country.currency))
  return `${count(totals.employees)} employees · lowest pay ${money(totals.lowest)} · highest ${money(totals.highest)}`
}

// The last country's figures stay, faded, until the next one's arrive.
function Faded({ when, children }: { when: boolean; children: ReactNode }) {
  return (
    <div aria-busy={when} style={{ opacity: when ? 0.45 : 1 }}>
      {children}
    </div>
  )
}

function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <Paper withBorder radius="md" p="md" component="section" aria-label={title}>
      <Title order={3} fz={17} mb={note ? undefined : 'xs'}>
        {title}
      </Title>
      {note && (
        <Text size="sm" c="dimmed" mb="xs">
          {note}
        </Text>
      )}
      {children}
    </Paper>
  )
}
