import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Layers3,
  RefreshCw,
  Search
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getClusterSummaries, getWardAnalysis, getWardRankings } from '../services/backendApi'

const COLORS = ['#A8B99A', '#D4B879', '#789B83', '#174D3A']
const RANKING_PAGE_SIZE = 15
const CATEGORY_SORT_OPTIONS = [
  ['totalComplaints', 'Complaint volume'],
  ['patternCount', 'Ward–Category pattern count']
]

const formatNumber = (value) =>
  Number.isFinite(value) ? value.toLocaleString('en-IN') : 'Not available'

const formatAverage = (value) =>
  Number.isFinite(value)
    ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 })
    : 'Not available'

const formatRatio = (value) =>
  Number.isFinite(value) ? `${(value * 100).toFixed(1)}%` : 'Not available'

function getPatternDetails(record, clusterInterpretation) {
  return [
    {
      label: 'Total Complaints',
      value: formatNumber(record['Total Complaints']),
      description: 'Total historical complaints for this Ward–Category combination.'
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
      description: 'Active months divided by this pattern’s observed span.'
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
      label: 'Full Period Active Ratio',
      value: formatRatio(record['Full Period Active Ratio']),
      description: 'Active months divided by the complete 58-month dataset period.'
    },
    {
      label: 'Cluster',
      value: `Cluster ${record.Cluster}`,
      description: clusterInterpretation || 'Cluster interpretation is not available.'
    }
  ]
}

