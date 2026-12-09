import { ArrowRight, Building2, ChartNoAxesCombined, ShieldCheck, Trees, Users } from 'lucide-react'
import { motion } from 'framer-motion'
import { getDashboardOverview, getPersonnelAnalytics } from '../services/api'

const overview = getDashboardOverview()
const personnel = getPersonnelAnalytics()

const navItems = [
  { label: 'Overview', href: '#overview' },
  { label: 'Recurrence Intelligence', href: '#recurrence' },
  { label: 'Ward Analytics', href: '#ward-analytics' },
  { label: 'Personnel Intelligence', href: '#personnel' },
  { label: 'Simulation', href: '#simulation' },
]

export default function LandingPage() {
  return (
    <div className="bg-[#F7F8F2] text-[#26352D]">
      <header className="sticky top-0 z-40 border-b border-[#dfe9e0] bg-[#F7F8F2]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#174D3A] text-white shadow-sm">
              <Building2 size={18} />
            </div>
            <div>
              <div className="text-lg font-semibold">CivicSetu</div>
            </div>
          </div>
          <nav className="hidden items-center gap-8 text-sm font-medium md:flex">
            {navItems.map((item) => (
              <a key={item.label} href={item.href} className="text-[#26352D]/80 transition hover:text-[#174D3A]">
                {item.label}
              </a>
            ))}
          </nav>
          <a href="/dashboard" className="inline-flex items-center gap-2 rounded-full bg-[#174D3A] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#123d2f]">
            Open Dashboard
            <ArrowRight size={16} />
          </a>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24 lg:px-8">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <span className="mb-4 inline-flex rounded-full border border-[#bfd4c0] bg-[#E5F1E8] px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#174D3A]">
              Civic intelligence
            </span>
            <h1 className="max-w-xl text-4xl font-bold tracking-tight text-[#174D3A] sm:text-5xl lg:text-6xl">
              From Civic Complaints to Civic Intelligence.
            </h1>
            <p className="mt-6 max-w-xl text-lg text-[#3d4b46]">
              An intelligent approach to understanding recurring urban challenges, identifying geographical patterns and supporting proactive civic maintenance.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <a href="#recurrence" className="rounded-full bg-[#174D3A] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#123d2f]">Explore Intelligence</a>
              <a href="/dashboard" className="rounded-full border border-[#174D3A] bg-white px-6 py-3 text-sm font-semibold text-[#174D3A] transition hover:bg-[#E5F1E8]">View Dashboard</a>
            </div>
            <div className="mt-10 grid gap-4 sm:grid-cols-3">
              {[
                'Identify recurring civic issues.',
                'Understand ward-level patterns.',
                'Support data-driven decisions.',
              ].map((value) => (
                <div key={value} className="rounded-2xl border border-[#dfe9e0] bg-white/80 p-4 shadow-sm">
                  <div className="mb-2 h-2 w-12 rounded-full bg-[#A8C3A0]" />
                  <p className="text-sm text-[#26352D]">{value}</p>
                </div>
              ))}
            </div>
          </motion.div>

          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6 }} className="relative">
            <div className="overflow-hidden rounded-[2rem] border border-[#dfe9e0] bg-white shadow-xl">
              <img
                src="https://images.unsplash.com/photo-1536924940846-227afb31e2a5?auto=format&fit=crop&w=1200&q=80"
                alt="Urban infra"
                className="h-[520px] w-full object-cover"
              />
            </div>
            <div className="absolute -bottom-6 left-6 right-6 rounded-2xl border border-[#dfe9e0] bg-white/90 p-4 shadow-lg backdrop-blur-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-[#174D3A]">Urban signal score</p>
                  <p className="mt-1 text-2xl font-bold text-[#174D3A]">{overview.recurringCombos}</p>
                </div>
                <div className="rounded-xl bg-[#E5F1E8] p-3 text-[#174D3A]">
                  <ChartNoAxesCombined size={22} />
                </div>
              </div>
            </div>
          </motion.div>
        </section>

        <section id="overview" className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { label: 'Historical records', value: overview.totalRecords.toLocaleString(), icon: <ShieldCheck size={18} /> },
              { label: 'Wards represented', value: overview.wards.toLocaleString(), icon: <Trees size={18} /> },
              { label: 'Distinct staff', value: overview.staffMembers.toLocaleString(), icon: <Users size={18} /> },
            ].map((stat) => (
              <div key={stat.label} className="rounded-2xl border border-[#dfe9e0] bg-white p-6 shadow-sm">
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#E5F1E8] text-[#174D3A]">{stat.icon}</div>
                <p className="text-3xl font-bold text-[#174D3A]">{stat.value}</p>
                <p className="mt-2 text-sm text-[#3d4b46]">{stat.label}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="personnel" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mb-8 max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#174D3A]">Personnel & governance</p>
            <h2 className="mt-2 text-3xl font-bold text-[#174D3A]">Historical administrative associations in context</h2>
          </div>
          <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-[2rem] border border-[#dfe9e0] bg-white p-8 shadow-sm">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl bg-[#E5F1E8] p-5">
                  <div className="text-sm text-[#174D3A]">Distinct staff</div>
                  <div className="mt-2 text-3xl font-bold text-[#174D3A]">{overview.staffMembers}</div>
                </div>
                <div className="rounded-2xl bg-[#F7F8F2] p-5">
                  <div className="text-sm text-[#174D3A]">Designation coverage</div>
                  <div className="mt-2 text-lg font-semibold text-[#26352D]">{new Set(personnel.map((person) => person.designation)).size} designations reflected</div>
                </div>
                <div className="rounded-2xl bg-[#F7F8F2] p-5">
                  <div className="text-sm text-[#174D3A]">Grievance records associated</div>
                  <div className="mt-2 text-3xl font-bold text-[#174D3A]">{personnel.reduce((sum, person) => sum + person.records, 0)}</div>
                </div>
                <div className="rounded-2xl bg-[#E5F1E8] p-5">
                  <div className="text-sm text-[#174D3A]">Category associations</div>
                  <div className="mt-2 text-lg font-semibold text-[#26352D]">Across civic categories in historical records</div>
                </div>
              </div>
            </div>
            <div className="rounded-[2rem] border border-[#dfe9e0] bg-[#174D3A] p-8 text-white shadow-sm">
              <p className="text-sm uppercase tracking-[0.2em] text-[#dfe9e0]">Governance lens</p>
              <p className="mt-4 text-lg leading-8 text-[#F7F8F2]">
                CivicSetu supports authorities in understanding historical grievance associations, workload concentration and recurring issue patterns without implying performance ratings or individual accountability beyond the administrative record context.
              </p>
            </div>
          </div>
        </section>

        <section id="recurrence" className="bg-[#E5F1E8] py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 max-w-2xl">
              <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#174D3A]">How it works</p>
              <h2 className="mt-2 text-3xl font-bold text-[#174D3A]">A structured intelligence workflow</h2>
            </div>
            <div className="grid gap-6 md:grid-cols-3">
              {[
                { title: 'Historical Data', text: 'Analyse available grievance records from the municipal dataset to understand patterns over time.', step: '01' },
                { title: 'Intelligence Engine', text: 'Identify repeated issue activity, ward clustering and temporal intensity signals.', step: '02' },
                { title: 'Actionable Insights', text: 'Support municipal decisions around maintenance planning and follow-up prioritisation.', step: '03' },
              ].map((item) => (
                <motion.div key={item.step} whileHover={{ y: -4 }} className="rounded-[2rem] border border-[#dfe9e0] bg-white p-7 shadow-sm">
                  <div className="mb-4 text-sm font-bold text-[#174D3A]">{item.step}</div>
                  <h3 className="text-2xl font-semibold text-[#174D3A]">{item.title}</h3>
                  <p className="mt-4 text-[#3d4b46]">{item.text}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        <section id="simulation" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="rounded-[2rem] border border-[#dfe9e0] bg-[#174D3A] p-8 text-white shadow-sm">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.2em] text-[#dfe9e0]">Simulation</p>
                <h2 className="mt-2 text-3xl font-bold">SIMULATED REAL-TIME ANALYSIS</h2>
              </div>
              <a href="/simulation" className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[#174D3A] transition hover:bg-[#E5F1E8]">
                Explore simulation
                <ArrowRight size={16} />
              </a>
            </div>
            <p className="mt-5 max-w-2xl text-[#edf4ee]">
              This feature uses historical grievance records and a configurable reference date to demonstrate how CivicSetu would analyse civic issue patterns at a selected point in time. It does not represent live government grievance data.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#dfe9e0] bg-white/60">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-4 lg:px-8">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#174D3A] text-white">
                <Building2 size={18} />
              </div>
              <span className="text-xl font-semibold text-[#174D3A]">CivicSetu</span>
            </div>
            <p className="mt-4 text-sm leading-6 text-[#3d4b46]">
              CivicSetu is an authority-oriented civic intelligence platform designed to surface recurring urban patterns from historical grievance records.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-[#174D3A]">Purpose</h3>
            <p className="mt-4 text-sm leading-6 text-[#3d4b46]">
              Support proactive maintenance planning by analysing historical complaints, categories and ward-level recurrence patterns.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-[#174D3A]">Links</h3>
            <ul className="mt-4 space-y-2 text-sm text-[#3d4b46]">
              <li><a href="/dashboard">Dashboard</a></li>
              <li><a href="/recurrence">Recurrence intelligence</a></li>
              <li><a href="/ward">Ward analytics</a></li>
              <li><a href="/personnel">Personnel intelligence</a></li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-[#174D3A]">Disclaimer</h3>
            <p className="mt-4 text-sm leading-6 text-[#3d4b46]">
              Dataset coverage reflects the available historical grievance records and is intended for academic prototype evaluation.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
