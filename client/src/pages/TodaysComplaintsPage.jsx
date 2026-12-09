import { useEffect, useRef, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import {
  AlertCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileText,
  RefreshCw,
  Search,
  Siren
} from 'lucide-react'
import {
  getComplaintDetails,
  getDailyComplaints
} from '../services/backendApi'

const DATA_START = '2021-11-22'
const DATA_THROUGH = '2026-08-21'
const INITIAL_DATE = DATA_THROUGH
const PAGE_SIZE = 20
const DEFAULT_ANALYSIS_MONTHS = 6
const MIN_ANALYSIS_MONTHS = 1
const MAX_ANALYSIS_MONTHS = 24

const RECURRENCE_METRICS = [
  {
    key: 'Total Complaints',
    description: 'Total complaints recorded for this Ward–Category combination.'
  },
  {
    key: 'Active Months',
    description: 'Number of months with at least one complaint.'
  },
  {
    key: 'Observed Span Months',
    description: 'Months from the first active month through the last active month.'
  },
  {
    key: 'Active Ratio',
    description: 'Share of active months within this pattern’s observed span.'
  },
  {
    key: 'Active Runs',
    description: 'Separate consecutive sequences of active months.'
  },
  {
    key: 'Longest Consecutive Months',
    description: 'Length of the longest uninterrupted sequence of active months.'
  },
  {
    key: 'Maximum Monthly Complaints',
    description: 'Highest complaint count recorded in a single month.'
  },
  {
    key: 'Average Complaints per Active Month',
    description: 'Average complaint count across months with activity.'
  },
  {
    key: 'Full Period Active Ratio',
    description: 'Share of months with activity across the full dataset period.'
  },
  {
    key: 'Cluster',
    description: 'Existing cluster identifier; it is not a severity ranking.'
  }
]

const formatNumber = (value) =>
  new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value ?? 0)

const formatMonth = (month) => {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(Date.UTC(year, monthNumber - 1, 1)).toLocaleDateString('en-IN', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  })
}

function addMonths(month, amount) {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(Date.UTC(year, monthNumber - 1 + amount, 1))
    .toISOString()
    .slice(0, 7)
}

function getAnalysisStartMonth(date, months) {
  return addMonths(date.slice(0, 7), -(months - 1))
}

function useDebouncedValue(value, delay = 350) {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debouncedValue
}

