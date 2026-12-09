
const API_BASE_URL = `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api`

async function fetchData(endpoint, options = {}) {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, options)

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null)
    throw new Error(errorBody?.message || `API request failed: ${response.status}`)
  }

  return response.json()
}

// Dashboard APIs
export const getDashboardStats = () => fetchData('/dashboard/stats')
export const getClusterSummaries = (options = {}) => fetchData('/clusters', options)
export const getTopRecurrences = () =>
  fetchData('/recurrences?limit=10&sortBy=Total%20Complaints&order=desc')

// Recurrence APIs
export const getRecurrences = ({
  ward = '',
  category = '',
  cluster = '',
  page = 1,
  limit = 15,
  sortBy = 'Total Complaints',
  order = 'desc',
  signal
} = {}) => {
  const params = new URLSearchParams({
    page,
    limit,
    sortBy,
    order
  })

  if (ward) params.set('ward', ward)
  if (category) params.set('category', category)
  if (cluster !== '') params.set('cluster', cluster)

  return fetchData(`/recurrences?${params.toString()}`, { signal })
}

// Fetch records belonging to a particular cluster
export const getClusterRecurrences = ({
  cluster,
  ward = '',
  category = '',
  page = 1,
  limit = 20,
  signal
}) => {
  const params = new URLSearchParams({
    cluster: String(cluster),
    page: String(page),
    limit: String(limit),
    sortBy: 'Total Complaints',
    order: 'desc'
  })

  if (ward.trim()) params.set('ward', ward.trim())
  if (category.trim()) params.set('category', category.trim())

  return fetchData(`/recurrences?${params.toString()}`, { signal })
}

// Ward and category lists
export const getWardList = () => fetchData('/recurrences/wards')
export const getWardRankings = (options = {}) =>
  fetchData('/recurrences/wards/rankings', options)
export const getWardAnalysis = (ward, options = {}) => {
  const params = new URLSearchParams({ ward })
  return fetchData(`/recurrences/wards/analysis?${params.toString()}`, options)
}

export const getCategoryList = () => fetchData('/recurrences/categories')
// Simulation APIs
export const getSimulation = (referenceDate, { signal } = {}) =>
  fetchData(`/simulation?referenceDate=${encodeURIComponent(referenceDate)}`, { signal })

export const getSimulationComparison = (
  referenceDate,
  {
    page = 1,
    limit = 20,
    ward = '',
    category = '',
    classification = '',
    sortBy = 'absoluteDifference',
    order = 'desc',
    signal
  } = {}
) => {
  const params = new URLSearchParams({
    referenceDate,
    page: String(page),
    limit: String(limit),
    sortBy,
    order
  })

  if (ward) params.set('ward', ward)
  if (category) params.set('category', category)
  if (classification) params.set('classification', classification)

  return fetchData(`/simulation/compare?${params.toString()}`, { signal })
}

// Historical complaint APIs
export const getDailyComplaints = ({
  date,
  page = 1,
  limit = 20,
  search = '',
  ward = '',
  category = '',
  status = '',
  sortBy = 'complaintId',
  order = 'desc',
  months = 6,
  signal
} = {}) => {
  const params = new URLSearchParams({
    date,
    page: String(page),
    limit: String(limit),
    sortBy,
    order,
    months: String(months)
  })

  if (search) params.set('search', search)
  if (ward) params.set('ward', ward)
  if (category) params.set('category', category)
  if (status) params.set('status', status)

  return fetchData(`/complaints/daily?${params.toString()}`, { signal })
}

export const getComplaintDetails = (
  complaintId,
  date,
  { months = 6, signal } = {}
) =>
  fetchData(
    `/complaints/${encodeURIComponent(complaintId)}?date=${encodeURIComponent(date)}&months=${encodeURIComponent(months)}`,
    { signal }
  )

export const getComplaintMonthlyHistory = ({
  ward,
  category,
  month,
  signal
} = {}) => {
  const params = new URLSearchParams({ ward, category, month })
  return fetchData(`/complaints/monthly-history?${params.toString()}`, { signal })
}