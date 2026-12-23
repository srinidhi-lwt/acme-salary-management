import { NumberInput } from '@mantine/core'

import type { Country } from '../../api/raiseRules'
import { currencySymbol } from '../../lib/format'

// An RSU grant typed as an amount in the country's currency (₹60,00,000;
// $75,000). Empty = none.
export function RsuInput({
  country,
  value,
  onChange,
  label,
  w,
}: {
  country: Country
  value: number | ''
  onChange: (value: number | '') => void
  label: string
  w?: number
}) {
  return (
    <NumberInput
      aria-label={label}
      prefix={currencySymbol(country.currency)}
      placeholder="none"
      thousandSeparator=","
      thousandsGroupStyle={country.currency === 'INR' ? 'lakh' : 'thousand'}
      min={0}
      decimalScale={2}
      hideControls
      size="xs"
      w={w}
      value={value}
      onChange={(v) => onChange(v === '' ? '' : Number(v))}
    />
  )
}