function Stat({
  label,
  value,
  icon: Icon,
  className = '',
  tone = 'green',
  valueClassName = ''
}) {
  const tones = {
    green: 'border-emerald-200 bg-emerald-50/90 text-emerald-800',
    blue: 'border-blue-200 bg-blue-50/90 text-blue-800',
    amber: 'border-amber-200 bg-amber-50/90 text-amber-800',
    teal: 'border-teal-200 bg-teal-50/90 text-teal-800'
  }

  return (
    <div className={`rounded-xl border p-5 shadow-sm transition-shadow hover:shadow-md ${tones[tone]} ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-lg font-medium text-slate-700">{label}</p>
        <Icon size={18} className="shrink-0" />
      </div>
      <p className={`mt-3 text-5xl font-bold tracking-tight text-slate-900 ${valueClassName}`}>{formatNumber(value)}</p>
    </div>
  )
}

function formatMetric(value, key) {
  if (value === null || value === undefined || value === '') return 'Not available'
  if (key === 'Active Ratio' || key === 'Full Period Active Ratio') {
    return `${formatNumber(value * 100)}%`
  }
  return formatNumber(value)
}

function isHighRecurrence(classification, totalComplaints) {
  return classification === 'Recurring' && totalComplaints > 300
}

function getClassificationLabel(classification, totalComplaints) {
  if (isHighRecurrence(classification, totalComplaints)) return 'High recurrence'
  return classification || 'Not available'
}

function getClassificationClass(classification, totalComplaints) {
  if (isHighRecurrence(classification, totalComplaints)) {
    return 'bg-red-100 text-red-800'
  }
  if (classification === 'Recurring') return 'bg-orange-100 text-orange-800'
  if (classification === 'Historical Match') return 'bg-emerald-100 text-emerald-800'
  if (classification === 'New Pattern') return 'bg-blue-100 text-blue-800'
  return 'bg-[#F1F3F0] text-[#59635B]'
}

function getClassificationExplanation(analysis) {
  if (!analysis) return ''
  if (analysis.classification === 'Recurring') {
    return `Both requirements are met: at least ${analysis.minComplaints || 10} complaints and at least ${analysis.minActiveMonths || 3} active months.`
  }

  const unmet = []
  if (!analysis.complaintCountMet) {
    unmet.push(`complaint count ${formatNumber(analysis.totalComplaints)} / 10`)
  }
  if (!analysis.activeMonthsMet) {
    unmet.push(`active months ${formatNumber(analysis.activeMonths)} / 3`)
  }
  if (analysis.classification === 'Historical Match') {
    return `Earlier matching complaints exist (${formatNumber(analysis.priorComplaints)} before the selected date), but the recurrence requirements are not both met: ${unmet.join(' and ')}.`
  }
  return `No matching complaint records exist before the selected date within the available analysis period. The selected date’s records are included; the recurrence requirements are not both met: ${unmet.join(' and ')}.`
}

function TodaysComplaintsPage() {
  const [selectedDate, setSelectedDate] = useState(INITIAL_DATE)
  const [analysisMonths, setAnalysisMonths] = useState(DEFAULT_ANALYSIS_MONTHS)
  const [search, setSearch] = useState('')
  const [ward, setWard] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [sortBy, setSortBy] = useState('complaintId')
  const [order, setOrder] = useState('desc')
  const [page, setPage] = useState(1)
  const [retry, setRetry] = useState(0)
  const [dailyData, setDailyData] = useState(null)
  const [dailyLoading, setDailyLoading] = useState(true)
  const [dailyError, setDailyError] = useState('')
  const [selectedComplaintId, setSelectedComplaintId] = useState('')
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState('')
  const detailPanelRef = useRef(null)

  const debouncedSearch = useDebouncedValue(search)
  const debouncedWard = useDebouncedValue(ward)
  const filtersPending = search !== debouncedSearch || ward !== debouncedWard

  useEffect(() => {
    if (filtersPending) return undefined

    const controller = new AbortController()
    let active = true

    async function loadDailyComplaints() {
      setDailyLoading(true)
      setDailyError('')
      try {
        const response = await getDailyComplaints({
          date: selectedDate,
          page,
          limit: PAGE_SIZE,
          search: debouncedSearch,
          ward: debouncedWard,
          category,
          status,
          sortBy,
          order,
          months: analysisMonths,
          signal: controller.signal
        })
        if (active) setDailyData(response)
      } catch (error) {
        if (active && error.name !== 'AbortError') {
          setDailyError(error.message || 'Unable to load historical complaints.')
        }
      } finally {
        if (active) setDailyLoading(false)
      }
    }

    loadDailyComplaints()
    return () => {
      active = false
      controller.abort()
    }
  }, [
    selectedDate,
    page,
    debouncedSearch,
    debouncedWard,
    category,
    status,
    sortBy,
    order,
    analysisMonths,
    filtersPending,
    retry
  ])

  useEffect(() => {
    if (!selectedComplaintId) return undefined

    const controller = new AbortController()
    let active = true

    async function loadComplaintDetails() {
      setDetailLoading(true)
      setDetailError('')
      setDetail(null)
      try {
        const response = await getComplaintDetails(
          selectedComplaintId,
          selectedDate,
          { months: analysisMonths, signal: controller.signal }
        )
        if (active) setDetail(response)
      } catch (error) {
        if (active && error.name !== 'AbortError') {
          setDetailError(error.message || 'Unable to load complaint details.')
        }
      } finally {
        if (active) setDetailLoading(false)
      }
    }

    loadComplaintDetails()
    return () => {
      active = false
      controller.abort()
    }
  }, [selectedComplaintId, selectedDate, analysisMonths])

  useEffect(() => {
    if (selectedComplaintId) {
      detailPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [selectedComplaintId])

  const clearSelection = () => {
    setSelectedComplaintId('')
    setDetail(null)
    setDetailError('')
  }

  const updateDate = (event) => {
    setSelectedDate(event.target.value)
    setPage(1)
    setCategory('')
    setStatus('')
    clearSelection()
  }

  const updateAnalysisMonths = (event) => {
    setAnalysisMonths(Number(event.target.value))
  }

  const updateSearch = (event) => {
    setSearch(event.target.value)
    setPage(1)
    clearSelection()
  }

  const updateWard = (event) => {
    setWard(event.target.value)
    setPage(1)
    clearSelection()
  }

  const updateCategory = (event) => {
    setCategory(event.target.value)
    setPage(1)
    clearSelection()
  }

  const updateStatus = (event) => {
    setStatus(event.target.value)
    setPage(1)
    clearSelection()
  }

  const updateSortBy = (event) => {
    setSortBy(event.target.value)
    setPage(1)
    clearSelection()
  }

  const updateOrder = (event) => {
    setOrder(event.target.value)
    setPage(1)
    clearSelection()
  }

  const resetFilters = () => {
    setSearch('')
    setWard('')
    setCategory('')
    setStatus('')
    setSortBy('complaintId')
    setOrder('desc')
    setPage(1)
    clearSelection()
  }

  const totalPages = Math.max(dailyData?.totalPages || 0, 1)

  return (
    <div className="today-page-backdrop mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
        <h1 className="text-4xl font-extrabold text-[#263C32] sm:text-5xl">
            Today&apos;s Complaints
          </h1>
        </div>
        <label className="w-full sm:w-72">
          <input
            type="date"
            aria-label="Complaint date"
            min={DATA_START}
            max={DATA_THROUGH}
            value={selectedDate}
            onChange={updateDate}
            className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-lg font-semibold text-slate-800 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
          />
        </label>
      </header>

      <section className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm text-slate-700">
        <p>
          <span className="font-semibold text-blue-900">Historical records:</span>{' '}
          {DATA_START} – {DATA_THROUGH}. Recurrence is repeated Ward–Category activity,
          not necessarily the same incident; this date-based analysis is separate from Simulation.
        </p>
      </section>

      <div className={`grid items-stretch gap-4 ${dailyData ? 'lg:grid-cols-5' : 'lg:grid-cols-1'}`}>
        {dailyData && (
          <Stat
            label="Complaints on selected date"
            value={dailyData.summary.totalComplaints}
            icon={FileText}
            tone="blue"
            valueClassName="text-6xl"
            className="flex h-full min-h-40 flex-col justify-center lg:col-span-2 sm:p-6"
          />
        )}
        <section className={`w-full rounded-xl border border-amber-200 bg-amber-50/90 p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5 ${dailyData ? 'lg:col-span-3' : ''}`}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[#263C32]">
                Recurrence Analysis Period
              </h2>
              <p className="mt-1 text-sm text-gray-600">
                {formatMonth(getAnalysisStartMonth(selectedDate, analysisMonths))} –{' '}
                {formatMonth(selectedDate.slice(0, 7))}
                {' '}({analysisMonths} month{analysisMonths === 1 ? '' : 's'}; selected
                date included)
              </p>
            </div>
            <output
              htmlFor="recurrence-period"
              className="rounded-md bg-amber-100 px-2.5 py-1 text-lg font-bold text-amber-900"
            >
              {analysisMonths} months
            </output>
          </div>
          <div className="mt-4 w-full">
            <label
              htmlFor="recurrence-period"
              className="block text-sm font-medium text-slate-700"
            >
              Analysis period
            </label>
            <input
              id="recurrence-period"
              type="range"
              min={MIN_ANALYSIS_MONTHS}
              max={MAX_ANALYSIS_MONTHS}
              step="1"
              value={analysisMonths}
              onChange={updateAnalysisMonths}
              className="mt-2 w-full cursor-pointer accent-amber-700"
            />
            <div className="flex justify-between text-xs text-gray-500">
              <span>{MIN_ANALYSIS_MONTHS} month</span>
              <span>{MAX_ANALYSIS_MONTHS} months</span>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-slate-600">
            Recurring: at least 10 complaints across 3 active months. Selected-date records are included; later records are excluded.
          </p>
          {analysisMonths < 3 && (
            <p role="status" className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              This period is too short to meet the three-active-month requirement.
              No pattern can qualify as Recurring.
            </p>
          )}
          {dailyData?.analysisPeriod && !dailyData.analysisPeriod.fullWindowAvailable && (
            <p role="status" className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              Dataset coverage begins on {DATA_START}. Months before{' '}
              {formatMonth(DATA_START.slice(0, 7))} are unavailable and are not
              treated as zero-complaint months.
            </p>
          )}
          {dailyData?.analysisPeriod?.includesPartialStartMonth && (
            <p className="mt-2 text-xs text-gray-600">
              November 2021 is a partial month; records begin on 22 November.
            </p>
          )}
        </section>
      </div>

      {dailyError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-center gap-2">
            <AlertCircle size={18} />
            {dailyError}
          </span>
          <button
            type="button"
            onClick={() => setRetry((value) => value + 1)}
            className="inline-flex items-center gap-2 self-start rounded-lg border border-red-300 px-3 py-2 font-semibold hover:bg-red-100 sm:self-auto"
          >
            <RefreshCw size={15} />
            Retry
          </button>
        </div>
      )}

      {dailyData && (
        <>
          <section
            aria-label="Daily complaint summary"
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            <Stat
              label="Resolved"
              value={dailyData.statusSummary.resolved}
              icon={RefreshCw}
              tone="green"
              className="min-h-32"
            />
            <Stat
              label="Pending"
              value={dailyData.statusSummary.pending}
              icon={Clock}
              tone="amber"
              className="min-h-32"
            />
            <Stat
              label="In progress"
              value={dailyData.statusSummary.inProgress}
              icon={Clock}
              tone="blue"
              className="min-h-32"
            />
            <Stat
              label="Recurring complaints"
              value={dailyData.summary.recurringComplaints}
              icon={RefreshCw}
              tone="teal"
              className="min-h-32"
            />
          </section>

          <section className="overflow-hidden rounded-xl border border-[#E1E8DF] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#E1E8DF] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div>
                <h2 className="text-lg font-semibold text-[#263C32]">
                  Complaint records
                </h2>
                <p className="text-xs text-gray-500">
                  Classification uses the selected rolling period and exact
                  Ward–Category values. Select the eye icon for the monthly trend.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {dailyLoading && !filtersPending && (
                  <span className="text-sm text-gray-500" aria-live="polite">
                    Loading records…
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setFiltersOpen((open) => !open)}
                  aria-expanded={filtersOpen}
                  aria-controls="complaint-search-panel"
                  className="inline-flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-900 shadow-sm transition-colors hover:bg-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  <Search size={17} />
                  <span>Find a complaint</span>
                  <ChevronDown
                    size={16}
                    className={`transition-transform ${filtersOpen ? 'rotate-180' : ''}`}
                  />
                </button>
              </div>
            </div>

            {filtersOpen && (
              <div
                id="complaint-search-panel"
                className="border-b border-[#E1E8DF] bg-slate-50 p-4 sm:p-5"
              >
                {filtersPending && (
                  <p className="mb-3 text-xs text-gray-500" aria-live="polite">
                    Applying search…
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="relative block text-sm">
                <span className="mb-1 block font-medium text-gray-700">Search</span>
                <Search
                  size={16}
                  className="absolute left-3 top-[2.4rem] text-gray-400"
                />
                <input
                  type="search"
                  value={search}
                  onChange={updateSearch}
                  placeholder="Complaint ID, ward, category…"
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                />
              </label>

              <label className="block text-sm">
                <span className="mb-1 block font-medium text-gray-700">Ward contains</span>
                <input
                  type="search"
                  value={ward}
                  onChange={updateWard}
                  placeholder="Enter ward name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                />
              </label>

              <label className="block text-sm">
                <span className="mb-1 block font-medium text-gray-700">Category</span>
                <select
                  value={category}
                  onChange={updateCategory}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="">All categories</option>
                  {dailyData.categories.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </label>

              <label className="block text-sm">
                <span className="mb-1 block font-medium text-gray-700">Status</span>
                <select
                  value={status}
                  onChange={updateStatus}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="">All recorded statuses</option>
                  {dailyData.statusCounts.map((item) => (
                    <option
                      key={item.value || '__not_recorded__'}
                      value={item.value || '__not_recorded__'}
                    >
                      {item.label} ({formatNumber(item.count)})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm">
                <span className="mb-1 block font-medium text-gray-700">Sort by</span>
                <select
                  value={sortBy}
                  onChange={updateSortBy}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="complaintId">Complaint ID</option>
                  <option value="date">Complaint date and time</option>
                </select>
              </label>

              <label className="block text-sm">
                <span className="mb-1 block font-medium text-gray-700">Order</span>
                <select
                  value={order}
                  onChange={updateOrder}
                  className="w-full rounded-lg border border-[#CBD7CC] bg-white px-3 py-2 outline-none focus:border-[#54765B] focus:ring-2 focus:ring-[#54765B]/20"
                >
                  <option value="desc">Descending</option>
                  <option value="asc">Ascending</option>
                </select>
              </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF1EC] pt-3">
                  <p className="text-sm text-gray-600" aria-live="polite">
                    Showing {formatNumber(dailyData.totalRecords)} filtered records
                    from {formatNumber(dailyData.summary.totalComplaints)} complaints
                    on {selectedDate}.
                  </p>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-lg px-3 py-2 text-sm font-semibold text-blue-800 transition-colors hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  >
                    Clear filters
                  </button>
                </div>
              </div>
            )}

            {dailyLoading && !dailyData.records.length ? (
              <div className="p-8 text-center text-sm text-gray-500">
                Loading historical complaints…
              </div>
            ) : dailyData.records.length === 0 ? (
              <div className="p-8 text-center">
                <p className="font-semibold text-[#263C32]">
                  {dailyData.summary.totalComplaints === 0
                    ? 'No complaints were recorded on this date.'
                    : 'No records match the selected filters.'}
                </p>
                <p className="mt-1 text-sm text-gray-500">
                  Try another date or clear some filters.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-[900px] w-full text-left text-sm">
                  <thead className="bg-[#F5F7F3] text-xs uppercase tracking-wide text-gray-600">
                    <tr>
                      <th className="px-4 py-3">Complaint ID / date</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Ward / zone</th>
                      <th className="px-4 py-3">Mode</th>
                      <th className="px-4 py-3">Recorded status</th>
                      <th className="px-4 py-3 text-center">Recurrence</th>
                      <th className="px-4 py-3"><span className="sr-only">Details</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF1EC]">
                    {dailyData.records.map((record) => (
                      <tr
                        key={`${record.complaintId}-${record.grievanceDate}`}
                        className="align-top hover:bg-[#FAFBF9]"
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#263C32]">{record.complaintId || 'Not recorded'}</p>
                          <p className="mt-1 text-xs text-gray-500">{record.grievanceDate || 'Not recorded'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-800">{record.category || 'Not recorded'}</p>
                          <p className="mt-1 text-xs text-gray-500">{record.subCategory || 'No subcategory recorded'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-800">{record.wardName || 'Not recorded'}</p>
                          <p className="mt-1 text-xs text-gray-500">{record.zoneName || 'No zone recorded'}</p>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{record.grievanceMode || 'Not recorded'}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-[#F0F5EF] px-2.5 py-1 text-xs font-medium text-[#344C39]">
                            {record.status || 'Not recorded'}
                          </span>
                        </td>
                        <td className="px-4 py-3 align-middle text-center">
                          <span
                            title={`${formatNumber(record.recurrenceAnalysis?.totalComplaints)} complaints across ${formatNumber(record.recurrenceAnalysis?.activeMonths)} active month(s) in this period${isHighRecurrence(record.recurrenceAnalysis?.classification, record.recurrenceAnalysis?.totalComplaints) ? '; high recurrence: more than 300 complaints' : ''}`}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${getClassificationClass(record.recurrenceAnalysis?.classification, record.recurrenceAnalysis?.totalComplaints)}`}
                          >
                            {isHighRecurrence(record.recurrenceAnalysis?.classification, record.recurrenceAnalysis?.totalComplaints) && (
                              <Siren size={13} aria-hidden="true" />
                            )}
                            {getClassificationLabel(record.recurrenceAnalysis?.classification, record.recurrenceAnalysis?.totalComplaints)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedComplaintId(record.complaintId)}
                            className="inline-flex items-center justify-center rounded-lg border border-[#CBD7CC] p-2 text-[#344C39] hover:bg-[#F0F5EF]"
                            aria-label={`View details for complaint ${record.complaintId}`}
                            title="View complaint details"
                          >
                            <Eye size={16} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-[#E1E8DF] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-gray-600">
                Page {dailyData.currentPage} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={page <= 1 || dailyLoading}
                  onClick={() => {
                    setPage((value) => Math.max(1, value - 1))
                    clearSelection()
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeft size={16} />
                  Previous
                </button>
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={page >= totalPages || dailyLoading}
                  onClick={() => {
                    setPage((value) => value + 1)
                    clearSelection()
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </section>
        </>
      )}

      {selectedComplaintId && (
        <section
          ref={detailPanelRef}
          className="scroll-mt-4 rounded-xl border border-[#D4E1D2] bg-white p-4 sm:p-6"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-[#54765B]">Complaint detail</p>
              <h2 className="mt-1 text-xl font-bold text-[#263C32]">
                {detail?.complaint?.complaintId || selectedComplaintId}
              </h2>
            </div>
            <button
              type="button"
              onClick={clearSelection}
              className="self-start rounded-lg px-3 py-2 text-sm font-semibold text-[#47634F] hover:bg-[#F0F5EF]"
            >
              Close details
            </button>
          </div>

          {detailLoading && (
            <p className="mt-4 text-sm text-gray-500" aria-live="polite">
              Loading complaint details…
            </p>
          )}
          {detailError && (
            <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
              {detailError}
            </p>
          )}

          {detail?.complaint && (
            <>
              <dl className="mt-5 grid gap-4 rounded-lg bg-[#F7F9F6] p-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Complaint ID', detail.complaint.complaintId],
                  ['Date and time', detail.complaint.grievanceDate],
                  ['Category', detail.complaint.category],
                  ['Subcategory', detail.complaint.subCategory],
                  ['Ward', detail.complaint.wardName],
                  ['Zone', detail.complaint.zoneName],
                  ['Grievance mode', detail.complaint.grievanceMode],
                  ['Recorded status', detail.complaint.status || 'Not recorded']
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</dt>
                    <dd className="mt-1 break-words text-sm font-semibold text-[#263C32]">{value || 'Not recorded'}</dd>
                  </div>
                ))}
              </dl>

              {detail.recurrenceAnalysis && (
                <div className="mt-6">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-[#263C32]">
                        Adjustable recurrence classification
                      </h3>
                      <p className="mt-1 text-sm text-gray-600">
                        Exact Ward–Category match: {detail.complaint.wardName} —{' '}
                        {detail.complaint.category}.
                      </p>
                    </div>
                    <span
                      title={isHighRecurrence(detail.recurrenceAnalysis.classification, detail.recurrenceAnalysis.totalComplaints) ? 'High recurrence: more than 300 complaints in the selected analysis period.' : undefined}
                      className={`inline-flex w-fit items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold ${getClassificationClass(detail.recurrenceAnalysis.classification, detail.recurrenceAnalysis.totalComplaints)}`}
                    >
                      {isHighRecurrence(detail.recurrenceAnalysis.classification, detail.recurrenceAnalysis.totalComplaints) && (
                        <Siren size={15} aria-hidden="true" />
                      )}
                      {getClassificationLabel(detail.recurrenceAnalysis.classification, detail.recurrenceAnalysis.totalComplaints)}
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-gray-600">
                    Analysis period:{' '}
                    {formatMonth(detail.recurrenceAnalysis.windowStartMonth)} –{' '}
                    {formatMonth(detail.recurrenceAnalysis.windowEndMonth)} (
                    {detail.recurrenceAnalysis.analysisMonths} months). The selected
                    date’s complaints are included; records after it are excluded.
                  </p>
                  <p className="mt-2 rounded-lg bg-[#F7F9F6] p-3 text-sm text-gray-700">
                    This classification is based on repeated complaints sharing
                    the same Ward and Category. It does not establish that all
                    complaints refer to the same physical incident.
                  </p>
                  <p className="mt-2 text-sm text-gray-700">
                    {getClassificationExplanation(detail.recurrenceAnalysis)}
                  </p>

                  <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                      ['Total matching complaints', detail.recurrenceAnalysis.totalComplaints],
                      ['Active months', detail.recurrenceAnalysis.activeMonths],
                      [
                        'Average complaints per active month',
                        detail.recurrenceAnalysis.averageComplaintsPerActiveMonth
                      ],
                      ['Prior matching complaints', detail.recurrenceAnalysis.priorComplaints]
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-lg border border-[#E1E8DF] p-3">
                        <dt className="text-xs font-medium text-gray-500">{label}</dt>
                        <dd className="mt-1 text-lg font-semibold text-[#263C32]">
                          {formatNumber(value)}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  {detail.recurrenceAnalysis.tooShortForRecurrence && (
                    <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                      This period is shorter than three months, so it cannot meet
                      the fixed three-active-month requirement.
                    </p>
                  )}
                  {!detail.recurrenceAnalysis.fullWindowAvailable && (
                    <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                      Earlier months are outside dataset coverage. They are
                      marked unavailable, not counted as zero.
                    </p>
                  )}

                  <div className="mt-6">
                    <div>
                      <h3 className="text-lg font-semibold text-[#263C32]">
                        Monthly complaint trend
                      </h3>
                      <p className="mt-1 text-xs text-gray-500">
                        Includes every calendar month in the selected window.
                        Zero means no matching rows in an available month.
                        {detail.recurrenceAnalysis.includesPartialStartMonth &&
                          ' November 2021 is partial from 22 November.'}
                      </p>
                    </div>
                    <div className="mt-3 h-80 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={detail.recurrenceAnalysis.monthlyTrend.map((item) => ({
                            ...item,
                            monthLabel: formatMonth(item.month)
                          }))}
                          margin={{ top: 8, right: 12, left: 0, bottom: 58 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis
                            dataKey="monthLabel"
                            angle={-40}
                            textAnchor="end"
                            height={64}
                            interval={0}
                            tick={{ fontSize: 10 }}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 12 }}
                            width={48}
                          />
                          <Tooltip
                            formatter={(value, _name, item) => {
                              if (!item.payload.available) {
                                return ['Unavailable', 'Complaints']
                              }
                              const count = formatNumber(value)
                              return [
                                item.payload.partial
                                  ? `${count} (partial month)`
                                  : count,
                                'Complaints'
                              ]
                            }}
                          />
                          <Bar
                            dataKey="complaints"
                            name="Monthly complaints"
                            fill="#54765B"
                            radius={[4, 4, 0, 0]}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {detail.recurrence ? (
                <div className="mt-8 border-t border-[#E1E8DF] pt-5">
                  <h3 className="text-lg font-semibold text-[#263C32]">
                    Existing full-history recurrence profile
                  </h3>
                  <p className="mt-1 text-sm text-gray-600">
                    These stored metrics cover the full historical dataset and
                    are separate from the adjustable classification above.
                  </p>
                  <dl className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {RECURRENCE_METRICS.map(({ key, description }) => (
                      <div
                        key={key}
                        className="rounded-lg border border-[#E1E8DF] p-3"
                        title={description}
                      >
                        <dt className="text-xs font-medium text-gray-500">{key}</dt>
                        <dd className="mt-1 text-lg font-semibold text-[#263C32]">
                          {formatMetric(detail.recurrence[key], key)}
                        </dd>
                        <p className="mt-1 text-xs leading-5 text-gray-500">{description}</p>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : (
                <p className="mt-5 rounded-lg border border-[#E1E8DF] bg-[#F8FAF7] p-4 text-sm text-gray-600">
                  No full-history recurrence profile is available for this exact
                  Ward–Category pair.
                </p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  )
}

export default TodaysComplaintsPage