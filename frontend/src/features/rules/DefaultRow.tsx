import { NumberInput, Text } from '@mantine/core'

import classes from './DefaultRow.module.css'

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
