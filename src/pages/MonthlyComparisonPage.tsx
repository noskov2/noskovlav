import { useMemo, useState } from 'react'
import { PageHeader } from '@/components/layout/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { DeltaBadge } from '@/components/ui/DeltaBadge'
import { useDataStore } from '@/store/dataStore'
import { computeMonthlySeries, type MonthlyRow } from '@/kpi/monthlySeries'
import { computeCategoryMonthlySeries } from '@/kpi/categoryMonthlySeries'
import { computeDelta } from '@/kpi/monthComparison'
import { reportingEndStr } from '@/kpi/dateRanges'
import { formatLei, formatNumber, formatPct } from '@/lib/format'
import { downloadMonthlyComparisonWorkbook, type MonthlyComparisonFormat } from '@/reports/monthlyComparisonWorkbook'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'

interface MetricDef {
  key: string
  label: string
  get: (r: MonthlyRow) => number | null
  format: (v: number) => string
  excelFormat: MonthlyComparisonFormat // number format applied on export — independent of the on-screen `format` string
  sub?: boolean // rendered as an indented "din care" breakdown of the row above
  group: string // which chenar (bordered box) this row belongs to — see GROUPS below
}

// Rows are grouped into bordered boxes purely so it's easy to see at a
// glance which "din care" breakdown belongs to which total — e.g. that
// Motorină/Benzină/GPL split Vânzări carburant, not Litri combustibil.
// Order here is also render order (METRICS stays one flat list, grouped by
// this key, so adding a metric is still just "insert it near its siblings").
const GROUPS: { key: string; label: string }[] = [
  { key: 'vanzari', label: 'Vânzări' },
  { key: 'litri', label: 'Litri combustibil' },
  { key: 'bonuri', label: 'Bonuri & cross-sell' },
  { key: 'categorii', label: 'Vânzări pe categorii' },
  { key: 'profit', label: 'Profit & marjă' },
]