export default function WardIntelligencePage() {
  const [wards, setWards] = useState([])
  const [wardInput, setWardInput] = useState('')
  const [selectedWard, setSelectedWard] = useState('')
  const analysisSectionRef = useRef(null)
  const shouldScrollToAnalysis = useRef(false)
  const [analysis, setAnalysis] = useState(null)
  const [clusterSummaries, setClusterSummaries] = useState([])
  const [rankingLoading, setRankingLoading] = useState(true)
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [clusterLoading, setClusterLoading] = useState(true)
  const [rankingError, setRankingError] = useState('')
  const [analysisError, setAnalysisError] = useState('')
  const [clusterError, setClusterError] = useState('')
  const [selectionError, setSelectionError] = useState('')
  const [rankingSortBy, setRankingSortBy] = useState('patternCount')
  const [rankingOrder, setRankingOrder] = useState('desc')
  const [rankingPage, setRankingPage] = useState(1)
  const [categorySortBy, setCategorySortBy] = useState('totalComplaints')
  const [categoryOrder, setCategoryOrder] = useState('desc')
  const [expandedRecordId, setExpandedRecordId] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    async function loadWardRankings() {
      try {
        setRankingLoading(true)
        const result = await getWardRankings({ signal: controller.signal })
        if (!result.success) throw new Error('Unable to load ward rankings.')

        if (active) {
          setWards(result.wards)
          if (result.wards.length) {
            setWardInput(result.wards[0].ward)
            setSelectedWard(result.wards[0].ward)
          }
        }
      } catch (err) {
        if (active && err.name !== 'AbortError') {
          setRankingError(err.message || 'Failed to load ward rankings.')
        }
      } finally {
        if (active) setRankingLoading(false)
      }
    }

    loadWardRankings()
    return () => {
      active = false
      controller.abort()
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    async function loadClusterSummaries() {
      try {
        setClusterLoading(true)
        const result = await getClusterSummaries({ signal: controller.signal })
        if (!result.success) throw new Error('Unable to load cluster interpretations.')
        if (active) setClusterSummaries(result.clusters)
      } catch (err) {
        if (active && err.name !== 'AbortError') {
          setClusterError(err.message || 'Failed to load cluster interpretations.')
        }
      } finally {
        if (active) setClusterLoading(false)
      }
    }

    loadClusterSummaries()
    return () => {
      active = false
      controller.abort()
    }
  }, [])

  useEffect(() => {
    if (!selectedWard) return undefined

    const controller = new AbortController()
    let active = true

    async function loadWardAnalysis() {
      try {
        setAnalysisLoading(true)
        setAnalysisError('')
        setAnalysis(null)
        setExpandedRecordId(null)

        const result = await getWardAnalysis(selectedWard, { signal: controller.signal })
        if (!result.success) throw new Error('Unable to load ward analysis.')
        if (active) setAnalysis(result)
      } catch (err) {
        if (active && err.name !== 'AbortError') {
          setAnalysisError(err.message || 'Failed to load ward analysis.')
        }
      } finally {
        if (active) setAnalysisLoading(false)
      }
    }

    loadWardAnalysis()
    return () => {
      active = false
      controller.abort()
    }
  }, [selectedWard])

  const sortedRankings = useMemo(() => {
    const direction = rankingOrder === 'asc' ? 1 : -1
    return [...wards].sort((a, b) => {
      const difference = (a[rankingSortBy] - b[rankingSortBy]) * direction
      return difference || a.ward.localeCompare(b.ward)
    })
  }, [wards, rankingSortBy, rankingOrder])

  const rankingPages = Math.max(1, Math.ceil(sortedRankings.length / RANKING_PAGE_SIZE))
  const visibleRankings = sortedRankings.slice(
    (rankingPage - 1) * RANKING_PAGE_SIZE,
    rankingPage * RANKING_PAGE_SIZE
  )

  const sortedCategories = useMemo(() => {
    if (!analysis) return []
    const direction = categoryOrder === 'asc' ? 1 : -1
    return [...analysis.categories].sort((a, b) => {
      const difference = (a[categorySortBy] - b[categorySortBy]) * direction
      return difference || a.category.localeCompare(b.category)
    })
  }, [analysis, categorySortBy, categoryOrder])

  const clusterInterpretations = useMemo(
    () => new Map(clusterSummaries.map((item) => [item.Cluster, item['Cluster Interpretation']])),
    [clusterSummaries]
  )

  const analysisMatchesSelection =
    analysis?.ward.toLowerCase() === selectedWard.toLowerCase()
  const waitingForSelectedWard =
    Boolean(selectedWard) && !analysisMatchesSelection && !analysisError

  useEffect(() => {
    if (
      !shouldScrollToAnalysis.current ||
      analysisLoading ||
      (!analysisMatchesSelection && !analysisError)
    ) return

    shouldScrollToAnalysis.current = false
    analysisSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [analysis, analysisError, analysisLoading, analysisMatchesSelection])

  const clusterChartData = [0, 1, 2, 3].map((cluster) => ({
    name: `Cluster ${cluster}`,
    count: analysis?.clusterDistribution.find((item) => item.cluster === cluster)?.patternCount || 0
  }))

  const topComplaintCategories = [...(analysis?.categories || [])]
    .sort((a, b) => b.totalComplaints - a.totalComplaints || a.category.localeCompare(b.category))
    .slice(0, 6)

  const selectWard = (ward) => {
    if (selectedWard.toLowerCase() === ward.toLowerCase() && analysisMatchesSelection) {
      analysisSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setSelectionError('')
      return
    }

    shouldScrollToAnalysis.current = true
    setWardInput(ward)
    setSelectedWard(ward)
    setSelectionError('')
  }

  const searchWard = () => {
    const match = wards.find(
      (item) => item.ward.toLowerCase() === wardInput.trim().toLowerCase()
    )
    if (!match) {
      setSelectionError('Please select a ward name from the available list.')
      return
    }
    selectWard(match.ward)
  }

  return (
    <div className="space-y-7 pb-10">
      <section>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#829080]">
          CivicSetu / Intelligence
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-[#174D3A]">Ward Intelligence</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#68756B]">
          Compare ward-level recurrence activity, then inspect the Ward–Category patterns and
          historical complaint volumes for an individual ward.
        </p>
      </section>

      <section className="rounded-2xl border border-[#E5E8DE] bg-[#F7F8F3] p-5">
        <h2 className="font-semibold text-[#174D3A]">Understanding recurrence measures</h2>
        <p className="mt-2 text-sm leading-6 text-[#59675D]">
          Active Ratio is calculated within each pattern’s observed span, from its first to last
          active month. A pattern active in just one month can therefore have a 100% Active Ratio;
          that alone does not demonstrate long-term persistence. Use Full Period Active Ratio
          and Active Runs for broader context.
        </p>
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#E5E8DE] bg-white">
        <div className="border-b border-[#E5E8DE] p-5">
          <h2 className="font-semibold text-[#174D3A]">Compare and rank wards</h2>
          <p className="mt-1 text-xs leading-5 text-[#788279]">
            Pattern count is the number of Ward–Category combinations. Historical complaints
            sum the complaint totals across those combinations; these are different measures,
            not a severity score. Average Active Ratio is the unweighted mean across the
            ward’s patterns.
          </p>
        </div>

        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label htmlFor="ward-search" className="mb-2 block text-sm font-medium text-[#263D30]">
              Select a ward to analyse
            </label>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-3.5 text-[#879087]" />
              <input
                id="ward-search"
                list="ward-options"
                value={wardInput}
                disabled={rankingLoading}
                onChange={(event) => {
                  setWardInput(event.target.value)
                  setSelectionError('')
                }}
                onKeyDown={(event) => event.key === 'Enter' && searchWard()}
                placeholder="Search by ward name..."
                className="w-full rounded-xl border border-[#E2E7DE] py-3 pl-10 pr-3 text-sm outline-none focus:border-[#789B83]"
              />
              <datalist id="ward-options">
                {wards.map((item) => <option key={item.ward} value={item.ward} />)}
              </datalist>
            </div>
          </div>
          <button
            type="button"
            onClick={searchWard}
            disabled={rankingLoading}
            className="rounded-xl bg-[#174D3A] px-6 py-3 text-sm font-medium text-white hover:bg-[#236448] disabled:opacity-50"
          >
            Analyse ward
          </button>
        </div>
        {rankingLoading && <p className="px-5 pb-4 text-xs text-[#788279]">Loading wards...</p>}
        {selectionError && (
          <p role="alert" className="px-5 pb-4 text-sm text-red-700">{selectionError}</p>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#E5E8DE] bg-white">
        <div className="flex flex-col gap-4 border-b border-[#E5E8DE] p-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-semibold text-[#174D3A]">Ward ranking</h2>
            <p className="mt-1 text-xs text-[#788279]">
              Rankings use all Ward–Category records for each ward.
              {wards.length ? ` ${formatNumber(wards.length)} wards available.` : ''}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ward-ranking-sort" className="mb-1 block text-xs text-[#68756B]">
                Rank by
              </label>
              <select
                id="ward-ranking-sort"
                value={rankingSortBy}
                onChange={(event) => {
                  setRankingSortBy(event.target.value)
                  setRankingPage(1)
                }}
                className="w-full rounded-lg border border-[#E2E7DE] bg-white px-3 py-2 text-sm"
              >
                <option value="patternCount">Ward–Category patterns</option>
                <option value="totalComplaints">Historical complaints</option>
                <option value="averageActiveRatio">Average Active Ratio</option>
              </select>
            </div>
            <div>
              <span className="mb-1 block text-xs text-[#68756B]">Order</span>
              <button
                type="button"
                aria-label={`Ranking order: ${rankingOrder === 'desc' ? 'descending' : 'ascending'}`}
                onClick={() => {
                  setRankingOrder((current) => current === 'desc' ? 'asc' : 'desc')
                  setRankingPage(1)
                }}
                className="w-full rounded-lg border border-[#E2E7DE] px-3 py-2 text-left text-sm text-[#263D30] hover:bg-[#F7F8F3]"
              >
                {rankingOrder === 'desc' ? 'Descending' : 'Ascending'}
              </button>
            </div>
          </div>
        </div>

        {rankingError ? (
          <p role="alert" className="p-6 text-sm text-red-700">{rankingError}</p>
        ) : rankingLoading ? (
          <div className="flex min-h-40 items-center justify-center text-sm text-[#788279]">
            <RefreshCw size={18} className="mr-2 animate-spin" /> Loading ward rankings...
          </div>
        ) : wards.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#788279]">No ward records are available.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-sm">
                <thead className="bg-[#F7F8F3] text-xs uppercase tracking-wide text-[#788279]">
                  <tr>
                    <th className="px-5 py-3">Ward</th>
                    <th className="px-5 py-3">Ward–Category patterns</th>
                    <th className="px-5 py-3">Historical complaints</th>
                    <th className="px-5 py-3">Average Active Ratio</th>
                    <th className="px-5 py-3">Analysis</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRankings.map((item) => (
                    <tr key={item.ward} className="border-t border-[#F0F1EC] hover:bg-[#FAFBF8]">
                      <td className="px-5 py-3 font-medium text-[#263D30]">{item.ward}</td>
                      <td className="px-5 py-3">{formatNumber(item.patternCount)}</td>
                      <td className="px-5 py-3">{formatNumber(item.totalComplaints)}</td>
                      <td className="px-5 py-3">{formatRatio(item.averageActiveRatio)}</td>
                      <td className="px-5 py-3">
                        <button
                          type="button"
                          aria-label={`Analyse ${item.ward}`}
                          onClick={() => selectWard(item.ward)}
                          className="text-xs font-semibold text-[#47745A] hover:underline"
                        >
                          Analyse
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-[#E5E8DE] px-5 py-3">
              <p className="text-xs text-[#788279]">
                Showing {Math.min((rankingPage - 1) * RANKING_PAGE_SIZE + 1, sortedRankings.length)}–
                {Math.min(rankingPage * RANKING_PAGE_SIZE, sortedRankings.length)} of {formatNumber(sortedRankings.length)} wards
              </p>
              {rankingPages > 1 && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-label="Previous ranking page"
                    disabled={rankingPage <= 1}
                    onClick={() => setRankingPage((current) => current - 1)}
                    className="rounded-lg border border-[#E2E7DE] p-2 text-[#47745A] disabled:opacity-30"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="self-center text-xs text-[#788279]">
                    Page {rankingPage} of {rankingPages}
                  </span>
                  <button
                    type="button"
                    aria-label="Next ranking page"
                    disabled={rankingPage >= rankingPages}
                    onClick={() => setRankingPage((current) => current + 1)}
                    className="rounded-lg border border-[#E2E7DE] p-2 text-[#47745A] disabled:opacity-30"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      <section className="rounded-2xl border border-[#E5E8DE] bg-white p-5">
        <h2 className="font-semibold text-[#174D3A]">Cluster interpretation</h2>
        <p className="mt-1 text-xs leading-5 text-[#788279]">
          Cluster numbers are group identifiers, not severity rankings. Cluster descriptions
          summarize groups; individual patterns can differ. Read them alongside Active Runs
          and Full Period Active Ratio. {clusterLoading
            ? 'Loading the existing cluster definitions...'
            : 'Interpretations are provided by the existing cluster summaries.'}
        </p>
        {clusterError && <p role="alert" className="mt-2 text-sm text-red-700">{clusterError}</p>}
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {[0, 1, 2, 3].map((cluster) => (
            <li key={cluster} className="rounded-lg bg-[#F7F8F3] px-3 py-2 text-sm text-[#46564A]">
              <span className="font-semibold text-[#174D3A]">Cluster {cluster}:</span>{' '}
              {clusterInterpretations.get(cluster) || 'Interpretation not available.'}
            </li>
          ))}
        </ul>
      </section>

      <div ref={analysisSectionRef} className="scroll-mt-24 space-y-5">
        {analysisError && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {analysisError}
          </div>
        )}

        {analysisLoading || waitingForSelectedWard ? (
          <div className="flex min-h-64 items-center justify-center text-sm text-[#788279]">
            <RefreshCw size={18} className="mr-2 animate-spin" /> Loading exact ward analysis...
          </div>
        ) : analysisMatchesSelection ? (
          <>
          <section className="rounded-2xl bg-[#174D3A] p-6 text-white">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-white/10 p-3"><Building2 size={23} /></div>
              <div>
                <p className="text-xs uppercase tracking-wider text-[#C5D5C5]">Selected ward</p>
                <h2 className="mt-1 text-2xl font-semibold">{analysis.ward}</h2>
              </div>
            </div>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-[#E0E9DF]">
              Statistics, cluster counts, category totals, and pattern details below use only
              exact, case-insensitive matches for this ward across the full historical dataset.
            </p>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: 'Ward–Category patterns', value: formatNumber(analysis.summary.patternCount), icon: Layers3 },
              { label: 'Historical complaints', value: formatNumber(analysis.summary.totalComplaints), icon: ClipboardList },
              { label: 'Categories represented', value: formatNumber(analysis.summary.categoryCount), icon: Building2 },
              { label: 'Average Active Ratio', value: formatRatio(analysis.summary.averageActiveRatio), icon: Activity }
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-2xl border border-[#E5E8DE] bg-white p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-[#788279]">{label}</p>
                  <Icon size={18} className="text-[#47745A]" />
                </div>
                <p className="mt-4 text-2xl font-semibold text-[#174D3A]">{value}</p>
              </div>
            ))}
          </section>

          <section className="grid gap-5 xl:grid-cols-2">
            <div className="rounded-2xl border border-[#E5E8DE] bg-white p-5 sm:p-6">
              <h2 className="font-semibold text-[#174D3A]">Patterns by cluster</h2>
              <p className="mt-1 text-xs text-[#788279]">
                Exact Ward–Category pattern count; cluster IDs are not severity levels.
              </p>
              <div className="mt-5 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={clusterChartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E9EDE6" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Patterns" radius={[7, 7, 0, 0]}>
                      {clusterChartData.map((item, index) => (
                        <Cell key={item.name} fill={COLORS[index]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="text-xs text-[#788279]">
                Cluster totals: {formatNumber(clusterChartData.reduce((sum, item) => sum + item.count, 0))} patterns.
              </p>
            </div>

            <div className="rounded-2xl border border-[#E5E8DE] bg-white p-5 sm:p-6">
              <h2 className="font-semibold text-[#174D3A]">Highest complaint-volume categories</h2>
              <p className="mt-1 text-xs text-[#788279]">
                Top six categories by total complaints; values use the complete exact-ward result.
              </p>
              <div className="mt-5 h-64">
                {topComplaintCategories.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topComplaintCategories} margin={{ bottom: 28 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E9EDE6" />
                      <XAxis
                        dataKey="category"
                        interval={0}
                        angle={-20}
                        textAnchor="end"
                        height={60}
                        tick={{ fontSize: 9 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Bar dataKey="totalComplaints" name="Complaints" fill="#47745A" radius={[7, 7, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="pt-8 text-sm text-[#788279]">No category records found.</p>
                )}
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-[#E5E8DE] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#E5E8DE] p-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-semibold text-[#174D3A]">Category distribution</h2>
                <p className="mt-1 text-xs text-[#788279]">
                  Complaint volume and Ward–Category pattern count are separate measures.
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-xs text-[#68756B]">
                  Sort categories by
                  <select
                    value={categorySortBy}
                    onChange={(event) => setCategorySortBy(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-[#E2E7DE] bg-white px-3 py-2 text-sm text-[#263D30]"
                  >
                    {CATEGORY_SORT_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                <div>
                  <span className="block text-xs text-[#68756B]">Order</span>
                  <button
                    type="button"
                    aria-label={`Category order: ${categoryOrder === 'desc' ? 'descending' : 'ascending'}`}
                    onClick={() => setCategoryOrder((current) => current === 'desc' ? 'asc' : 'desc')}
                    className="mt-1 w-full rounded-lg border border-[#E2E7DE] px-3 py-2 text-left text-sm text-[#263D30] hover:bg-[#F7F8F3]"
                  >
                    {categoryOrder === 'desc' ? 'Descending' : 'Ascending'}
                  </button>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="bg-[#F7F8F3] text-xs uppercase tracking-wide text-[#788279]">
                  <tr>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Ward–Category patterns</th>
                    <th className="px-5 py-3">Historical complaints</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedCategories.map((item) => (
                    <tr key={item.category} className="border-t border-[#F0F1EC]">
                      <td className="px-5 py-3 font-medium text-[#263D30]">{item.category}</td>
                      <td className="px-5 py-3">{formatNumber(item.patternCount)}</td>
                      <td className="px-5 py-3">{formatNumber(item.totalComplaints)}</td>
                    </tr>
                  ))}
                  {sortedCategories.length === 0 && (
                    <tr>
                      <td colSpan={3} className="px-5 py-8 text-center text-sm text-[#788279]">
                        No category records found for this ward.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-[#E5E8DE] bg-white">
            <div className="border-b border-[#E5E8DE] p-5">
              <h2 className="font-semibold text-[#174D3A]">Ward–Category recurrence details</h2>
              <p className="mt-1 text-xs text-[#788279]">
                All {formatNumber(analysis.records.length)} exact-ward patterns are shown. Expand a row for the full metrics.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-[#F7F8F3] text-xs uppercase tracking-wide text-[#788279]">
                  <tr>
                    <th className="px-5 py-3">Category</th>
                    <th className="px-5 py-3">Complaints</th>
                    <th className="px-5 py-3">Active months</th>
                    <th className="px-5 py-3">Active ratio</th>
                    <th className="px-5 py-3">Active runs</th>
                    <th className="px-5 py-3">Cluster</th>
                    <th className="px-5 py-3">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {analysis.records.map((record) => {
                    const expanded = expandedRecordId === record._id
                    const detailsId = `ward-pattern-details-${record._id}`

                    return (
                      <Fragment key={record._id}>
                        <tr className="border-t border-[#F0F1EC] hover:bg-[#FAFBF8]">
                          <td className="px-5 py-3 font-medium text-[#263D30]">{record.Category}</td>
                          <td className="px-5 py-3 font-semibold text-[#174D3A]">
                            {formatNumber(record['Total Complaints'])}
                          </td>
                          <td className="px-5 py-3">{formatNumber(record['Active Months'])}</td>
                          <td className="px-5 py-3">{formatRatio(record['Active Ratio'])}</td>
                          <td className="px-5 py-3">{formatNumber(record['Active Runs'])}</td>
                          <td className="px-5 py-3">Cluster {record.Cluster}</td>
                          <td className="px-5 py-3">
                            <button
                              type="button"
                              aria-expanded={expanded}
                              aria-controls={detailsId}
                              onClick={() => setExpandedRecordId(expanded ? null : record._id)}
                              className="whitespace-nowrap text-xs font-semibold text-[#47745A] hover:underline"
                            >
                              {expanded ? 'Hide details' : 'View details'}
                            </button>
                          </td>
                        </tr>
                        {expanded && (
                          <tr id={detailsId} className="border-t border-[#E5E8DE]">
                            <td colSpan={7} className="bg-[#F7F8F3] p-4 sm:p-5">
                              <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                {getPatternDetails(
                                  record,
                                  clusterInterpretations.get(record.Cluster)
                                ).map((metric) => (
                                  <div
                                    key={metric.label}
                                    className="rounded-lg border border-[#E5E8DE] bg-white p-3"
                                  >
                                    <dt className="text-xs font-semibold text-[#526056]">{metric.label}</dt>
                                    <dd className="mt-1 text-base font-semibold text-[#263D30]">{metric.value}</dd>
                                    <dd className="mt-1 text-xs leading-5 text-[#788279]">
                                      {metric.description}
                                    </dd>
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
          </section>
          </>
        ) : !analysisLoading ? (
          <div className="rounded-xl border border-[#E5E8DE] bg-white p-8 text-center text-sm text-[#788279]">
            {analysisError ? 'Ward analysis is unavailable.' : 'Select a ward to view its analysis.'}
          </div>
        ) : null}
      </div>

      <p className="text-center text-xs text-[#879087]">
        Historical dataset coverage: 22 November 2021 – 21 August 2026
      </p>
    </div>
  )
}
