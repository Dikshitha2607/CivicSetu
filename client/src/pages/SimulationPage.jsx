import { useEffect, useMemo, useState } from 'react'
import { getSimulation, getSimulationComparison } from '../services/backendApi'
import {
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  LineChart,
  Line,
  BarChart,
  Bar
} from 'recharts'
import {
  CalendarDays,
  Activity,
  MapPin,
  Layers,
  AlertCircle,
  RefreshCw,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Filter
} from 'lucide-react'

const INITIAL_DATE = '2026-08-21'
const COMPARISON_PAGE_SIZE = 20
const CLASSIFICATION_LABELS = {
  'newly-active': 'Newly active',
  continued: 'Continued',
  increased: 'Increased',
  decreased: 'Decreased',
  unchanged: 'Unchanged',
  inactive: 'Inactive in current window'
}

const formatNumber = (value) =>
  new Intl.NumberFormat('en-IN').format(value || 0)

const formatMetricValue = (value, key) =>
  ['averageComplaintsPerPattern', 'averageActiveMonthsPerPattern'].includes(key)
    ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value || 0)
    : formatNumber(value)

const formatMonth = (month) => {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString('en-IN', {
    month: 'short',
    year: '2-digit',
    timeZone: 'UTC'
  })
}

function useDebouncedValue(value, delay = 500) {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debouncedValue
}

function StatCard({ title, value, subtitle, icon: Icon }) {
  return (
    <div className="rounded-xl border border-[#E1E8DF] bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-500">{title}</p>
        <Icon size={19} className="text-[#54765B]" />
      </div>
      <p className="mt-3 text-2xl font-bold text-[#263C32]">
        {formatNumber(value)}
      </p>
      <p className="mt-1 text-xs text-gray-500">{subtitle}</p>
    </div>
  )
}