const METRICS: MetricDef[] = [
  { key: 'totalSales', label: 'Vânzări totale', get: (r) => r.summary.totalSales, format: formatLei, excelFormat: 'lei', group: 'vanzari' },
  { key: 'goodsSales', label: 'Vânzări marfă', get: (r) => r.summary.goodsSales, format: formatLei, excelFormat: 'lei', group: 'vanzari' },
  { key: 'fuelSales', label: 'Vânzări carburant', get: (r) => r.summary.fuelSales, format: formatLei, excelFormat: 'lei', group: 'vanzari' },
  { key: 'motorinaValue', label: 'din care: Motorină', get: (r) => r.fuelBreakdown.motorina.value, format: formatLei, excelFormat: 'lei', sub: true, group: 'vanzari' },
  { key: 'benzinaValue', label: 'din care: Benzină', get: (r) => r.fuelBreakdown.benzina.value, format: formatLei, excelFormat: 'lei', sub: true, group: 'vanzari' },
  { key: 'gplValue', label: 'din care: GPL', get: (r) => r.fuelBreakdown.gpl.value, format: formatLei, excelFormat: 'lei', sub: true, group: 'vanzari' },
  { key: 'totalLiters', label: 'Litri combustibil', get: (r) => r.summary.totalLiters, format: (v) => formatNumber(v), excelFormat: 'number', group: 'litri' },
  { key: 'motorinaLiters', label: 'din care: Motorină', get: (r) => r.fuelBreakdown.motorina.quantity, format: (v) => `${formatNumber(v)} L`, excelFormat: 'number', sub: true, group: 'litri' },
  { key: 'benzinaLiters', label: 'din care: Benzină', get: (r) => r.fuelBreakdown.benzina.quantity, format: (v) => `${formatNumber(v)} L`, excelFormat: 'number', sub: true, group: 'litri' },
  { key: 'gplLiters', label: 'din care: GPL', get: (r) => r.fuelBreakdown.gpl.quantity, format: (v) => `${formatNumber(v)} L`, excelFormat: 'number', sub: true, group: 'litri' },
  { key: 'receiptCount', label: 'Bonuri', get: (r) => r.summary.receiptCount, format: (v) => formatNumber(v), excelFormat: 'number', group: 'bonuri' },
  { key: 'avgReceiptValue', label: 'Bon mediu', get: (r) => r.summary.avgReceiptValue, format: formatLei, excelFormat: 'lei', group: 'bonuri' },
  { key: 'crossSellPct', label: 'Cross-sell', get: (r) => r.summary.crossSellPct, format: (v) => formatPct(v), excelFormat: 'pct', group: 'bonuri' },
  { key: 'coffeeCount', label: 'Cafele vândute', get: (r) => r.summary.coffeeCount, format: (v) => formatNumber(v), excelFormat: 'number', group: 'categorii' },
  { key: 'sandwichCount', label: 'Sandwich-uri vândute', get: (r) => r.summary.sandwichCount, format: (v) => formatNumber(v), excelFormat: 'number', group: 'categorii' },
  { key: 'vitrinaCount', label: 'Dulciuri vitrină vândute', get: (r) => r.summary.vitrinaCount, format: (v) => formatNumber(v), excelFormat: 'number', group: 'categorii' },
  { key: 'lemonadeCount', label: 'Limonade/ceaiuri vândute', get: (r) => r.summary.lemonadeCount, format: (v) => formatNumber(v), excelFormat: 'number', group: 'categorii' },
  { key: 'promoValue', label: 'Vânzări prin promoții', get: (r) => r.summary.promoValue, format: formatLei, excelFormat: 'lei', group: 'categorii' },
  { key: 'grossProfit', label: 'Profit brut (cost cunoscut)', get: (r) => r.grossProfit, format: formatLei, excelFormat: 'lei', group: 'profit' },
  { key: 'fuelGrossProfit', label: 'din care: Combustibil', get: (r) => r.fuelGrossProfit, format: formatLei, excelFormat: 'lei', sub: true, group: 'profit' },
  { key: 'goodsGrossProfit', label: 'din care: Marfă', get: (r) => r.goodsGrossProfit, format: formatLei, excelFormat: 'lei', sub: true, group: 'profit' },
  { key: 'marginPct', label: 'Marjă', get: (r) => r.marginPct, format: (v) => formatPct(v), excelFormat: 'pct', group: 'profit' },
]

function monthsCountLabel(n: number): string {
  return n === 1 ? '1 lună' : `${n} luni`
}

