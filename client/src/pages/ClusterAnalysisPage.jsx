
import { useCallback, useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import {
  Activity,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Database,
  Layers3,
  RefreshCw,
  Search,
  Target
} from 'lucide-react'
import { getClusterRecurrences, getClusterSummaries } from '../services/backendApi'

const CLUSTER_INFO = {
  0: {
    title: 'Low-volume intermittent activity',
    description: 'Patterns with relatively few complaints and low activity across the observation period, with multiple separate active periods.',
    color: '#8B9B75'
  },
  1: {
    title: 'Very low-volume but consistent activity',
    description: 'Patterns with very few complaints but activity occurring consistently across the observation period.',
    color: '#5B9A91'
  },
  2: {
    title: 'Moderate-volume frequent/intermittent recurrence',
    description: 'Patterns with higher complaint volumes and multiple active periods, but activity is not continuous.',
    color: '#C58B52'
  },
  3: {
    title: 'High-volume persistent activity',
    description: 'Patterns with very high complaint volumes and a high active ratio, indicating sustained complaint activity.',
    color: '#A85D4A'
  }
}

const MODEL_METRICS = [
  {
    title: 'Silhouette Score',
    value: '0.6119',
    description: 'Measures how well patterns fit within their assigned clusters compared with other clusters.',
    direction: 'Higher is better',
    icon: Target
  },
  {
    title: 'Davies-Bouldin Index',
    value: '0.6019',
    description: 'Measures similarity between clusters based on their spread and separation.',
    direction: 'Lower is better',
    icon: Layers3
  },
  {
    title: 'Calinski-Harabasz Score',
    value: '12,000.2316',
    description: 'Compares separation between clusters with variation within clusters.',
    direction: 'Higher is better',
    icon: Activity
  }
]

const PCA_DATA = [
  { component: 'PC1', variance: 55.01 },
  { component: 'PC2', variance: 36.78 }
]

const formatNumber = (value) => Number(value || 0).toLocaleString('en-IN', {
  maximumFractionDigits: 2
})

const formatRatio = (value) => `${(Number(value || 0) * 100).toFixed(1)}%`

function SectionHeading({ title, description }) {
  return (
    <div className="mb-5">
      <h2 className="text-lg font-semibold text-[#263C32]">{title}</h2>
      {description && <p className="mt-1 text-sm text-[#78847C]">{description}</p>}
    </div>
  )
}

function MetricCard({ metric }) {
  const Icon = metric.icon

  return (
    <div className="rounded-xl border border-[#E4E9E2] bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-[#718078]">{metric.title}</p>
        <Icon size={19} className="text-[#668674]" />
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-[#263C32]">
        {metric.value}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-[#78847C]">
        {metric.description}
      </p>
      <span className="mt-3 inline-block rounded-md bg-[#EFF4EF] px-2.5 py-1 text-xs font-medium text-[#52735D]">
        {metric.direction}
      </span>
    </div>
  )
}

function ClusterAnalysisPage() {
  const [clusters, setClusters] = useState([])
  const [selectedCluster, setSelectedCluster] = useState('3')
  const [records, setRecords] = useState([])
  const [ward, setWard] = useState('')
  const [category, setCategory] = useState('')
  const [searchWard, setSearchWard] = useState('')
  const [searchCategory, setSearchCategory] = useState('')
  const [page, setPage] = useState(1)
  const [totalRecords, setTotalRecords] = useState(0)
  const [totalPages, setTotalPages] = useState(0)
  const [loadingClusters, setLoadingClusters] = useState(true)
  const [loadingRecords, setLoadingRecords] = useState(false)
  const [error, setError] = useState('')
  const [recordError, setRecordError] = useState('')
  const [retryKey, setRetryKey] = useState(0)

  const loadClusters = useCallback(async () => {
    try {
      setLoadingClusters(true)
      setError('')
      const response = await getClusterSummaries()

      if (!response.success) {
        throw new Error(response.message || 'Unable to load cluster summaries.')
      }

      setClusters(response.clusters || [])
    } catch (err) {
      setError(err.message || 'Unable to load cluster summaries.')
    } finally {
      setLoadingClusters(false)
    }
  }, [])

  useEffect(() => {
    loadClusters()
  }, [loadClusters, retryKey])

  const loadRecords = useCallback(async () => {
    if (selectedCluster === '') return

    try {
      setLoadingRecords(true)
      setRecordError('')

      const response = await getClusterRecurrences({
        cluster: selectedCluster,
        ward,
        category,
        page,
        limit: 20
      })

      if (!response.success) {
        throw new Error(response.message || 'Unable to load recurrence records.')
      }

      setRecords(response.records || [])
      setTotalRecords(response.totalRecords || 0)
      setTotalPages(response.totalPages || 0)
    } catch (err) {
      setRecords([])
      setTotalRecords(0)
      setTotalPages(0)
      setRecordError(err.message || 'Unable to load recurrence records.')
    } finally {
      setLoadingRecords(false)
    }
  }, [selectedCluster, ward, category, page])

  useEffect(() => {
    loadRecords()
  }, [loadRecords, retryKey])

  const handleClusterChange = (value) => {
    setSelectedCluster(value)
    setPage(1)
  }

  const handleSearch = () => {
    setWard(searchWard.trim())
    setCategory(searchCategory.trim())
    setPage(1)
  }

  const selectedInfo = CLUSTER_INFO[selectedCluster]

  const distributionData = clusters.map((cluster) => ({
    name: `Cluster ${cluster.Cluster}`,
    cluster: cluster.Cluster,
    count: cluster['Cluster Size'],
    percentage: cluster.Percentage,
    fill: CLUSTER_INFO[cluster.Cluster]?.color || '#82958A'
  }))

  const comparisonData = clusters.map((cluster) => ({
    name: `Cluster ${cluster.Cluster}`,
    complaints: cluster['Mean Total Complaints'],
    activeRatio: Number((cluster['Mean Active Ratio'] * 100).toFixed(2)),
    activeRuns: cluster['Mean Active Runs']
  }))

  if (loadingClusters && clusters.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <RefreshCw className="mx-auto mb-3 animate-spin text-[#668674]" size={28} />
          <p className="text-sm text-[#718078]">Loading cluster analysis...</p>
        </div>
      </div>
    )
  }

  if (error && clusters.length === 0) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
        <p className="font-medium text-red-700">Unable to load cluster analysis</p>
        <p className="mt-2 text-sm text-[#78847C]">{error}</p>
        <button
          onClick={() => setRetryKey((value) => value + 1)}
          className="mt-4 rounded-lg bg-[#304F3E] px-4 py-2 text-sm text-white"
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-8 pb-8">
      {/* Page heading */}
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#78917E]">
          <Layers3 size={15} />
          Recurrence Intelligence
        </div>
        <h1 className="mt-2 text-2xl font-semibold text-[#263C32] md:text-3xl">
          Cluster Analysis
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#78847C]">
          Explore how ward-category recurrence patterns are grouped based on complaint
          volume, activity consistency and recurring behaviour.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {[
            'Algorithm: K-Means',
            '4 Clusters',
            '3 Clustering Features'
          ].map((item) => (
            <span key={item} className="rounded-full border border-[#E0E8DF] bg-[#F5F8F3] px-3 py-1.5 text-xs font-medium text-[#526B5B]">
              {item}
            </span>
          ))}
        </div>
        <p className="mt-2 text-xs text-[#8A948D]">
          Features: Total Complaints, Active Ratio and Active Runs
        </p>
      </div>

      {/* Model performance */}
      <section>
        <SectionHeading
          title="Model Performance"
          description="Evaluation results from the final K-Means clustering model."
        />

        <div className="grid gap-4 md:grid-cols-3">
          {MODEL_METRICS.map((metric) => (
            <MetricCard key={metric.title} metric={metric} />
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-[#E4E9E2] bg-white p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-semibold text-[#263C32]">PCA Explained Variance</h3>
              <p className="mt-1 text-xs text-[#78847C]">
                Two components retain 91.79% of the feature variance.
              </p>
            </div>
            <span className="text-xl font-semibold text-[#52735D]">91.79%</span>
          </div>

          <div className="mt-5 space-y-4">
            {PCA_DATA.map((item) => (
              <div key={item.component}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="font-medium text-[#526359]">{item.component}</span>
                  <span className="text-[#718078]">{item.variance}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[#EDF1EC]">
                  <div
                    className="h-full rounded-full bg-[#71917B]"
                    style={{ width: `${item.variance}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <p className="mt-4 text-xs leading-relaxed text-[#78847C]">
            PCA provides a two-dimensional representation for visualising the feature
            space. The clustering itself uses the three original selected features,
            not these two PCA components.
          </p>
        </div>
      </section>

      {/* Distribution */}
      <section>
        <SectionHeading
          title="Cluster Distribution"
          description="Distribution of the 5,852 ward-category patterns across the four clusters."
        />

        <div className="grid gap-5 lg:grid-cols-5">
          <div className="rounded-xl border border-[#E4E9E2] bg-white p-5 lg:col-span-3">
            <h3 className="mb-4 text-sm font-semibold text-[#526359]">
              Number of Patterns per Cluster
            </h3>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distributionData} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E9EEE8" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#718078' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#87928A' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(value, name) => [formatNumber(value), name]}
                    contentStyle={{ borderRadius: 10, border: '1px solid #E4E9E2' }}
                  />
                  <Bar dataKey="count" name="Patterns" radius={[6, 6, 0, 0]}>
                    {distributionData.map((entry) => (
                      <Cell key={entry.cluster} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-[#E4E9E2] bg-white p-5 lg:col-span-2">
            <h3 className="mb-3 text-sm font-semibold text-[#526359]">
              Cluster Proportions
            </h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distributionData}
                    dataKey="count"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={78}
                    paddingAngle={3}
                  >
                    {distributionData.map((entry) => (
                      <Cell key={entry.cluster} fill={entry.fill} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [formatNumber(value), 'Patterns']} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2">
              {distributionData.map((item) => (
                <div key={item.cluster} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#637269]">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: item.fill }} />
                    {item.name}
                  </div>
                  <span className="font-semibold text-[#344B3D]">
                    {item.percentage?.toFixed(2)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Cluster profiles */}
      <section>
        <SectionHeading
          title="Cluster Profiles"
          description="Statistical characteristics and interpretation of each cluster."
        />

        <div className="grid gap-4 md:grid-cols-2">
          {clusters.map((cluster) => {
            const info = CLUSTER_INFO[cluster.Cluster]

            return (
              <div
                key={cluster.Cluster}
                className="rounded-xl border border-[#E4E9E2] bg-white p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white"
                      style={{ backgroundColor: info?.color }}
                    >
                      {cluster.Cluster}
                    </span>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-[#89948C]">
                        Cluster {cluster.Cluster}
                      </p>
                      <h3 className="mt-0.5 font-semibold text-[#304638]">
                        {info?.title}
                      </h3>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#F1F5F0] px-2.5 py-1 text-xs font-medium text-[#58725F]">
                    {cluster.Percentage?.toFixed(2)}%
                  </span>
                </div>

                <p className="mt-4 min-h-[48px] text-sm leading-relaxed text-[#78847C]">
                  {info?.description}
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg bg-[#F6F8F5] p-3">
                    <p className="text-[11px] text-[#87928A]">Patterns</p>
                    <p className="mt-1 font-semibold text-[#344B3D]">
                      {formatNumber(cluster['Cluster Size'])}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#F6F8F5] p-3">
                    <p className="text-[11px] text-[#87928A]">Mean Complaints</p>
                    <p className="mt-1 font-semibold text-[#344B3D]">
                      {formatNumber(cluster['Mean Total Complaints'])}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#F6F8F5] p-3">
                    <p className="text-[11px] text-[#87928A]">Mean Active Ratio</p>
                    <p className="mt-1 font-semibold text-[#344B3D]">
                      {formatRatio(cluster['Mean Active Ratio'])}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#F6F8F5] p-3">
                    <p className="text-[11px] text-[#87928A]">Mean Active Runs</p>
                    <p className="mt-1 font-semibold text-[#344B3D]">
                      {formatNumber(cluster['Mean Active Runs'])}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Comparison */}
      <section>
        <SectionHeading
          title="Cluster Comparison"
          description="Compare average complaint volume, activity consistency and recurring periods across clusters."
        />

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-xl border border-[#E4E9E2] bg-white p-5">
            <h3 className="mb-4 text-sm font-semibold text-[#526359]">
              Mean Total Complaints
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 8, right: 8, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E9EEE8" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis scale="log" domain={['auto', 'auto']} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value) => [formatNumber(value), 'Mean complaints']} />
                  <Bar dataKey="complaints" name="Mean complaints" radius={[5, 5, 0, 0]}>
                    {comparisonData.map((entry) => (
                      <Cell key={entry.name} fill={CLUSTER_INFO[entry.name.split(' ')[1]]?.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-[#89948C]">
              Logarithmic scale used because complaint volumes differ considerably.
            </p>
          </div>

          <div className="rounded-xl border border-[#E4E9E2] bg-white p-5">
            <h3 className="mb-4 text-sm font-semibold text-[#526359]">
              Mean Activity Measures
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 8, right: 8, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E9EEE8" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="left" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar yAxisId="left" dataKey="activeRatio" name="Active Ratio (%)" fill="#5B9A91" radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="left" dataKey="activeRuns" name="Active Runs" fill="#C58B52" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-[#89948C]">
              Active Ratio is expressed as a percentage. Active Runs represents separate periods of activity.
            </p>
          </div>
        </div>
      </section>

      {/* Pattern explorer */}
      <section>
        <SectionHeading
          title="Cluster Pattern Explorer"
          description="Inspect the actual ward-category recurrence records assigned to a selected cluster."
        />

        <div className="rounded-xl border border-[#E4E9E2] bg-white p-5">
          <div className="grid gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#617168]">
                Select Cluster
              </label>
              <select
                value={selectedCluster}
                onChange={(event) => handleClusterChange(event.target.value)}
                className="w-full rounded-lg border border-[#DCE5DC] bg-white px-3 py-2.5 text-sm text-[#344B3D] outline-none focus:border-[#71917B]"
              >
                {clusters.map((cluster) => (
                  <option key={cluster.Cluster} value={String(cluster.Cluster)}>
                    Cluster {cluster.Cluster} - {CLUSTER_INFO[cluster.Cluster]?.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#617168]">
                Search Ward
              </label>
              <input
                value={searchWard}
                onChange={(event) => setSearchWard(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && handleSearch()}
                placeholder="Enter ward name"
                className="w-full rounded-lg border border-[#DCE5DC] px-3 py-2.5 text-sm outline-none focus:border-[#71917B]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#617168]">
                Search Category
              </label>
              <input
                value={searchCategory}
                onChange={(event) => setSearchCategory(event.target.value)}
                onKeyDown={(event) => event.key === 'Enter' && handleSearch()}
                placeholder="Enter category"
                className="w-full rounded-lg border border-[#DCE5DC] px-3 py-2.5 text-sm outline-none focus:border-[#71917B]"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={handleSearch}
              className="inline-flex items-center gap-2 rounded-lg bg-[#304F3E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#263F32]"
            >
              <Search size={15} />
              Apply Filters
            </button>
            <button
              onClick={() => {
                setSearchWard('')
                setSearchCategory('')
                setWard('')
                setCategory('')
                setPage(1)
              }}
              className="rounded-lg border border-[#DCE5DC] px-4 py-2.5 text-sm font-medium text-[#617168] hover:bg-[#F6F8F5]"
            >
              Clear Filters
            </button>
          </div>

          {selectedInfo && (
            <div className="mt-5 rounded-lg border-l-4 bg-[#F6F8F5] p-4" style={{ borderLeftColor: selectedInfo.color }}>
              <p className="text-sm font-semibold text-[#344B3D]">
                Cluster {selectedCluster}: {selectedInfo.title}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#78847C]">
                {selectedInfo.description}
              </p>
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-[#718078]">
              {loadingRecords ? 'Loading records...' : `${formatNumber(totalRecords)} matching patterns`}
            </p>
            <p className="text-xs text-[#89948C]">
              Showing up to 20 records per page
            </p>
          </div>

          {recordError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
              <p className="text-sm text-red-700">{recordError}</p>
              <button
                onClick={() => setRetryKey((value) => value + 1)}
                className="mt-2 text-sm font-medium text-red-700 underline"
              >
                Retry
              </button>
            </div>
          )}

          <div className="mt-3 overflow-x-auto rounded-lg border border-[#E7ECE6]">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-[#F3F6F1] text-xs uppercase tracking-wide text-[#718078]">
                <tr>
                  <th className="px-4 py-3">Ward Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Complaints</th>
                  <th className="px-4 py-3 text-right">Active Months</th>
                  <th className="px-4 py-3 text-right">Active Ratio</th>
                  <th className="px-4 py-3 text-right">Active Runs</th>
                  <th className="px-4 py-3 text-right">Longest Run</th>
                  <th className="px-4 py-3 text-center">Cluster</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF1EC]">
                {loadingRecords ? (
                  <tr>
                    <td colSpan="8" className="px-4 py-12 text-center text-sm text-[#89948C]">
                      <RefreshCw className="mx-auto mb-2 animate-spin" size={20} />
                      Fetching recurrence records...
                    </td>
                  </tr>
                ) : records.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="px-4 py-12 text-center text-sm text-[#89948C]">
                      No patterns found for the selected cluster and filters.
                    </td>
                  </tr>
                ) : (
                  records.map((record) => (
                    <tr key={record._id} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3 font-medium text-[#344B3D]">
                        {record['Ward Name']}
                      </td>
                      <td className="px-4 py-3 text-[#64746A]">
                        {record.Category}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums text-[#344B3D]">
                        {formatNumber(record['Total Complaints'])}
                      </td>
                      <td className="px-4 py-3 text-right text-[#64746A]">
                        {formatNumber(record['Active Months'])}
                      </td>
                      <td className="px-4 py-3 text-right text-[#64746A]">
                        {formatRatio(record['Active Ratio'])}
                      </td>
                      <td className="px-4 py-3 text-right text-[#64746A]">
                        {formatNumber(record['Active Runs'])}
                      </td>
                      <td className="px-4 py-3 text-right text-[#64746A]">
                        {formatNumber(record['Longest Consecutive Months'])}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className="rounded-md px-2.5 py-1 text-xs font-semibold text-white"
                          style={{ backgroundColor: CLUSTER_INFO[record.Cluster]?.color }}
                        >
                          {record.Cluster}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#89948C]">
              Page {page} of {totalPages || 1}
            </p>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1 || loadingRecords}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DC] px-3 py-2 text-sm text-[#526359] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={16} />
                Previous
              </button>
              <button
                disabled={page >= totalPages || loadingRecords || totalPages === 0}
                onClick={() => setPage((value) => value + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DC] px-3 py-2 text-sm text-[#526359] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Interpretation note */}
      <div className="rounded-xl border border-[#E4E9E2] bg-[#F5F8F3] p-4">
        <div className="flex items-start gap-3">
          <Database size={19} className="mt-0.5 shrink-0 text-[#668674]" />
          <div>
            <h3 className="text-sm font-semibold text-[#344B3D]">
              Understanding the cluster results
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#718078]">
              Cluster numbers are identifiers, not severity rankings. These groups
              describe statistical similarities between ward-category patterns.
              They do not establish that complaints refer to the same physical
              incident. Active Ratio represents the proportion of the observed
              period in which a pattern was active, not the proportion of complaints
              resolved.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ClusterAnalysisPage