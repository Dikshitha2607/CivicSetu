import { useEffect, useMemo, useState } from 'react'
import { Activity, Layers3, ClipboardList, MapPin, RefreshCw } from 'lucide-react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell
} from 'recharts'
import { getCategoryList, getRecurrences } from '../services/backendApi'

const COLORS = ['#A8B99A', '#D4B879', '#789B83', '#174D3A']
const formatNumber = (value) => Number(value || 0).toLocaleString('en-IN')

export default function CategoryAnalyticsPage() {
  const [categories, setCategories] = useState([])
  const [selectedCategory, setSelectedCategory] = useState('')
  const [records, setRecords] = useState([])
  const [loadingCategories, setLoadingCategories] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadCategories() {
      try {
        setLoadingCategories(true)
        const result = await getCategoryList()

        if (!result.success) throw new Error('Unable to load categories.')

        setCategories(result.categories)

        if (result.categories.length) {
          setSelectedCategory(result.categories[0])
        }
      } catch (err) {
        setError(err.message)
      } finally {
        setLoadingCategories(false)
      }
    }

    loadCategories()
  }, [])

  useEffect(() => {
    if (!selectedCategory) return

    async function loadCategoryData() {
      try {
        setLoading(true)
        setError('')

        const result = await getRecurrences({
          category: selectedCategory,
          page: 1,
          limit: 100,
          sortBy: 'Total Complaints',
          order: 'desc'
        })

        if (!result.success) throw new Error('Unable to load category analysis.')

        setRecords(result.records)
      } catch (err) {
        setError(err.message)
        setRecords([])
      } finally {
        setLoading(false)
      }
    }

    loadCategoryData()
  }, [selectedCategory])

  const stats = useMemo(() => ({
    patterns: records.length,
    complaints: records.reduce((sum, item) => sum + item['Total Complaints'], 0),
    wards: new Set(records.map((item) => item['Ward Name'])).size,
    averageRatio: records.length
      ? records.reduce((sum, item) => sum + item['Active Ratio'], 0) / records.length
      : 0
  }), [records])

  const clusterData = useMemo(() => [0, 1, 2, 3].map((cluster) => ({
    name: `Cluster ${cluster}`,
    count: records.filter((item) => item.Cluster === cluster).length
  })), [records])

  return (
    <div className="space-y-7 pb-10">
      <section>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#829080]">
          CivicSetu / Intelligence
        </p>
        <h1 className="mt-3 text-3xl font-semibold text-[#174D3A]">
          Category Analytics
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#68756B]">
          Examine how individual civic issue categories recur across wards.
          Compare historical complaint volumes, identify affected wards and
          understand the recurrence patterns within each category.
        </p>
      </section>

      <section className="rounded-2xl border border-[#E5E8DE] bg-white p-5">
        <label className="mb-2 block text-sm font-semibold text-[#263D30]">
          Select a civic category
        </label>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          disabled={loadingCategories}
          className="w-full rounded-xl border border-[#E2E7DE] bg-white px-4 py-3 text-sm text-[#263D30] outline-none focus:border-[#789B83] md:max-w-xl"
        >
          {loadingCategories && <option>Loading categories...</option>}
          {categories.map((category) => (
            <option key={category} value={category}>{category}</option>
          ))}
        </select>
        <p className="mt-2 text-xs text-[#879087]">
          {categories.length} categories available in the historical dataset
        </p>
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-64 items-center justify-center text-sm text-[#788279]">
          <RefreshCw size={18} className="mr-2 animate-spin" />
          Loading category intelligence...
        </div>
      ) : (
        <>
          <section className="rounded-2xl bg-[#174D3A] p-6 text-white">
            <p className="text-xs uppercase tracking-wider text-[#C5D5C5]">
              Selected category
            </p>
            <h2 className="mt-2 text-2xl font-semibold">{selectedCategory}</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[#E0E9DF]">
              Historical recurrence analysis of this category across the wards
              represented in the dataset. Each record represents one
              ward-category pattern.
            </p>
          </section>

          <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                label: 'Ward-category patterns',
                value: formatNumber(stats.patterns),
                icon: Layers3
              },
              {
                label: 'Historical complaints',
                value: formatNumber(stats.complaints),
                icon: ClipboardList
              },
              {
                label: 'Wards affected',
                value: formatNumber(stats.wards),
                icon: MapPin
              },
              {
                label: 'Average active ratio',
                value: `${(stats.averageRatio * 100).toFixed(1)}%`,
                icon: Activity
              }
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
            <div className="rounded-2xl border border-[#E5E8DE] bg-white p-6">
              <h2 className="font-semibold text-[#174D3A]">
                Pattern distribution by cluster
              </h2>
              <p className="mt-1 text-xs text-[#788279]">
                Ward-category patterns assigned to each cluster
              </p>
              <div className="mt-5 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={clusterData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E9EDE6" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="Patterns" radius={[7, 7, 0, 0]}>
                      {clusterData.map((item, index) => (
                        <Cell key={item.name} fill={COLORS[index]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5E8DE] bg-white p-6">
              <h2 className="font-semibold text-[#174D3A]">
                Highest-volume wards
              </h2>
              <p className="mt-1 text-xs text-[#788279]">
                Wards ranked by complaint volume for this category
              </p>
              <div className="mt-5 space-y-5">
                {records.slice(0, 8).map((item) => {
                  const max = records[0]?.['Total Complaints'] || 1

                  return (
                    <div key={item._id}>
                      <div className="mb-2 flex justify-between gap-3 text-sm">
                        <span className="font-medium text-[#46564A]">
                          {item['Ward Name']}
                        </span>
                        <span className="shrink-0 font-semibold text-[#174D3A]">
                          {formatNumber(item['Total Complaints'])}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#E9EDE6]">
                        <div
                          className="h-full rounded-full bg-[#47745A]"
                          style={{
                            width: `${(item['Total Complaints'] / max) * 100}%`
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
                {records.length === 0 && (
                  <p className="text-sm text-[#788279]">No patterns found.</p>
                )}
              </div>
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-[#E5E8DE] bg-white">
            <div className="border-b border-[#E5E8DE] p-5">
              <h2 className="font-semibold text-[#174D3A]">
                Category recurrence details
              </h2>
              <p className="mt-1 text-xs text-[#788279]">
                Ward-level recurrence metrics for the selected category
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="bg-[#F7F8F3] text-xs uppercase tracking-wide text-[#788279]">
                  <tr>
                    <th className="px-5 py-4">Ward</th>
                    <th className="px-5 py-4">Complaints</th>
                    <th className="px-5 py-4">Active months</th>
                    <th className="px-5 py-4">Longest consecutive months</th>
                    <th className="px-5 py-4">Active ratio</th>
                    <th className="px-5 py-4">Cluster</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((item) => (
                    <tr key={item._id} className="border-t border-[#F0F1EC] hover:bg-[#FAFBF8]">
                      <td className="px-5 py-4 font-medium text-[#263D30]">
                        {item['Ward Name']}
                      </td>
                      <td className="px-5 py-4 font-semibold text-[#174D3A]">
                        {formatNumber(item['Total Complaints'])}
                      </td>
                      <td className="px-5 py-4 text-[#59675D]">
                        {item['Active Months']}
                      </td>
                      <td className="px-5 py-4 text-[#59675D]">
                        {item['Longest Consecutive Months']}
                      </td>
                      <td className="px-5 py-4 text-[#59675D]">
                        {(item['Active Ratio'] * 100).toFixed(1)}%
                      </td>
                      <td className="px-5 py-4 text-[#59675D]">
                        Cluster {item.Cluster}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      <p className="text-center text-xs text-[#879087]">
        Historical dataset coverage: 22 November 2021 – 21 August 2026
      </p>
    </div>
  )
}