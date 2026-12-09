import { Fragment, useEffect, useState } from 'react'
import { Search, RefreshCw, Filter, ChevronLeft, ChevronRight } from 'lucide-react'
import { getRecurrences } from '../services/backendApi'

const PAGE_SIZE = 15
const CLUSTER_INTERPRETATIONS = {
  0: 'Low-volume intermittent activity.',
  1: 'Very low-volume but consistent activity.',
  2: 'Moderate-volume frequent/intermittent recurrence.',
  3: 'High-volume persistent activity.'
}
const SORT_OPTIONS = [
  ['Total Complaints', 'Total Complaints'],
  ['Active Months', 'Active Months'],
  ['Active Ratio', 'Active Ratio'],
  ['Active Runs', 'Active Runs'],
  ['Longest Consecutive Months', 'Longest Consecutive Months'],
  ['Maximum Monthly Complaints', 'Maximum Monthly Complaints'],
  ['Average Complaints per Active Month', 'Average Complaints per Active Month']
]

const formatNumber = (value) => Number(value || 0).toLocaleString('en-IN')
const formatRatio = (value) =>
  Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : 'Not available'
const formatAverage = (value) =>
  Number.isFinite(value)
    ? Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })
    : 'Not available'

function useDebouncedValue(value, delay = 350) {
  const [debouncedValue, setDebouncedValue] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debouncedValue
}

function getRecurrenceDetails(record) {
  const fullPeriodActiveRatio = record['Full Period Active Ratio']

  return [
    {
      label: 'Total Complaints',
      value: formatNumber(record['Total Complaints']),
      description: 'Total complaints recorded for this Ward–Category combination.'
    },
    {
      label: 'Active Months',
      value: formatNumber(record['Active Months']),
      description: 'Number of months with at least one complaint.'
    },
    {
      label: 'Observed Span Months',
      value: formatNumber(record['Observed Span Months']),
      description: 'Months from the first to the last active month, inclusive.'
    },
    {
      label: 'Active Ratio',
      value: formatRatio(record['Active Ratio']),
      description: 'Percentage of months with complaints within the pattern’s observed period.'
    },
    {
      label: 'Full Period Active Ratio',
      value: Number.isFinite(fullPeriodActiveRatio)
        ? formatRatio(fullPeriodActiveRatio)
        : 'Not available',
      description: 'Percentage of months with complaints across the complete dataset period.'
    },
    {
      label: 'Active Runs',
      value: formatNumber(record['Active Runs']),
      description: 'Number of separate consecutive sequences of active months.'
    },
    {
      label: 'Longest Consecutive Months',
      value: formatNumber(record['Longest Consecutive Months']),
      description: 'Longest uninterrupted sequence of active months.'
    },
    {
      label: 'Maximum Monthly Complaints',
      value: formatNumber(record['Maximum Monthly Complaints']),
      description: 'Highest complaint count recorded in a single month.'
    },
    {
      label: 'Average Complaints per Active Month',
      value: formatAverage(record['Average Complaints per Active Month']),
      description: 'Average complaints in months when this pattern was active.'
    },
    {
      label: 'Cluster',
      value: `Cluster ${record.Cluster}`,
      description: `${CLUSTER_INTERPRETATIONS[record.Cluster] || 'Cluster identifier.'} Cluster numbers are not severity rankings.`
    }
  ]
}

