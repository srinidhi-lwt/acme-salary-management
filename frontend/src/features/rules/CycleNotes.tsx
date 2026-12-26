import { Box, List, Paper, Text } from '@mantine/core'

import type { ReviewCycle } from '../../api/raiseRules'
import { NOT_RATED_SCORE, NOTICE_DAYS } from '../../api/rounds'
import { formatDate } from '../../lib/format'

// A date six months before an ISO date: joined after it, too new for the cycle.
function sixMonthsBefore(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1 - 6, d))
  return date.toISOString().slice(0, 10)
}

// Everything to know before setting a cycle's rules, in one panel of
// sentences: the dates, who counts as 6, who gets no raise, how rules,
// variable pay and RSUs work, and what Apply does. A published cycle keeps what still
// applies, as notes.
export function CycleNotes({ cycle }: { cycle: Pick<ReviewCycle, 'starts_on' | 'ends_on' | 'raise_effective_on' | 'status'> }) {
  const draft = cycle.status === 'draft'
  const raiseOn = formatDate(cycle.raise_effective_on)
  const points: { text: string; draftOnly?: boolean }[] = [
    { text: `Ratings are for ${formatDate(cycle.starts_on)} – ${formatDate(cycle.ends_on)}, and the raise applies from ${raiseOn}.` },
    { text: `Employees not rated by their manager are counted as rated ${NOT_RATED_SCORE}.`, draftOnly: true },
    { text: `Employees leaving within ${NOTICE_DAYS} days after the raise date are not applicable for this appraisal cycle.` },
    { text: `Employees who joined after ${formatDate(sixMonthsBefore(cycle.raise_effective_on))}, less than 6 months before the raise, are not applicable for this appraisal cycle.` },
    { text: 'The default applies to every country and department. A country\'s tab changes it for that country, and a rule override there changes it for some; a later override wins where they overlap.' },
    { text: 'The promotion % is added only for employees who are promoted.' },
    { text: 'Employees who joined 6 to 12 months before the raise get half of everything: raise, promotion, variable pay and RSUs.' },
    { text: 'Variable pay is a fixed amount in one country\'s money, set by a rule override in that country\'s tab. It is paid once and never added to the salary.' },
    { text: 'RSUs are also a fixed amount in one country\'s money, set by a rule override in that country\'s tab. Each grant is added to the RSUs the employee already holds, and never to the salary.' },
    { text: 'Apply saves the rules; pay changes only when you publish the cycle.', draftOnly: true },
  ]
  const title = draft ? 'Read before you set rules' : 'Notes'

  return (
    <Paper withBorder radius="md" bg="grape.0" px="md" py="sm">
      <Text size="sm" fw={700} mb={6}>
        {title}
      </Text>
      {/* Small dots in a fixed column, so every point starts at the same place. */}
      <List
        size="sm"
        spacing={4}
        aria-label={title}
        icon={<Box w={6} h={6} bg="grape.6" style={{ borderRadius: '50%' }} />}
        styles={{ itemWrapper: { alignItems: 'flex-start' }, itemIcon: { marginTop: 8, marginRight: 10 } }}
      >
        {points
          .filter((point) => draft || !point.draftOnly)
          .map((point) => (
            <List.Item key={point.text}>{point.text}</List.Item>
          ))}
      </List>
    </Paper>
  )
}
