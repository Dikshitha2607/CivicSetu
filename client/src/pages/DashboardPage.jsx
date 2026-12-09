import { useEffect, useState } from 'react'
import { Activity, BarChart3, Building2, ClipboardList, Layers3, RefreshCw } from 'lucide-react'
import {
  BarChart, Bar, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts'
import { getDashboardStats, getClusterSummaries, getTopRecurrences } from '../services/backendApi'

const COLORS = ['#A8B99A', '#D4B879', '#789B83', '#174D3A']

const formatNumber = (value) => Number(value || 0).toLocaleString('en-IN')

const clusterNames = {
  0: 'Low-volume intermittent',
  1: 'Very low-volume consistent',
  2: 'Moderate-volume frequent',
  3: 'High-volume persistent'
}

function StatCard({ icon: Icon, label, value, description }) {
  return (
    <div className="rounded-2xl border border-[#E5E8DE] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[#68756B]">{label}</p>
        <div className="rounded-xl bg-[#EDF2E9] p-2.5 text-[#174D3A]">
          <Icon size={19} />
        </div>
      </div>
      <p className="mt-5 text-3xl font-semibold tracking-tight text-[#174D3A]">
        {value}
      </p>
      <p className="mt-2 text-xs text-[#7B857B]">{description}</p>
    </div>
  )
}

export default function DashboardPage() {
  const [stats, setStats] = useState(null)
  const [clusters, setClusters] = useState([])
  const [recurrences, setRecurrences] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadDashboard() {
      try {
        setLoading(true)
        setError('')

        const [statsResult, clusterResult, recurrenceResult] = await Promise.all([
          getDashboardStats(),
          getClusterSummaries(),
          getTopRecurrences()
        ])

        if (!statsResult.success || !clusterResult.success || !recurrenceResult.success) {
          throw new Error('Unable to retrieve all dashboard information.')
        }

        setStats(statsResult.stats)
        setClusters(clusterResult.clusters)
        setRecurrences(recurrenceResult.records)
      } catch (err) {
        setError(err.message || 'Could not connect to the CivicSetu backend.')
      } finally {
        setLoading(false)
      }
    }

    loadDashboard()
  }, [])

  if (loading) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="text-center">
          <RefreshCw className="mx-auto animate-spin text-[#174D3A]" size={30} />
          <p className="mt-4 text-sm text-[#68756B]">Loading CivicSetu intelligence...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6">
        <h2 className="font-semibold text-red-800">Dashboard connection failed</h2>
        <p className="mt-2 text-sm text-red-700">{error}</p>
        <p className="mt-2 text-xs text-red-600">
          Check whether the backend server is running on port 5000.
        </p>
      </div>
    )
  }

  const distribution = clusters.map((cluster) => ({
    name: `Cluster ${cluster.Cluster}`,
    size: cluster['Cluster Size'],
    percentage: cluster.Percentage,
    interpretation: cluster['Cluster Interpretation'] || clusterNames[cluster.Cluster]
  }))

  const cards = [
    {
      label: 'Historical complaints',
      value: formatNumber(stats.totalComplaints),
      icon: ClipboardList,
      description: 'Records represented in the cleaned dataset'
    },
    {
      label: 'Ward-category patterns',
      value: formatNumber(stats.totalPatterns),
      icon: Activity,
      description: 'Unique combinations analysed'
    },
    {
      label: 'Wards represented',
      value: formatNumber(stats.wardCount),
      icon: Building2,
      description: 'Distinct wards in the analysis'
    },
    {
      label: 'Issue categories',
      value: formatNumber(stats.categoryCount),
      icon: BarChart3,
      description: 'Distinct civic issue categories'
    },
    {
      label: 'Average active ratio',
      value: `${(stats.averageActiveRatio * 100).toFixed(1)}%`,
      icon: Layers3,
      description: 'Average proportion of active months per pattern'
    }
  ]

  return (
    <div className="space-y-7 pb-10">

      {/* Header */}
      <section className="relative overflow-hidden rounded-3xl bg-[#174D3A] p-7 text-white md:p-9">
        <div className="relative z-10">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#C5D5C5]">
            CivicSetu / Authority intelligence
          </p>
          <h1 className="mt-4 text-3xl font-semibold md:text-4xl">
            Understand recurring civic issues.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#E0E9DF]">
            A data-driven overview of historical grievance patterns across
            wards and civic categories, powered by recurrence analysis and
            machine learning.
          </p>
        </div>
        <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border-[35px] border-white/5" />
        <div className="pointer-events-none absolute -bottom-32 right-28 h-64 w-64 rounded-full border-[35px] border-white/5" />
      </section>

      {/* Historical data notice */}
      <div className="flex flex-col gap-2 rounded-xl border border-[#E7D9B8] bg-[#FBF7EC] px-5 py-4 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-sm font-semibold text-[#69552D]">Historical dataset analysis</p>
          <p className="mt-1 text-xs text-[#796B4C]">
            Dataset coverage: 22 November 2021 – 21 August 2026.
            These results are not live complaint updates.
          </p>
        </div>
        <span className="w-fit rounded-full bg-[#F0E5C9] px-3 py-1.5 text-xs font-medium text-[#69552D]">
          Historical data
        </span>
      </div>

      {/* Statistics */}
      <section>
        <div className="mb-4">
          <h2 className="text-lg font-semibold text-[#263D30]">Analysis at a glance</h2>
          <p className="mt-1 text-xs text-[#788279]">Overall statistics from the recurrence dataset</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {cards.map((card) => (
            <StatCard key={card.label} {...card} />
          ))}
        </div>
      </section>

      {/* Cluster analysis */}
      <section className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-2xl border border-[#E5E8DE] bg-white p-6">
          <div className="mb-6">
            <h2 className="text-lg font-semibold text-[#174D3A]">Recurrence cluster distribution</h2>
            <p className="mt-1 text-xs text-[#788279]">
              Distribution of 5,852 ward-category patterns across four K-Means clusters
            </p>
          </div>

          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distribution} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E9EDE6" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(value) => formatNumber(value)} />
                <Bar dataKey="size" name="Patterns" radius={[7, 7, 0, 0]}>
                  {distribution.map((entry, index) => (
                    <Cell key={entry.name} fill={COLORS[index]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E8DE] bg-white p-6">
          <h2 className="text-lg font-semibold text-[#174D3A]">Cluster composition</h2>
          <p className="mt-1 text-xs text-[#788279]">Share of patterns in each cluster</p>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distribution}
                  dataKey="size"
                  nameKey="name"
                  innerRadius={65}
                  outerRadius={100}
                  paddingAngle={3}
                >
                  {distribution.map((entry, index) => (
                    <Cell key={entry.name} fill={COLORS[index]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => formatNumber(value)} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-3">
            {distribution.map((cluster, index) => (
              <div key={cluster.name} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS[index] }} />
                  <span className="text-[#526056]">{cluster.name}</span>
                </div>
                <span className="font-semibold text-[#263D30]">
                  {cluster.percentage.toFixed(2)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Cluster interpretation */}
      <section className="rounded-2xl border border-[#E5E8DE] bg-white p-6">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-[#174D3A]">Understanding the four clusters</h2>
          <p className="mt-1 text-xs text-[#788279]">
            Interpretations based on the observed cluster profiles
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {distribution.map((cluster, index) => (
            <div key={cluster.name} className="rounded-xl bg-[#F7F8F3] p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#263D30]">{cluster.name}</span>
                <span className="text-xs text-[#788279]">{formatNumber(cluster.size)} patterns</span>
              </div>
              <p className="mt-3 text-sm leading-6 text-[#59675D]">
                {cluster.interpretation}
              </p>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[#E4E9E0]">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${cluster.percentage}%`, backgroundColor: COLORS[index] }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Highest recurrence patterns */}
      <section className="rounded-2xl border border-[#E5E8DE] bg-white p-6">
        <div className="mb-5">
          <h2 className="text-lg font-semibold text-[#174D3A]">Highest complaint-volume patterns</h2>
          <p className="mt-1 text-xs text-[#788279]">
            Top ward-category combinations ranked by historical complaint count
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5E8DE] text-xs uppercase tracking-wide text-[#788279]">
                <th className="px-3 py-3">Ward</th>
                <th className="px-3 py-3">Category</th>
                <th className="px-3 py-3">Complaints</th>
                <th className="px-3 py-3">Active months</th>
                <th className="px-3 py-3">Cluster</th>
              </tr>
            </thead>
            <tbody>
              {recurrences.map((item) => (
                <tr key={item._id} className="border-b border-[#F0F1EC] last:border-0">
                  <td className="px-3 py-4 font-medium text-[#263D30]">{item['Ward Name']}</td>
                  <td className="px-3 py-4 text-[#59675D]">{item.Category}</td>
                  <td className="px-3 py-4 font-semibold text-[#174D3A]">
                    {formatNumber(item['Total Complaints'])}
                  </td>
                  <td className="px-3 py-4 text-[#59675D]">{item['Active Months']}</td>
                  <td className="px-3 py-4">
                    <span className="rounded-full bg-[#EDF2E9] px-3 py-1 text-xs font-medium text-[#174D3A]">
                      Cluster {item.Cluster}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-center text-xs text-[#879087]">
        CivicSetu · Historical recurrence intelligence · K-Means clustering
      </p>
    </div>
  )
}