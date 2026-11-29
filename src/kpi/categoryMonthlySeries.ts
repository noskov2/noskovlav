import type { Product, TransactionLine } from '@/types/domain'
import { filterByRange } from '@/kpi/applyFilters'
import { monthLabel } from '@/kpi/dateRanges'
import { SHORT_MONTH_NAMES, daysInMonth } from '@/kpi/monthlySeries'

export interface CategoryMonthRow {
  monthKey: string // YYYY-MM
  label: string // "Ianuarie 2026"
  shortLabel: string // "Ian 2026"
  value: number
  quantity: number
}

// Same month-key derivation and `uptoDay` "egal la egal" clamp as
// computeMonthlySeries (kpi/monthlySeries.ts) — kept as a separate function
// rather than folded into the fixed METRICS list there, since the category
// is chosen freely by the owner at view time, not a fixed indicator.
export function computeCategoryMonthlySeries(
  allTransactions: TransactionLine[],
  products: Product[],
  category: string,
  uptoDay?: number,
): CategoryMonthRow[] {
  const monthKeys = Array.from(new Set(allTransactions.map((t) => t.date.slice(0, 7)))).sort()
  const productIds = new Set(products.filter((p) => p.category === category).map((p) => p.id))

  return monthKeys.map((monthKey) => {
    const start = `${monthKey}-01`
    const lastDay = uptoDay != null ? Math.min(uptoDay, daysInMonth(monthKey)) : daysInMonth(monthKey)
    const end = `${monthKey}-${String(lastDay).padStart(2, '0')}`
    const monthTx = filterByRange(allTransactions, start, end)

    let value = 0
    let quantity = 0
    for (const t of monthTx) {
      if (!productIds.has(t.productId)) continue
      value += t.value
      quantity += t.quantity
    }

    const label = monthLabel(start)
    const [monthName, year] = label.split(' ')
    const shortLabel = `${SHORT_MONTH_NAMES[Number(monthKey.slice(5, 7)) - 1]} ${year}`

    return { monthKey, label: `${monthName} ${year}`, shortLabel, value, quantity }
  })
}
