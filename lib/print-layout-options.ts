export const REPORT_LAYOUT_OPTIONS = [
  { value: 'procurement', label: 'Procurement', description: 'Monochrome letterhead and a prominent document number' },
  { value: 'confirmation', label: 'Confirmation', description: 'Navy letterhead with a blue items table' },
  { value: 'grid', label: 'Grid Report', description: 'Shaded headings and bordered sections' },
] as const;

export type ReportLayoutStyle = typeof REPORT_LAYOUT_OPTIONS[number]['value'];