export function MonthlyComparisonPage() {
  const { transactions, products, supplierReceipts, settings } = useDataStore()
  const defaultVatRatePct = settings?.defaultVatRatePct ?? 19
  const [sameDayRange, setSameDayRange] = useState(false)

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [products],
  )
  const [selectedCategory, setSelectedCategory] = useState<string>('')

  // Yesterday's day-of-month — "azi suntem în 22, am încărcat până pe 21" —
  // the same "last complete day" cutoff used everywhere else in the app
  // (reportingEndStr), so flipping this on compares every month's own
  // 1..cutoffDay window instead of a partial current month against
  // complete past ones.
  const cutoffDay = Number(reportingEndStr().slice(8, 10))

  const months = useMemo(
    () => computeMonthlySeries(transactions, products, supplierReceipts, defaultVatRatePct),
    [transactions, products, supplierReceipts, defaultVatRatePct],
  )
  const monthsSameDayRange = useMemo(
    () => computeMonthlySeries(transactions, products, supplierReceipts, defaultVatRatePct, cutoffDay),
    [transactions, products, supplierReceipts, defaultVatRatePct, cutoffDay],
  )
  const activeMonths = sameDayRange ? monthsSameDayRange : months

  // Exclus, nu inclus — astfel o lună nouă, abia importată, apare automat
  // în tabel fără să trebuiască bifată manual; doar lunile pe care
  // proprietarul le ascunde explicit rămân afară.
  const [hiddenMonths, setHiddenMonths] = useState<Set<string>>(new Set())
  function toggleMonth(monthKey: string) {
    setHiddenMonths((prev) => {
      const next = new Set(prev)
      if (next.has(monthKey)) next.delete(monthKey)
      else next.add(monthKey)
      return next
    })
  }
  const visibleMonths = useMemo(
    () => activeMonths.filter((m) => !hiddenMonths.has(m.monthKey)),
    [activeMonths, hiddenMonths],
  )

  const chartData = useMemo(
    () => visibleMonths.map((m) => ({ label: m.shortLabel, value: m.summary.totalSales })),
    [visibleMonths],
  )

  const categoryMonths = useMemo(
    () =>
      selectedCategory
        ? computeCategoryMonthlySeries(transactions, products, selectedCategory, sameDayRange ? cutoffDay : undefined)
        : [],
    [transactions, products, selectedCategory, sameDayRange, cutoffDay],
  )
  const categoryChartData = useMemo(
    () => categoryMonths.map((m) => ({ label: m.shortLabel, value: m.value })),
    [categoryMonths],
  )

  // Exportă exact ce se vede pe ecran — visibleMonths deja respectă
  // "Egal la egal" (dacă e bifat, fiecare lună e deja tăiată la 1–cutoffDay;
  // dacă nu, sunt lunile complete) ȘI lunile ascunse manual din tabel, așa
  // că exportul nu trebuie să decidă nimic separat, doar să citească acea
  // alegere din starea paginii.
  function exportExcel() {
    const monthHeaders = visibleMonths.map((m) => (sameDayRange ? `${m.label} (1–${cutoffDay})` : m.label))
    const groups = GROUPS.map((group) => ({
      label: group.label,
      rows: METRICS.filter((metric) => metric.group === group.key).map((metric) => ({
        label: metric.label,
        sub: metric.sub,
        format: metric.excelFormat as MonthlyComparisonFormat,
        values: visibleMonths.map((m) => metric.get(m)),
      })),
    })).filter((g) => g.rows.length > 0)
    void downloadMonthlyComparisonWorkbook(monthHeaders, groups)
  }

  if (transactions.length === 0) {
    return (
      <div>
        <PageHeader title="Comparație lunară" />
        <EmptyState />
      </div>
    )
  }

  if (months.length < 2) {
    return (
      <div>
        <PageHeader
          title="Comparație lunară"
          description="Compară vânzările, profitul și cross-sell-ul lună de lună."
        />
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          Ai date pentru o singură lună ({months[0]?.label ?? '—'}) — comparația apare automat de îndată ce imporți
          date din cel puțin o lună diferită.
        </div>
      </div>
    )
  }

  return (
    <div>
      {/* Scoped la această pagină — React scoate acest <style> din DOM la
          navigare, deci landscape-ul nu rămâne „agățat" pentru alte pagini
          printate ulterior. La print, rămâne vizibil DOAR tabelul principal
          de comparație (graficul și secțiunea pe categorie se ascund) — e
          singurul lucru cerut explicit, restul e doar zgomot pe hârtie. */}
      <style>{`
        @page { size: landscape; margin: 10mm; }
        @media print {
          .monthly-comparison-table-card {
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
          }
          .monthly-comparison-table-card table {
            font-size: 9px;
          }
          .monthly-comparison-table-card th,
          .monthly-comparison-table-card td {
            padding: 2px 4px !important;
          }
          .monthly-comparison-table-card .overflow-x-auto {
            overflow: visible !important;
          }
        }
      `}</style>

      <PageHeader
        title="Comparație lunară"
        description={
          sameDayRange
            ? `Fiecare indicator, pentru zilele 1–${cutoffDay} ale fiecărei luni (egal la egal cu luna curentă, în desfășurare) — acoperă ${monthsCountLabel(months.length)}.`
            : `Fiecare indicator (vânzări, litri, bonuri, cross-sell, categorii, profit), lună de lună, cu variația față de luna anterioară sub fiecare valoare — acoperă toate lunile cu date importate: ${monthsCountLabel(months.length)}.`
        }
        action={
          <>
            <button
              onClick={exportExcel}
              title="Exportă tabelul de mai jos în Excel, exact cum e afișat (inclusiv Egal la egal, dacă e bifat)"
              className="no-print rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-600 shadow-sm hover:bg-slate-50"
            >
              ⬇ Exportă Excel
            </button>
            <button
              onClick={() => setSameDayRange((v) => !v)}
              title={`Compară doar zilele 1–${cutoffDay} din fiecare lună, ca să fie egal la egal cu luna curentă (încă în desfășurare)`}
              className={`no-print rounded-lg border px-3 py-1.5 text-sm font-medium shadow-sm ${
                sameDayRange
                  ? 'border-brand-500 bg-brand-500 text-white hover:bg-brand-600'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              📅 Egal la egal (1–{cutoffDay})
            </button>
          </>
        }
      />

      <div className="no-print mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">Vânzări totale pe lună</h3>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
            <YAxis
              tick={{ fontSize: 11, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
              width={64}
              tickFormatter={(v: number) => formatNumber(v)}
            />
            <Tooltip formatter={(v) => formatLei(Number(v))} contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }} />
            <Bar dataKey="value" fill="#1fa46c" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="no-print mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-700">Comparație pe categorie</h3>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-700"
          >
            <option value="">— alege o categorie —</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {!selectedCategory ? (
          <p className="text-sm text-slate-400">Alege o categorie ca să vezi vânzările ei lună de lună.</p>
        ) : categoryMonths.length === 0 ? (
          <p className="text-sm text-slate-400">Nicio vânzare găsită pentru „{selectedCategory}".</p>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={categoryChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  width={64}
                  tickFormatter={(v: number) => formatNumber(v)}
                />
                <Tooltip formatter={(v) => formatLei(Number(v))} contentStyle={{ borderRadius: 8, borderColor: '#e2e8f0', fontSize: 12 }} />
                <Bar dataKey="value" fill="#2a78d6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>

            <div className="mt-4 overflow-x-auto scrollbar-thin">
              <table className="min-w-full divide-y divide-slate-100 text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                    <th className="sticky left-0 bg-white px-3 py-2">Indicator</th>
                    {categoryMonths.map((m) => (
                      <th key={m.monthKey} className="whitespace-nowrap px-3 py-2 text-right">
                        {m.label}
                        {sameDayRange && <span className="ml-1 font-normal normal-case text-slate-400">(1–{cutoffDay})</span>}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    { key: 'value', label: 'Valoare', get: (m: (typeof categoryMonths)[number]) => m.value, format: formatLei },
                    { key: 'quantity', label: 'Cantitate', get: (m: (typeof categoryMonths)[number]) => m.quantity, format: (v: number) => formatNumber(v) },
                  ].map((row) => (
                    <tr key={row.key} className="border-b border-slate-100 last:border-b-0">
                      <td className="sticky left-0 bg-white px-3 py-2 font-medium text-slate-700">{row.label}</td>
                      {categoryMonths.map((m, i) => {
                        const value = row.get(m)
                        const prevValue = i > 0 ? row.get(categoryMonths[i - 1]) : null
                        return (
                          <td key={m.monthKey} className="whitespace-nowrap px-3 py-2 text-right">
                            <div className="text-slate-800">{row.format(value)}</div>
                            {i > 0 && prevValue != null && (
                              <div className="mt-0.5 flex justify-end">
                                <DeltaBadge delta={computeDelta(value, prevValue)} />
                              </div>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="monthly-comparison-table-card rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="no-print mb-3 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-slate-500">Luni afișate:</span>
          {activeMonths.map((m) => {
            const hidden = hiddenMonths.has(m.monthKey)
            return (
              <button
                key={m.monthKey}
                onClick={() => toggleMonth(m.monthKey)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                  hidden
                    ? 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50'
                    : 'border-brand-500 bg-brand-500 text-white hover:bg-brand-600'
                }`}
              >
                {m.shortLabel}
              </button>
            )
          })}
          {hiddenMonths.size > 0 && (
            <button onClick={() => setHiddenMonths(new Set())} className="ml-1 text-xs font-medium text-brand-600 hover:underline">
              Arată toate
            </button>
          )}
        </div>

        {visibleMonths.length === 0 ? (
          <p className="text-sm text-slate-400">Nicio lună selectată — alege cel puțin una mai sus.</p>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="min-w-full border-collapse text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="sticky left-0 border-r-2 border-r-slate-300 border-b-2 border-b-slate-300 bg-white px-3 py-2">Indicator</th>
                  {visibleMonths.map((m, i) => (
                    <th
                      key={m.monthKey}
                      className={`whitespace-nowrap border-b-2 border-b-slate-300 px-3 py-2 text-right ${
                        i === visibleMonths.length - 1 ? 'border-r-2 border-r-slate-300' : 'border-r border-r-slate-200'
                      }`}
                    >
                      {m.label}
                      {sameDayRange && <span className="ml-1 font-normal normal-case text-slate-400">(1–{cutoffDay})</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {GROUPS.map((group, gi) => {
                  const rows = METRICS.filter((m) => m.group === group.key)
                  if (!rows.length) return null
                  return (
                    <>
                      {gi > 0 && (
                        <tr key={`${group.key}-spacer`} aria-hidden="true">
                          <td colSpan={visibleMonths.length + 1} className="h-3 p-0 border-0" />
                        </tr>
                      )}
                      <tr key={`${group.key}-header`}>
                        <td
                          colSpan={visibleMonths.length + 1}
                          className="sticky left-0 rounded-t-md border-2 border-b-0 border-slate-300 bg-slate-100 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500"
                        >
                          {group.label}
                        </td>
                      </tr>
                      {rows.map((metric, ri) => {
                        // Left/right/bottom borders are set per-<td>, never on
                        // the <tr> — browsers don't render left/right borders
                        // on table rows themselves, only on cells.
                        const isLastRow = ri === rows.length - 1
                        // A faint divider between ordinary rows inside the box;
                        // the box's own bottom edge (thicker, darker) replaces
                        // it on the group's last row.
                        const bottomBorder = isLastRow ? ' border-b-2 border-b-slate-300' : ' border-b border-b-slate-100'
                        return (
                          <tr key={metric.key} className={metric.sub ? 'bg-slate-50/60' : undefined}>
                            <td
                              className={`sticky left-0 border-l-2 border-l-slate-300 border-r-2 border-r-slate-300 px-3 py-2${bottomBorder}${isLastRow ? ' rounded-bl-md' : ''} ${
                                metric.sub ? 'bg-slate-50/60 pl-6 text-xs text-slate-500' : 'bg-white font-medium text-slate-700'
                              }`}
                            >
                              {metric.label}
                            </td>
                            {visibleMonths.map((m, i) => {
                              const value = metric.get(m)
                              const prevValue = i > 0 ? metric.get(visibleMonths[i - 1]) : null
                              const isLastCol = i === visibleMonths.length - 1
                              return (
                                <td
                                  key={m.monthKey}
                                  className={`whitespace-nowrap px-3 py-2 text-right${bottomBorder}${
                                    isLastCol ? ' border-r-2 border-r-slate-300' : ' border-r border-r-slate-200'
                                  }${isLastRow && isLastCol ? ' rounded-br-md' : ''}`}
                                >
                                  <div className={metric.sub ? 'text-xs text-slate-600' : 'text-slate-800'}>
                                    {value != null ? metric.format(value) : '—'}
                                  </div>
                                  {i > 0 && value != null && prevValue != null && (
                                    <div className="mt-0.5 flex justify-end">
                                      <DeltaBadge delta={computeDelta(value, prevValue)} />
                                    </div>
                                  )}
                                </td>
                              )
                            })}
                          </tr>
                        )
                      })}
                    </>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
