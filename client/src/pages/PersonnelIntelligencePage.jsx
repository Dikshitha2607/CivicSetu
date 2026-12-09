import { useMemo, useState } from 'react'
import { BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getPersonnelAnalytics } from '../services/api'

export default function PersonnelIntelligencePage() {
  const personnelData = useMemo(() => getPersonnelAnalytics(), [])
  const [selectedStaff, setSelectedStaff] = useState(personnelData[0]?.name || '')

  const selected = personnelData.find((person) => person.name === selectedStaff) || personnelData[0]

  return (
    <div className="space-y-8">
      <div className="rounded-[2rem] bg-[#174D3A] p-6 text-white shadow-sm">
        <p className="text-sm uppercase tracking-[0.2em] text-[#dfe9e0]">Personnel intelligence</p>
        <h1 className="mt-2 text-3xl font-bold">Administrative association analytics</h1>
      </div>

      <div className="rounded-[2rem] border border-[#dfe9e0] bg-white p-6 shadow-sm">
        <label className="mb-3 block text-sm font-medium text-[#174D3A]">Select staff member</label>
        <select value={selectedStaff} onChange={(event) => setSelectedStaff(event.target.value)} className="w-full rounded-xl border border-[#dfe9e0] bg-[#F7F8F2] p-3 text-[#26352D] outline-none focus:border-[#174D3A]">
          {personnelData.map((person) => (
            <option key={person.name} value={person.name}>{person.name}</option>
          ))}
        </select>
      </div>

      {selected && (
        <>
          <div className="grid gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-[#dfe9e0] bg-white p-5 shadow-sm">
              <p className="text-sm text-[#174D3A]">Staff name</p>
              <p className="mt-2 text-xl font-bold text-[#174D3A]">{selected.name}</p>
            </div>
            <div className="rounded-2xl border border-[#dfe9e0] bg-white p-5 shadow-sm">
              <p className="text-sm text-[#174D3A]">Designation</p>
              <p className="mt-2 text-lg font-semibold text-[#26352D]">{selected.designation}</p>
            </div>
            <div className="rounded-2xl border border-[#dfe9e0] bg-white p-5 shadow-sm">
              <p className="text-sm text-[#174D3A]">Associated records</p>
              <p className="mt-2 text-3xl font-bold text-[#174D3A]">{selected.records}</p>
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <div className="rounded-[2rem] border border-[#dfe9e0] bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-xl font-semibold text-[#174D3A]">Category associations</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={selected.categories.slice(0, 8)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#dfe9e0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#287A52" radius={[10, 10, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-[2rem] border border-[#dfe9e0] bg-white p-6 shadow-sm">
              <h2 className="mb-4 text-xl font-semibold text-[#174D3A]">Ward associations</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={selected.wards.slice(0, 8)} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#dfe9e0" />
                    <XAxis type="number" allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#A8C3A0" radius={[0, 10, 10, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
