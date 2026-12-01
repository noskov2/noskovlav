import ExcelJS from 'exceljs'

export type MonthlyComparisonFormat = 'lei' | 'number' | 'pct'

export interface MonthlyComparisonRow {
  label: string
  sub?: boolean // indented "din care" breakdown row — exported in italic, same as the on-screen indent
  format: MonthlyComparisonFormat
  values: (number | null)[]
}

export interface MonthlyComparisonGroup {
  label: string
  rows: MonthlyComparisonRow[]
}

const NUM_FMT: Record<MonthlyComparisonFormat, string> = {
  lei: '#,##0.00" lei"',
  number: '#,##0',
  pct: '0.0"%"',
}

export async function downloadMonthlyComparisonWorkbook(
  monthHeaders: string[],
  groups: MonthlyComparisonGroup[],
): Promise<void> {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'PECO Dashboard'
  wb.created = new Date()

  const ws = wb.addWorksheet('Comparatie lunara')
  ws.columns = [{ width: 32 }, ...monthHeaders.map(() => ({ width: 18 }))]

  const headerRow = ws.addRow(['Indicator', ...monthHeaders])
  headerRow.font = { name: 'Calibri', size: 10, bold: true }

  for (const group of groups) {
    const groupRow = ws.addRow([group.label])
    groupRow.font = { name: 'Calibri', size: 10, bold: true }
    groupRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }

    for (const row of group.rows) {
      const excelRow = ws.addRow([row.sub ? `  ${row.label}` : row.label, ...row.values.map((v) => v ?? null)])
      excelRow.font = { name: 'Calibri', size: 10, italic: row.sub === true }
      for (let i = 0; i < row.values.length; i++) {
        if (row.values[i] != null) excelRow.getCell(i + 2).numFmt = NUM_FMT[row.format]
      }
    }
  }

  const buffer = await wb.xlsx.writeBuffer()
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'Comparatie_lunara.xlsx'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
