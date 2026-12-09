import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  ClipboardList,
  LayoutDashboard,
  Clock
} from 'lucide-react'

import DashboardPage from './pages/DashboardPage'
import RecurrenceIntelligencePage from './pages/RecurrenceIntelligencePage'
import WardIntelligencePage from './pages/WardIntelligencePage'
import CategoryAnalyticsPage from './pages/CategoryAnalyticsPage'
import ClusterAnalysisPage from './pages/ClusterAnalysisPage'
import SimulationPage from './pages/SimulationPage'
import TodaysComplaintsPage from './pages/TodaysComplaintsPage'

const navItems = [
  { label: "Today's Complaints", path: '/today', icon: ClipboardList },
  { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Recurrence Intelligence', path: '/recurrence', icon: AlertTriangle },
  { label: 'Ward Intelligence', path: '/ward', icon: Building2 },
  { label: 'Category Analytics', path: '/category', icon: Activity },
  { label: 'Cluster Analysis', path: '/clusters', icon: BarChart3 },
  { label: 'Simulation', path: '/simulation', icon: Clock }
]

function AppLayout() {
  const location = useLocation()

  return (
    <div className="min-h-screen bg-[#F5F7F3]">
      <header className="sticky top-0 z-50 border-b border-white/15 bg-[#17392B] text-white shadow-lg">
        <div className="relative isolate overflow-hidden">
          <img
            src="/plant-banner.svg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 h-full w-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#17392B]/60 via-[#204833]/50 to-[#17392B]/60" />
          <div className="relative mx-auto flex max-w-[1800px] flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <div className="shrink-0">
              <h1 className="text-3xl font-extrabold tracking-tight text-white">
                CivicSetu
              </h1>
              <p className="text-xs font-medium tracking-wide text-emerald-100/90">
                Civic Recurrence Intelligence
              </p>
            </div>

            <nav
              aria-label="Main navigation"
              className="flex min-w-0 gap-1 overflow-x-auto pb-1 lg:justify-end"
            >
              {navItems.map(({ label, path, icon: Icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  className={({ isActive }) =>
                    `flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                      isActive
                        ? 'border-white/30 bg-white/20 font-semibold text-white shadow-sm'
                        : 'border-transparent text-white/90 hover:border-white/15 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <Icon size={17} />
                  <span className="whitespace-nowrap">{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      </header>

      <main className={`min-w-0 w-full p-4 sm:p-6 lg:p-8 ${location.pathname === '/today' ? 'today-page-main' : ''}`}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/today" element={<TodaysComplaintsPage />} />
          <Route path="/recurrence" element={<RecurrenceIntelligencePage />} />
          <Route path="/ward" element={<WardIntelligencePage />} />
          <Route path="/category" element={<CategoryAnalyticsPage />} />
          <Route path="/clusters" element={<ClusterAnalysisPage />} />
          <Route path="/simulation" element={<SimulationPage />} />
          <Route path="*" element={<DashboardPage />} />
        </Routes>
      </main>
    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AppLayout />
    </BrowserRouter>
  )
}

export default App