function SimulationPage() {
  const [referenceDate, setReferenceDate] = useState(INITIAL_DATE)
  const [analysisDate, setAnalysisDate] = useState(INITIAL_DATE)
  const [analysisRun, setAnalysisRun] = useState(0)
  const [simulation, setSimulation] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searchWard, setSearchWard] = useState('')
  const [searchCategory, setSearchCategory] = useState('')
  const [comparison, setComparison] = useState(null)
  const [comparisonLoading, setComparisonLoading] = useState(true)
  const [comparisonError, setComparisonError] = useState('')
  const [comparisonWard, setComparisonWard] = useState('')
  const [comparisonCategory, setComparisonCategory] = useState('')
  const [classification, setClassification] = useState('')
  const [sortBy, setSortBy] = useState('absoluteDifference')
  const [sortOrder, setSortOrder] = useState('desc')
  const [comparisonPage, setComparisonPage] = useState(1)
  const debouncedWard = useDebouncedValue(comparisonWard)
  const debouncedCategory = useDebouncedValue(comparisonCategory)
  const filtersPending =
    comparisonWard !== debouncedWard || comparisonCategory !== debouncedCategory
  const comparisonIsLoading = comparisonLoading || filtersPending
  const [comparisonRetry, setComparisonRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    async function loadSimulation() {
      try {
        setLoading(true)
        setError('')
        const response = await getSimulation(analysisDate, {
          signal: controller.signal
        })
        if (!response.success) {
          throw new Error(response.message || 'Simulation failed.')
        }
        if (active) setSimulation(response)
      } catch (err) {
        if (active && err.name !== 'AbortError') {
          setSimulation(null)
          setError(err.message || 'Unable to load simulation data.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadSimulation()
    return () => {
      active = false
      controller.abort()
    }
  }, [analysisDate, analysisRun])

  useEffect(() => {
    if (filtersPending) return undefined

    const controller = new AbortController()
    let active = true

    async function loadComparison() {
      try {
        setComparisonLoading(true)
        setComparisonError('')
        const response = await getSimulationComparison(analysisDate, {
          page: comparisonPage,
          limit: COMPARISON_PAGE_SIZE,
          ward: debouncedWard,
          category: debouncedCategory,
          classification,
          sortBy,
          order: sortOrder,
          signal: controller.signal
        })
        if (!response.success) {
          throw new Error(response.message || 'Unable to compare the selected windows.')
        }
        if (active) setComparison(response)
      } catch (err) {
        if (active && err.name !== 'AbortError') {
          setComparisonError(err.message || 'Unable to load comparison data.')
        }
      } finally {
        if (active) setComparisonLoading(false)
      }
    }

    loadComparison()
    return () => {
      active = false
      controller.abort()
    }
  }, [
    analysisDate,
    comparisonPage,
    debouncedWard,
    debouncedCategory,
    classification,
    sortBy,
    sortOrder,
    filtersPending,
    comparisonRetry
  ])

  const filteredPatterns = useMemo(() => {
    if (!simulation?.patterns) return []

    return simulation.patterns.filter((pattern) => {
      const wardMatch = (pattern.ward || '')
        .toLowerCase()
        .includes(searchWard.toLowerCase())

      const categoryMatch = (pattern.category || '')
        .toLowerCase()
        .includes(searchCategory.toLowerCase())

      return wardMatch && categoryMatch
    })
  }, [simulation, searchWard, searchCategory])

  const handleRunSimulation = () => {
    if (!referenceDate) {
      setError('Please select a reference date.')
      return
    }

    setAnalysisDate(referenceDate)
    setAnalysisRun((run) => run + 1)
    setComparisonPage(1)
  }

  const resetComparisonFilters = () => {
    setComparisonWard('')
    setComparisonCategory('')
    setClassification('')
    setSortBy('absoluteDifference')
    setSortOrder('desc')
    setComparisonPage(1)
  }

  const handleComparisonFilterChange = (setter) => (event) => {
    setter(event.target.value)
    setComparisonPage(1)
  }

  const comparisonChartData = comparison?.monthlyComparison.map((point) => ({
    month: formatMonth(point.month),
    previousComplaints: point.period === 'Previous' ? point.complaints : null,
    currentComplaints: point.period === 'Current' ? point.complaints : null
  })) || []

  return (
    <div className="space-y-7">

      {/* Page heading */}
      <div>
        <p className="text-sm font-medium text-[#65816A]">
          HISTORICAL ANALYSIS
        </p>
        <h1 className="mt-1 text-3xl font-bold text-[#263C32]">
          Simulation
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          Explore how civic grievance recurrence patterns appear at
          different historical reference dates.
        </p>
      </div>

      {/* Reference date selection */}
      <div className="rounded-xl border border-[#DCE5DB] bg-white p-5">
        <div className="flex items-center gap-2">
          <CalendarDays size={20} className="text-[#54765B]" />
          <h2 className="font-semibold text-[#263C32]">
            Simulation Configuration
          </h2>
        </div>

        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-2 block text-sm font-medium text-gray-600">
              Select Reference Date
            </label>
            <input
              type="date"
              value={referenceDate}
              min="2022-10-01"
              max="2026-08-21"
              onChange={(e) => setReferenceDate(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm outline-none focus:border-[#54765B]"
            />
            <p className="mt-2 text-xs leading-5 text-gray-500">
              A complete current and previous six-month comparison is available
              from October 2022 onward. Dataset coverage: 22 November 2021 – 21
              August 2026.
            </p>
          </div>

          <button
            onClick={handleRunSimulation}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-lg bg-[#34533D] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#263C32] disabled:opacity-60"
          >
            <RefreshCw size={16} />
            {loading ? 'Analysing...' : 'Run Simulation'}
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-lg bg-[#F1F5EF] p-3 text-xs leading-5 text-[#536B57]">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <p>
            The simulation analyses a rolling 6-month window ending in the
            selected reference month. Only complaints within these six months
            are included. Monthly aggregation is used, so the complete selected
            month is included. This is historical analysis, not live monitoring.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="space-y-5">
        <div>
          <p className="text-sm font-medium uppercase tracking-wide text-[#65816A]">
            Comparative intelligence
          </p>
          <h2 className="mt-1 text-xl font-semibold text-[#263C32]">
            Current vs previous six-month period
          </h2>
          <p className="mt-1 text-sm leading-6 text-gray-500">
            The windows are consecutive and do not overlap. Changes describe
            recorded historical activity; an increase or decrease is not, by
            itself, a success or failure.
          </p>
        </div>

        {comparisonError && (
          <div className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-red-700">{comparisonError}</p>
            <button
              onClick={() => setComparisonRetry((value) => value + 1)}
              className="w-fit rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              Retry comparison
            </button>
          </div>
        )}

        {comparisonIsLoading && !comparisonError ? (
          <div className="rounded-xl border border-[#E1E8DF] bg-white p-8 text-center text-sm text-gray-500">
            <RefreshCw size={17} className="mr-2 inline animate-spin" />
            Loading six-month comparison...
          </div>
        ) : comparison && !comparisonError ? (
          <>
            <div className="grid gap-3 rounded-xl border border-[#DCE5DB] bg-white p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-[#65816A]">
                  Current window
                </p>
                <p className="mt-1 font-semibold text-[#263C32]">
                  {formatMonth(comparison.currentWindow.startMonth)} – {formatMonth(comparison.currentWindow.endMonth)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-[#65816A]">
                  Previous window
                </p>
                <p className="mt-1 font-semibold text-[#263C32]">
                  {formatMonth(comparison.previousWindow.startMonth)} – {formatMonth(comparison.previousWindow.endMonth)}
                </p>
              </div>
              <p className="text-xs leading-5 text-gray-500 sm:col-span-2">
                Monthly aggregated data; the selected reference month is included
                in full. Available historical data: 22 November 2021 – 21 August
                2026.
              </p>
            </div>

            <div>
              <div className="mb-3">
                <h3 className="font-semibold text-[#263C32]">Period summary</h3>
                <p className="mt-1 text-xs text-gray-500">
                  Percentage changes are relative to the previous window.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {Object.entries(comparison.metrics).map(([key, metric]) => (
                  <article key={key} className="rounded-xl border border-[#E1E8DF] bg-white p-4">
                    <p className="text-xs leading-5 text-gray-500">{metric.label}</p>
                    <p className="mt-2 text-lg font-semibold text-[#263C32]">
                      {formatMetricValue(metric.current, key)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-gray-500">
                        Previous: {formatMetricValue(metric.previous, key)}
                      </span>
                      <span className="font-semibold text-[#426349]">
                        {metric.percentageChange === null
                          ? metric.changeLabel
                          : `${metric.percentageChange > 0 ? '+' : ''}${metric.percentageChange.toFixed(1)}%`}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-gray-400">
                      Difference: {metric.absoluteDifference > 0 ? '+' : ''}
                      {formatMetricValue(metric.absoluteDifference, key)}
                    </p>
                  </article>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-[#E1E8DF] bg-white p-5">
              <h3 className="font-semibold text-[#263C32]">
                Monthly complaint comparison
              </h3>
              <p className="mt-1 text-xs text-gray-500">
                The previous six months are followed by the current six months;
                the periods do not overlap.
              </p>
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={comparisonChartData} margin={{ left: 4, right: 12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" tick={{ fontSize: 10 }} interval={0} />
                    <YAxis tick={{ fontSize: 10 }} tickFormatter={formatNumber} />
                    <Tooltip
                      labelFormatter={(label) => label}
                      formatter={(value, name) => [formatNumber(value), name]}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="previousComplaints"
                      name="Previous window"
                      stroke="#A8B99A"
                      strokeWidth={2}
                      connectNulls={false}
                      dot={{ r: 2 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="currentComplaints"
                      name="Current window"
                      stroke="#174D3A"
                      strokeWidth={2}
                      connectNulls={false}
                      dot={{ r: 2 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div>
              <div className="mb-3">
                <h3 className="font-semibold text-[#263C32]">Ward–Category pattern changes</h3>
                <p className="mt-1 text-xs text-gray-500">
                  A pattern is matched by its exact Ward Name and Category pair.
                  “Inactive” means no complaints were recorded in the current
                  window; it does not mean resolved.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ['Newly active', comparison.patternCounts.newlyActive, 'Active now, with no records in the previous window.'],
                  ['Continued', comparison.patternCounts.continued, 'Recorded activity in both windows.'],
                  ['Inactive in current window', comparison.patternCounts.inactive, 'Active previously, with no current-window records.'],
                  ['Increased', comparison.patternCounts.increased, 'Continued patterns with more complaints now.'],
                  ['Decreased', comparison.patternCounts.decreased, 'Continued patterns with fewer complaints now.'],
                  ['Unchanged', comparison.patternCounts.unchanged, 'Continued patterns with equal complaint counts.']
                ].map(([label, count, description]) => (
                  <article key={label} className="rounded-xl border border-[#E1E8DF] bg-white p-4">
                    <p className="text-xs text-gray-500">{label}</p>
                    <p className="mt-1 text-2xl font-semibold text-[#263C32]">{formatNumber(count)}</p>
                    <p className="mt-1 text-xs leading-5 text-gray-500">{description}</p>
                  </article>
                ))}
              </div>
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              {[
                ['Largest increases', comparison.topIncreases, 'increased', true],
                ['Largest decreases', comparison.topDecreases, 'decreased', false]
              ].map(([title, patterns, type, isIncrease]) => (
                <article key={title} className="rounded-xl border border-[#E1E8DF] bg-white p-5">
                  <h3 className="font-semibold text-[#263C32]">{title}</h3>
                  <p className="mt-1 text-xs text-gray-500">
                    Continued patterns ranked by absolute complaint difference.
                  </p>
                  {patterns.length ? (
                    <div className="mt-4 space-y-3">
                      {patterns.slice(0, 5).map((pattern) => (
                        <div
                          key={`${pattern.ward}|${pattern.category}`}
                          className="flex items-start justify-between gap-3 border-t border-[#EEF0EA] pt-3 first:border-0 first:pt-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#263C32]">{pattern.ward}</p>
                            <p className="truncate text-xs text-gray-500">{pattern.category}</p>
                            <p className="mt-1 text-[11px] text-gray-400">
                              {formatNumber(pattern.previousComplaints)} → {formatNumber(pattern.currentComplaints)}
                            </p>
                          </div>
                          <span className={`shrink-0 text-sm font-semibold ${isIncrease ? 'text-[#426349]' : 'text-[#8A5E43]'}`}>
                            {isIncrease ? '+' : ''}{formatNumber(pattern.absoluteDifference)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 rounded-lg bg-[#F7F8F3] p-4 text-sm text-gray-500">
                      No {type} continued patterns in these windows.
                    </p>
                  )}
                </article>
              ))}
            </div>

            <div className="overflow-hidden rounded-xl border border-[#E1E8DF] bg-white">
              <div className="border-b border-[#E1E8DF] p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h3 className="font-semibold text-[#263C32]">Pattern change explorer</h3>
                    <p className="mt-1 text-xs text-gray-500">
                      {comparisonIsLoading
                        ? 'Updating matching patterns...'
                        : `${formatNumber(comparison.totalRecords)} patterns match the selected filters.`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <Filter size={14} /> Filters apply to both Ward and Category.
                  </div>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <input
                    value={comparisonWard}
                    onChange={handleComparisonFilterChange(setComparisonWard)}
                    placeholder="Filter ward"
                    aria-label="Filter by ward"
                    className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-[#54765B]"
                  />
                  <input
                    value={comparisonCategory}
                    onChange={handleComparisonFilterChange(setComparisonCategory)}
                    placeholder="Filter category"
                    aria-label="Filter by category"
                    className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-[#54765B]"
                  />
                  <select
                    value={classification}
                    onChange={handleComparisonFilterChange(setClassification)}
                    aria-label="Filter by classification"
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#54765B]"
                  >
                    <option value="">All classifications</option>
                    {Object.entries(CLASSIFICATION_LABELS).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <select
                      value={sortBy}
                      onChange={(event) => {
                        setSortBy(event.target.value)
                        setComparisonPage(1)
                      }}
                      aria-label="Sort pattern changes by"
                      className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-2 py-2.5 text-sm outline-none focus:border-[#54765B]"
                    >
                      <option value="absoluteDifference">Difference</option>
                      <option value="percentageChange">Percent change</option>
                    </select>
                    <button
                      onClick={() => {
                        setSortOrder((order) => order === 'desc' ? 'asc' : 'desc')
                        setComparisonPage(1)
                      }}
                      className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-[#34533D] hover:bg-[#F1F5EF]"
                    >
                      {sortOrder === 'desc' ? 'Descending' : 'Ascending'}
                    </button>
                  </div>
                </div>
                {(comparisonWard || comparisonCategory || classification) && (
                  <button
                    onClick={resetComparisonFilters}
                    className="mt-3 text-xs font-medium text-[#54765B] hover:underline"
                  >
                    Clear filters
                  </button>
                )}
              </div>

              {comparisonError ? (
                <p className="p-8 text-center text-sm text-red-700">{comparisonError}</p>
              ) : !comparison ? (
                <div className="p-8 text-center text-sm text-gray-500">
                  <RefreshCw size={16} className="mr-2 inline animate-spin" />
                  Loading matching patterns...
                </div>
              ) : comparison.patterns.length === 0 ? (
                <div className="p-10 text-center">
                  <p className="text-sm font-medium text-[#46564A]">No matching patterns found.</p>
                  <p className="mt-1 text-xs text-gray-500">Adjust or clear the selected filters.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1050px] text-left text-sm">
                    <thead className="bg-[#F1F5EF] text-[11px] uppercase tracking-wide text-[#526B57]">
                      <tr>
                        <th className="p-3">Ward</th>
                        <th className="p-3">Category</th>
                        <th className="p-3">Previous</th>
                        <th className="p-3">Current</th>
                        <th className="p-3">Difference</th>
                        <th className="p-3">Change</th>
                        <th className="p-3">Classification</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comparison.patterns.map((pattern) => (
                        <tr
                          key={`${pattern.ward}|${pattern.category}`}
                          className="border-t border-gray-100 hover:bg-[#F8FAF7]"
                        >
                          <td className="p-3 font-medium text-gray-700">{pattern.ward}</td>
                          <td className="p-3 text-gray-600">{pattern.category}</td>
                          <td className="p-3 text-gray-600">{formatNumber(pattern.previousComplaints)}</td>
                          <td className="p-3 text-gray-600">{formatNumber(pattern.currentComplaints)}</td>
                          <td className={`p-3 font-semibold ${pattern.absoluteDifference > 0 ? 'text-[#426349]' : pattern.absoluteDifference < 0 ? 'text-[#8A5E43]' : 'text-gray-600'}`}>
                            {pattern.absoluteDifference > 0 ? '+' : ''}{formatNumber(pattern.absoluteDifference)}
                          </td>
                          <td className="p-3 text-gray-600">
                            {pattern.percentageChange === null
                              ? pattern.changeLabel
                              : `${pattern.percentageChange > 0 ? '+' : ''}${pattern.percentageChange.toFixed(1)}%`}
                          </td>
                          <td className="p-3">
                            <span className="rounded-full bg-[#EDF2E9] px-2.5 py-1 text-xs font-medium text-[#34533D]">
                              {pattern.status === 'continued'
                                ? `Continued · ${CLASSIFICATION_LABELS[pattern.classification]}`
                                : CLASSIFICATION_LABELS[pattern.classification]}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex flex-col gap-3 border-t border-[#E1E8DF] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-gray-500">
                  Page {comparisonPage} of {Math.max(comparison.totalPages || 1, 1)} · {COMPARISON_PAGE_SIZE} records per page
                </p>
                <div className="flex gap-2">
                  <button
                    disabled={comparisonPage <= 1 || comparisonIsLoading}
                    onClick={() => setComparisonPage((current) => Math.max(1, current - 1))}
                    className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-[#34533D] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft size={15} /> Previous
                  </button>
                  <button
                    disabled={comparisonPage >= (comparison.totalPages || 1) || comparisonIsLoading}
                    onClick={() => setComparisonPage((current) => current + 1)}
                    className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-2 text-xs font-medium text-[#34533D] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </div>
          </>
        ) : null}
      </section>

      {loading && (
        <div className="rounded-xl border border-[#E1E8DF] bg-white p-10 text-center text-sm text-gray-500">
          Analysing historical grievance patterns...
        </div>
      )}

      {!loading && simulation && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-gray-500">Six-Month Analysis Window</p>
              <p className="mt-1 font-semibold text-[#263C32]">
                {new Date(`${simulation.windowStartMonth}-01T00:00:00`).toLocaleDateString(
                  'en-IN',
                  { month: 'long', year: 'numeric' }
                )}
                {' – '}
                {new Date(`${simulation.windowEndMonth}-01T00:00:00`).toLocaleDateString(
                  'en-IN',
                  { month: 'long', year: 'numeric' }
                )}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Reference date: {simulation.referenceDate || analysisDate}
              </p>
            </div>
            <span className="rounded-full bg-[#E8F0E7] px-3 py-1.5 text-xs font-semibold text-[#426349]">
              Historical simulation
            </span>
          </div>

          {/* Statistics */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Total Complaints" value={simulation.stats.totalComplaints} subtitle="Complaints within the six-month window" icon={Activity} />
            <StatCard title="Ward–Category Patterns" value={simulation.stats.activePatterns} subtitle="Patterns with recorded activity" icon={Layers} />
            <StatCard title="Wards Covered" value={simulation.stats.wardCount} subtitle="Unique wards" icon={MapPin} />
            <StatCard title="Categories" value={simulation.stats.categoryCount} subtitle="Unique grievance categories" icon={TrendingUp} />
          </div>

          {/* Monthly trend */}
          <div className="rounded-xl border border-[#E1E8DF] bg-white p-5">
            <h2 className="font-semibold text-[#263C32]">Monthly Complaint Trend</h2>
            <p className="mt-1 text-xs text-gray-500">
              Monthly complaint volume across the selected six-month window
            </p>

            <div className="mt-5 h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={simulation.monthlyTrend}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(value) => formatNumber(value)} />
                  <Line type="monotone" dataKey="complaints" name="Complaints" stroke="#54765B" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Top wards and categories */}
          <div className="grid gap-5 xl:grid-cols-2">
            <div className="rounded-xl border border-[#E1E8DF] bg-white p-5">
              <h2 className="font-semibold text-[#263C32]">Top 10 Wards</h2>
              <p className="mt-1 text-xs text-gray-500">Wards with the highest complaint volume</p>
              <div className="mt-5 h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={simulation.topWards} layout="vertical" margin={{ left: 20, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10 }} />
                    <YAxis type="category" dataKey="ward" width={125} tick={{ fontSize: 10 }} />
                    <Tooltip formatter={(value) => formatNumber(value)} />
                    <Bar dataKey="complaints" name="Complaints" fill="#54765B" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-[#E1E8DF] bg-white p-5">
              <h2 className="font-semibold text-[#263C32]">Top 10 Categories</h2>
              <p className="mt-1 text-xs text-gray-500">Categories with the highest complaint volume</p>
              <div className="mt-5 h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={simulation.topCategories} layout="vertical" margin={{ left: 15, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10 }} />
                    <YAxis type="category" dataKey="category" width={145} tick={{ fontSize: 9 }} />
                    <Tooltip formatter={(value) => formatNumber(value)} />
                    <Bar dataKey="complaints" name="Complaints" fill="#8A9C70" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Recurrence patterns */}
          <div className="rounded-xl border border-[#E1E8DF] bg-white p-5">
            <h2 className="font-semibold text-[#263C32]">Recurrence Pattern Explorer</h2>
            <p className="mt-1 text-xs text-gray-500">
              Explore Ward–Category patterns within the selected period
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <input type="text" placeholder="Search ward..." value={searchWard} onChange={(e) => setSearchWard(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-[#54765B]" />
              <input type="text" placeholder="Search category..." value={searchCategory} onChange={(e) => setSearchCategory(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-[#54765B]" />
            </div>

            <p className="mt-4 text-xs text-gray-500">
              Showing {formatNumber(filteredPatterns.length)} of {formatNumber(simulation.patterns.length)} patterns
            </p>

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-[#F1F5EF] text-xs text-[#526B57]">
                  <tr>
                    <th className="p-3">Ward</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Total Complaints</th>
                    <th className="p-3">Active Months</th>
                    <th className="p-3">Active Runs</th>
                    <th className="p-3">Longest Consecutive Months</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPatterns.slice(0, 100).map((pattern) => (
                    <tr key={`${pattern.ward}-${pattern.category}`} className="border-b border-gray-100 hover:bg-[#F8FAF7]">
                      <td className="p-3 font-medium text-gray-700">{pattern.ward}</td>
                      <td className="p-3 text-gray-600">{pattern.category}</td>
                      <td className="p-3 font-semibold text-[#34533D]">{formatNumber(pattern.totalComplaints)}</td>
                      <td className="p-3">{pattern.activeMonths}</td>
                      <td className="p-3">{pattern.activeRuns}</td>
                      <td className="p-3">{pattern.longestConsecutiveMonths}</td>
                    </tr>
                  ))}

                  {filteredPatterns.length === 0 && (
                    <tr>
                      <td colSpan="6" className="p-8 text-center text-gray-500">
                        No matching patterns found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {filteredPatterns.length > 100 && (
              <p className="mt-3 text-xs text-gray-500">
                Displaying the first 100 matching patterns. Use the search fields to narrow your results.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default SimulationPage