import { createTheme } from '@mantine/core'

export const theme = createTheme({
  primaryColor: 'grape',
  fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
  defaultRadius: 'md',
  // Mantine shows an arrow over its controls by default; a hand says "clickable",
  // e.g. on page numbers, segmented controls, ticks and sortable headers.
  cursorType: 'pointer',
})
