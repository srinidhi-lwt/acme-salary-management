import { Group, NumberInput, Text } from '@mantine/core'

import type { RatingLevel } from '../../api/raiseRules'
import classes from './DefaultRow.module.css'
import { PercentWord } from './RuleWords'
import { currencySymbol } from '../../lib/format'
import { percent } from './ruleSet'

// Light for the lowest rating, darker as it rises.
const SHADES = ['grape.1', 'grape.2', 'grape.3', 'grape.4', 'grape.7', 'grape.9']

export function RatingChip({ score, index }: { score: number; index: number }) {
  const shade = SHADES[Math.min(index, SHADES.length - 1)]
  return (
    <Text
      component="span"
      fw={800}
      size="sm"
      bg={shade}
      c={index >= 4 ? 'white' : 'dark.8'}
      w={34}
      h={34}
      style={{ borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}
      aria-hidden
    >
      {score}
    </Text>
  )
}

export function Dot() {
  return (
    <span className={classes.dot} aria-hidden>
      ·
    </span>
  )
}

// A small % box inside the sentence: no arrows, the number on the right.
export function PercentInput({
  label,
  value,
  onChange,
  prefix,
  placeholder,
  bold,
}: {
  label: string
  value: number | ''
  onChange: (v: string | number) => void
  prefix?: string
  placeholder?: string
  bold?: boolean
}) {
  return (
    <NumberInput
      aria-label={label}
      prefix={prefix}
      placeholder={placeholder}
      min={0}
      max={100}
      decimalScale={2}
      hideControls
      w={92}
      value={value}
      onChange={onChange}
      rightSection={
        <Text component="span" size="sm" c="dimmed">
          %
        </Text>
      }
      rightSectionWidth={28}
      rightSectionPointerEvents="none"
      styles={{ input: { textAlign: 'right', fontWeight: bold ? 700 : 400 } }}
    />
  )
}

// A money box inside the sentence, in one country's money: "₹ [5,00,000]".
export function MoneyInput({
  label,
  value,
  onChange,
  currency,
  placeholder,
}: {
  label: string
  value: number | ''
  onChange: (v: string | number) => void
  currency: string
  placeholder?: string
}) {
  return (
    <NumberInput
      aria-label={label}
      placeholder={placeholder}
      min={0}
      decimalScale={2}
      thousandSeparator=","
      hideControls
      w={150}
      value={value}
      onChange={onChange}
      leftSection={
        <Text component="span" size="sm" c="dimmed">
          {currencySymbol(currency).trim()}
        </Text>
      }
      leftSectionPointerEvents="none"
      styles={{ input: { textAlign: 'right', fontWeight: 700 } }}
    />
  )
}

// "(9) Everyone rated 9 · Beyond expectations", the left of a default row.
export function RatingWho({ level, index }: { level: RatingLevel; index: number }) {
  return (
    <Group gap="sm" wrap="nowrap">
      <RatingChip score={level.score} index={index} />
      <Text size="sm">
        Everyone rated {level.score} ·{' '}
        <Text component="span" size="sm" c="dimmed">
          {level.label}
        </Text>
      </Text>
    </Group>
  )
}

// "gets 14% raise · +5% more if promoted · RSUs 10% of the yearly salary",
// read only; no promotion or RSU part where there is none.
export function GivenSentence({ raise, promo, rsu }: { raise: number; promo: number | null; rsu: number }) {
  return (
    <Group gap={10} className={classes.sentence}>
      <span>gets</span>
      <PercentWord>{percent(raise)}</PercentWord>
      <span>raise</span>
      {promo !== null && (
        <>
          <Dot />
          <span>+{percent(promo)} more if promoted</span>
        </>
      )}
      {!!rsu && (
        <>
          <Dot />
          <span>RSUs {percent(rsu)} of the yearly salary</span>
        </>
      )}
    </Group>
  )
}
