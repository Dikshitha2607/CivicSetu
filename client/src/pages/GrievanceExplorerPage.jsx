import { useMemo, useState } from 'react'
import { getGrievanceRecords } from '../services/api'

export default function GrievanceExplorerPage() {
  const records = useMemo(() => getGrievanceRecords(), [])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [ward, setWard] = useState('All')
  const [status, setStatus] = useState('All')
  const [page, setPage] = useState(1)
  const pageSize = 12

  const categories = ['All', ...new Set(records.map((record) => record.Category).filter(Boolean))]
  const wards = ['All', ...new Set(records.map((record) => record['Ward Name']).filter(Boolean))]
  const statuses = ['All', ...new Set(records.map((record) => record['Grievance Status']).filter(Boolean))]

  const filtered = records.filter((record) => {
    const matchesQuery = `${record['Complaint ID']} ${record.Category} ${record['Sub Category']} ${record['Ward Name']} ${record['Staff Name']}`.toLowerCase().includes(query.toLowerCase())
    const matchesCategory = category === 'All' || record.Category === category
    const matchesWard = ward === 'All' || record['Ward Name'] === ward
    const matchesStatus = status === 'All' || record['Grievance Status'] === status
    return matchesQuery && matchesCategory && matchesWard && matchesStatus
  })

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize)

  return (
    <div className="space-y-8">
      <div className="rounded-[2rem] bg-[#174D3A] p-6 text-white shadow-sm">
        <p className="text-sm uppercase tracking-[0.2em] text-[#dfe9e0]">Historical grievance explorer</p>
        <h1 className="mt-2 text-3xl font-bold">Search & review available records</h1>
      </div>

      <div className="rounded-[2rem] border border-[#dfe9e0] bg-white p-6 shadow-sm">
        <div className="grid gap-4 md:grid-cols-5">
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search complaint, category or staff" className="md:col-span-2 rounded-xl border border-[#dfe9e0] bg-[#F7F8F2] p-3 text-[#26352D] outline-none focus:border-[#174D3A]" />
          <select value={category} onChange={(event) => setCategory(event.target.value)} className="rounded-xl border border-[#dfe9e0] bg-[#F7F8F2] p-3 text-[#26352D] outline-none focus:border-[#174D3A]">
            {categories.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
          <select value={ward} onChange={(event) => setWard(event.target.value)} className="rounded-xl border border-[#dfe9e0] bg-[#F7F8F2] p-3 text-[#26352D] outline-none focus:border-[#174D3A]">
            {wards.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-xl border border-[#dfe9e0] bg-[#F7F8F2] p-3 text-[#26352D] outline-none focus:border-[#174D3A]">
            {statuses.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-[2rem] border border-[#dfe9e0] bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left">
            <thead className="bg-[#E5F1E8] text-sm font-semibold text-[#174D3A]">
              <tr>
                <th className="px-4 py-3">Complaint ID</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Ward</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Staff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dfe9e0]">
              {paged.map((record) => (
                <tr key={record['Complaint ID']} className="text-sm text-[#26352D]">
                  <td className="px-4 py-3">{record['Complaint ID']}</td>
                  <td className="px-4 py-3">{record.Category}</td>
                  <td className="px-4 py-3">{record['Ward Name']}</td>
                  <td className="px-4 py-3">{record['Grievance Date']}</td>
                  <td className="px-4 py-3">{record['Grievance Status']}</td>
                  <td className="px-4 py-3">{record['Staff Name']}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-[2rem] border border-[#dfe9e0] bg-white p-4 shadow-sm">
        <p className="text-sm text-[#26352D]">Showing {Math.min(filtered.length, (page - 1) * pageSize + 1)}–{Math.min(filtered.length, page * pageSize)} of {filtered.length}</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-xl border border-[#dfe9e0] bg-[#F7F8F2] px-3 py-2 text-sm font-medium text-[#174D3A] disabled:opacity-50" disabled={page === 1}>Previous</button>
          <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="rounded-xl border border-[#dfe9e0] bg-[#174D3A] px-3 py-2 text-sm font-medium text-white disabled:opacity-50" disabled={page === totalPages}>Next</button>
        </div>
      </div>
    </div>
  )
}