export default function RecurrenceIntelligencePage() {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [ward, setWard] = useState('')
  const [category, setCategory] = useState('')
  const [cluster, setCluster] = useState('')
  const [page, setPage] = useState(1)
  const [sortBy, setSortBy] = useState('Total Complaints')
  const [sortOrder, setSortOrder] = useState('desc')
  const [expandedRecordId, setExpandedRecordId] = useState(null)
  const [totalPages, setTotalPages] = useState(1)
  const [totalRecords, setTotalRecords] = useState(0)
  const debouncedWard = useDebouncedValue(ward)
  const debouncedCategory = useDebouncedValue(category)
  const filtersPending =
    ward !== debouncedWard || category !== debouncedCategory
  const isUpdating = loading || filtersPending

  useEffect(() => {
    if (filtersPending) {
      return undefined
    }

    const controller = new AbortController()
    let active = true

    async function loadRecords() {
      try {
        setLoading(true)
        setError('')

        const result = await getRecurrences({
          ward: debouncedWard,
          category: debouncedCategory,
          cluster,
          page,
          limit: PAGE_SIZE,
          sortBy,
          order: sortOrder,
          signal: controller.signal
        })

        if (!result.success) throw new Error('Unable to load recurrence records.')

        if (active) {
          setRecords(result.records)
          setTotalPages(result.totalPages)
          setTotalRecords(result.totalRecords)
        }
      } catch (err) {
        if (active && err.name !== 'AbortError') {
          setError(err.message || 'Failed to connect to the backend.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadRecords()
    return () => {
      active = false
      controller.abort()
    }
  }, [
    ward,
    category,
    debouncedWard,
    debouncedCategory,
    cluster,
    page,
    sortBy,
    sortOrder,
    filtersPending
  ])

  const resetFilters = () => {
    setWard('')
    setCategory('')
    setCluster('')
    setPage(1)
    setExpandedRecordId(null)
  }

  return (
    <div className="space-y-7 pb-10">
      <section>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#829080]">
          CivicSetu / Intelligence
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-[#174D3A]">
          Recurrence Intelligence
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68756B]">
          Explore recurring civic issue patterns across wards and categories.
          Identify patterns based on complaint volume and frequency of activity.
        </p>
      </section>

      <section className="rounded-2xl border border-[#DCE5DB] bg-white p-5">
        <h2 className="font-semibold text-[#263D30]">How to read recurrence</h2>
        <p className="mt-2 text-sm leading-6 text-[#59675D]">
          A recurrence pattern represents repeated complaint activity for one
          Ward–Category combination over time. A month is active when that
          combination has at least one complaint. This identifies repeated
          activity; it does not establish that reports refer to the same
          physical incident.
        </p>
        <p className="mt-2 text-xs leading-5 text-[#788279]">
          These metrics use the full historical dataset, November 2021 to
          August 2026. Simulation uses a separate rolling six-month comparison;
          its results are not the full-history recurrence metrics shown here.
        </p>
      </section>

      <section className="rounded-2xl border border-[#E5E8DE] bg-[#F7F8F3] p-5">
        <h2 className="font-semibold text-[#263D30]">Cluster interpretation</h2>
        <p className="mt-1 text-xs text-[#788279]">
          Cluster numbers are identifiers for model groups, not severity rankings.
        </p>
        <ul className="mt-3 grid gap-2 text-sm text-[#59675D] sm:grid-cols-2">
          {Object.entries(CLUSTER_INTERPRETATIONS).map(([id, interpretation]) => (
            <li key={id}>
              <span className="font-medium text-[#263D30]">Cluster {id}:</span>{' '}
              {interpretation}
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#E5E8DE] bg-white p-5">
          <p className="text-sm text-[#788279]">Ward-category patterns</p>
          <p className="mt-3 text-3xl font-semibold text-[#174D3A]">
            {formatNumber(totalRecords)}
          </p>
          <p className="mt-1 text-xs text-[#879087]">Matching current filters</p>
        </div>
        <div className="rounded-2xl border border-[#E5E8DE] bg-white p-5">
          <p className="text-sm text-[#788279]">Current page</p>
          <p className="mt-3 text-3xl font-semibold text-[#174D3A]">
            {page} <span className="text-lg font-normal text-[#879087]">/ {Math.max(totalPages, 1)}</span>
          </p>
          <p className="mt-1 text-xs text-[#879087]">{PAGE_SIZE} records per page</p>
        </div>
      </section>

      <section className="rounded-2xl border border-[#E5E8DE] bg-white p-5">
        <div className="mb-5 flex items-center gap-2">
          <Filter size={18} className="text-[#174D3A]" />
          <h2 className="font-semibold text-[#263D30]">Filter recurrence patterns</h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <div>
            <label htmlFor="recurrence-ward" className="mb-2 block text-xs font-medium text-[#68756B]">Ward name</label>
            <div className="relative">
              <Search size={15} className="absolute left-3 top-3 text-[#879087]" />
              <input
                id="recurrence-ward"
                value={ward}
                onChange={(e) => {
                  setWard(e.target.value)
                  setPage(1)
                  setExpandedRecordId(null)
                }}
                placeholder="Search ward..."
                className="w-full rounded-xl border border-[#E2E7DE] py-2.5 pl-9 pr-3 text-sm outline-none focus:border-[#789B83]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="recurrence-category" className="mb-2 block text-xs font-medium text-[#68756B]">Category</label>
            <input
              id="recurrence-category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value)
                setPage(1)
                setExpandedRecordId(null)
              }}
              placeholder="Search category..."
              className="w-full rounded-xl border border-[#E2E7DE] px-3 py-2.5 text-sm outline-none focus:border-[#789B83]"
            />
          </div>

          <div>
            <label htmlFor="recurrence-cluster" className="mb-2 block text-xs font-medium text-[#68756B]">Cluster</label>
            <select
              id="recurrence-cluster"
              value={cluster}
              onChange={(e) => {
                setCluster(e.target.value)
                setPage(1)
                setExpandedRecordId(null)
              }}
              className="w-full rounded-xl border border-[#E2E7DE] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#789B83]"
            >
              <option value="">All clusters</option>
              <option value="0">Cluster 0</option>
              <option value="1">Cluster 1</option>
              <option value="2">Cluster 2</option>
              <option value="3">Cluster 3</option>
            </select>
          </div>

          <div>
            <label htmlFor="recurrence-sort" className="mb-2 block text-xs font-medium text-[#68756B]">Sort by</label>
            <select
              id="recurrence-sort"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value)
                setPage(1)
                setExpandedRecordId(null)
              }}
              className="w-full rounded-xl border border-[#E2E7DE] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#789B83]"
            >
              {SORT_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-[#68756B]">Sort order</label>
            <button
              type="button"
              aria-label={`Sort order: ${sortOrder === 'desc' ? 'descending' : 'ascending'}`}
              onClick={() => {
                setSortOrder((current) => current === 'desc' ? 'asc' : 'desc')
                setPage(1)
                setExpandedRecordId(null)
              }}
              className="w-full rounded-xl border border-[#E2E7DE] bg-white px-3 py-2.5 text-left text-sm text-[#263D30] hover:bg-[#F7F8F3]"
            >
              {sortOrder === 'desc' ? 'Descending' : 'Ascending'}
            </button>
          </div>
        </div>

        <button
          onClick={resetFilters}
          className="mt-4 text-xs font-medium text-[#47745A] hover:underline"
        >
          Clear all filters
        </button>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#E5E8DE] bg-white">
        <div className="flex flex-col gap-2 border-b border-[#E5E8DE] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-[#174D3A]">Recurrence records</h2>
            <p className="mt-1 text-xs text-[#788279]">
              Ward–Category combinations ordered by the selected feature
            </p>
          </div>
          <span className="text-xs text-[#879087]">
            {isUpdating ? 'Updating filtered results...' : `${formatNumber(totalRecords)} matching patterns`}
          </span>
        </div>

        {!filtersPending && error ? (
          <div className="p-8 text-center text-sm text-red-700">{error}</div>
        ) : records.length === 0 && isUpdating ? (
          <div className="flex min-h-64 items-center justify-center text-sm text-[#788279]">
            <RefreshCw size={18} className="mr-2 animate-spin" />
            Loading recurrence records...
          </div>
        ) : records.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#788279]">
            No recurrence patterns match these filters.
          </div>
        ) : (
          <>
            {isUpdating && (
              <p role="status" className="border-b border-[#E5E8DE] px-5 py-2 text-xs text-[#788279]">
                <RefreshCw size={13} className="mr-2 inline animate-spin" />
                Updating results; the displayed rows are from the previous query.
              </p>
            )}
            <div className={`overflow-x-auto ${isUpdating ? 'opacity-70' : ''}`} aria-busy={isUpdating}>
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="bg-[#F7F8F3] text-xs uppercase tracking-wide text-[#788279]">
                  <tr>
                    <th className="px-5 py-4">Ward</th>
                    <th className="px-5 py-4">Category</th>
                    <th className="px-5 py-4">Total complaints</th>
                    <th className="px-5 py-4">Active months</th>
                    <th className="px-5 py-4">Active ratio</th>
                    <th className="px-5 py-4">Active runs</th>
                    <th className="px-5 py-4">Cluster</th>
                    <th className="px-5 py-4">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((item) => {
                    const expanded = expandedRecordId === item._id
                    const detailsId = `recurrence-details-${item._id}`

                    return (
                      <Fragment key={item._id}>
                        <tr className="border-t border-[#F0F1EC] hover:bg-[#FAFBF8]">
                          <td className="px-5 py-4 font-medium text-[#263D30]">{item['Ward Name']}</td>
                          <td className="px-5 py-4 text-[#59675D]">{item.Category}</td>
                          <td className="px-5 py-4 font-semibold text-[#174D3A]">
                            {formatNumber(item['Total Complaints'])}
                          </td>
                          <td className="px-5 py-4 text-[#59675D]">{formatNumber(item['Active Months'])}</td>
                          <td className="px-5 py-4 text-[#59675D]">{formatRatio(item['Active Ratio'])}</td>
                          <td className="px-5 py-4 text-[#59675D]">{formatNumber(item['Active Runs'])}</td>
                          <td className="px-5 py-4">
                            <span className="rounded-full bg-[#EDF2E9] px-3 py-1 text-xs font-medium text-[#174D3A]">
                              Cluster {item.Cluster}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <button
                              type="button"
                              aria-expanded={expanded}
                              aria-controls={detailsId}
                              onClick={() => setExpandedRecordId(expanded ? null : item._id)}
                              className="whitespace-nowrap text-xs font-semibold text-[#47745A] hover:underline"
                            >
                              {expanded ? 'Hide details' : 'View details'}
                            </button>
                          </td>
                        </tr>
                        {expanded && (
                          <tr id={detailsId} className="border-t border-[#E5E8DE]">
                            <td colSpan={8} className="bg-[#F7F8F3] p-4 sm:p-5">
                              <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                {getRecurrenceDetails(item).map((metric) => (
                                  <div key={metric.label} className="rounded-lg border border-[#E5E8DE] bg-white p-3">
                                    <dt className="text-xs font-semibold text-[#526056]">{metric.label}</dt>
                                    <dd className="mt-1 text-base font-semibold text-[#263D30]">{metric.value}</dd>
                                    <dd className="mt-1 text-xs leading-5 text-[#788279]">{metric.description}</dd>
                                  </div>
                                ))}
                              </dl>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {!isUpdating && !error && totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-[#E5E8DE] px-5 py-4">
            <p className="text-xs text-[#788279]">Page {page} of {Math.max(totalPages, 1)}</p>
            <div className="flex gap-2">
              <button
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                className="rounded-lg border border-[#E2E7DE] p-2 text-[#47745A] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronLeft size={17} />
              </button>
              <button
                aria-label="Next page"
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-lg border border-[#E2E7DE] p-2 text-[#47745A] disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        )}
      </section>

      <p className="text-center text-xs text-[#879087]">
        Historical recurrence analysis · Dataset coverage: 22 November 2021 – 21 August 2026
      </p>
    </div>
  )
}