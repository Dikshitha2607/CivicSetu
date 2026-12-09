const csvData = ''
const normalizeText = (value = '') => String(value).trim()

function parseCsv(text) {
  if (!text) return []
  const rows = []
  let current = ''
  let row = []
  let inQuotes = false

  const flushCell = () => {
    row.push(current)
    current = ''
  }

  const flushRow = () => {
    if (row.length > 0) {
      const trimmed = row.map((cell) => cell.replace(/\r/g, '').trim())
      rows.push(trimmed)
    }
    row = []
  }

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]

    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '"'
        i += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === ',' && !inQuotes) {
      flushCell()
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && text[i + 1] === '\n') {
        i += 1
      }
      flushCell()
      flushRow()
    } else {
      current += char
    }
  }

  if (current.length > 0 || row.length > 0) {
    flushCell()
    flushRow()
  }

  if (rows.length < 2) return []

  const [header, ...dataRows] = rows
  return dataRows
    .filter((values) => values.some((value) => value && value !== ''))
    .map((values) => {
      const record = {}
      header.forEach((key, index) => {
        record[key.trim()] = values[index] ?? ''
      })
      return record
    })
}

const parseDate = (value) => {
  const trimmed = normalizeText(value)
  if (!trimmed) return null

  const match = trimmed.match(/^(\d{1,2})-(\d{1,2})-(\d{4})\s+(\d{1,2}):(\d{2})$/)
  if (!match) return null

  const [, day, month, year, hour, minute] = match
  return new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute))
}

const formatMonthLabel = (date) => {
  if (!date || Number.isNaN(date.getTime())) return 'Unknown'
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(date)
}

export const grievanceRecords = parseCsv(csvData)

export const demoMode = true

export function getDashboardOverview() {
  const records = grievanceRecords
  const distinctWards = new Set(records.map((record) => record['Ward Name'])).size
  const distinctCategories = new Set(records.map((record) => record.Category)).size
  const distinctStaff = new Set(records.map((record) => record['Staff Name'])).size
  const recurring = getRecurrenceResults().length

  return {
    totalRecords: records.length,
    wards: distinctWards,
    categories: distinctCategories,
    recurringCombos: recurring,
    staffMembers: distinctStaff,
    datasetRange: {
      start: records.reduce((min, record) => {
        const date = parseDate(record['Grievance Date'])
        return date && (!min || date < min) ? date : min
      }, null),
      end: records.reduce((max, record) => {
        const date = parseDate(record['Grievance Date'])
        return date && (!max || date > max) ? date : max
      }, null),
    },
  }
}

export function getStatusDistribution() {
  const statusMap = new Map()
  grievanceRecords.forEach((record) => {
    const key = record['Grievance Status'] || 'Unknown'
    statusMap.set(key, (statusMap.get(key) || 0) + 1)
  })

  return Array.from(statusMap.entries()).map(([name, value]) => ({ name, value }))
}

export function getCategoryDistribution() {
  const categoryMap = new Map()
  grievanceRecords.forEach((record) => {
    const key = record.Category || 'Unknown'
    categoryMap.set(key, (categoryMap.get(key) || 0) + 1)
  })

  return Array.from(categoryMap.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
}

export function getMonthlyTrend() {
  const monthMap = new Map()

  grievanceRecords.forEach((record) => {
    const date = parseDate(record['Grievance Date'])
    if (!date) return
    const monthKey = formatMonthLabel(date)
    monthMap.set(monthKey, (monthMap.get(monthKey) || 0) + 1)
  })

  return Array.from(monthMap.entries())
    .map(([month, value]) => ({ month, value }))
    .sort((a, b) => new Date(a.month) - new Date(b.month))
}

export function getWardDistribution() {
  const wardMap = new Map()

  grievanceRecords.forEach((record) => {
    const key = record['Ward Name'] || 'Unknown'
    wardMap.set(key, (wardMap.get(key) || 0) + 1)
  })

  return Array.from(wardMap.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
}

export function getRecurrenceResults() {
  const map = new Map()

  grievanceRecords.forEach((record) => {
    const ward = record['Ward Name'] || 'Unknown'
    const category = record.Category || 'Unknown'
    const subCategory = record['Sub Category'] || 'General'
    const key = `${ward}|${category}|${subCategory}`
    const current = map.get(key) || {
      ward,
      category,
      subCategory,
      records: [],
      dates: [],
    }

    current.records.push(record)
    const date = parseDate(record['Grievance Date'])
    if (date) current.dates.push(date)

    map.set(key, current)
  })

  return Array.from(map.values())
    .map((item) => {
      const activeMonths = new Set(item.dates.map((date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`))
      const count = item.records.length
      const firstDate = item.dates.length ? new Date(Math.min(...item.dates.map((date) => date.getTime()))) : null
      const lastDate = item.dates.length ? new Date(Math.max(...item.dates.map((date) => date.getTime()))) : null
      const riskLevel = count >= 14 && activeMonths.size >= 4 ? 'High recurrence' : count >= 8 ? 'Moderate recurrence' : 'Low recurrence'
      const explanation = `Historical records indicate ${count} grievances in ${item.ward} under ${item.category} / ${item.subCategory}. The issue was active across ${activeMonths.size} distinct months from ${firstDate ? firstDate.toLocaleDateString('en-GB') : 'n/a'} to ${lastDate ? lastDate.toLocaleDateString('en-GB') : 'n/a'}, suggesting a recurring civic pattern.`

      return {
        key: `${item.ward}-${item.category}-${item.subCategory}`,
        ward: item.ward,
        category: item.category,
        subCategory: item.subCategory,
        count,
        activeMonths: activeMonths.size,
        firstDate,
        lastDate,
        riskLevel,
        explanation,
      }
    })
    .filter((item) => item.count >= 4 || item.activeMonths >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)
}

export function getWardAnalytics() {
  const wardMap = new Map()

  grievanceRecords.forEach((record) => {
    const ward = record['Ward Name'] || 'Unknown'
    if (!wardMap.has(ward)) {
      wardMap.set(ward, {
        ward,
        records: [],
      })
    }

    wardMap.get(ward).records.push(record)
  })

  return Array.from(wardMap.values()).map((entry) => {
    const categoryBreakdown = new Map()
    entry.records.forEach((record) => {
      const key = record.Category || 'Unknown'
      categoryBreakdown.set(key, (categoryBreakdown.get(key) || 0) + 1)
    })

    const monthMap = new Map()
    entry.records.forEach((record) => {
      const date = parseDate(record['Grievance Date'])
      if (!date) return
      const label = formatMonthLabel(date)
      monthMap.set(label, (monthMap.get(label) || 0) + 1)
    })

    return {
      ward: entry.ward,
      total: entry.records.length,
      categoryBreakdown: Array.from(categoryBreakdown.entries()).map(([name, value]) => ({ name, value })),
      monthlyTrend: Array.from(monthMap.entries()).map(([month, value]) => ({ month, value })),
      recurring: getRecurrenceResults().filter((item) => item.ward === entry.ward).slice(0, 5),
    }
  })
    .sort((a, b) => b.total - a.total)
}

export function getPersonnelAnalytics() {
  const staffMap = new Map()

  grievanceRecords.forEach((record) => {
    const staffName = normalizeText(record['Staff Name']) || 'Unknown'
    const designation = normalizeText(record['Staff Designation']) || 'Unspecified'
    if (!staffMap.has(staffName)) {
      staffMap.set(staffName, {
        name: staffName,
        designation,
        records: [],
        categories: new Map(),
        wards: new Map(),
      })
    }

    const current = staffMap.get(staffName)
    current.records.push(record)
    current.categories.set(record.Category || 'Unknown', (current.categories.get(record.Category || 'Unknown') || 0) + 1)
    current.wards.set(record['Ward Name'] || 'Unknown', (current.wards.get(record['Ward Name'] || 'Unknown') || 0) + 1)
  })

  return Array.from(staffMap.values())
    .map((person) => ({
      name: person.name,
      designation: person.designation,
      records: person.records.length,
      categories: Array.from(person.categories.entries()).map(([name, value]) => ({ name, value })),
      wards: Array.from(person.wards.entries()).map(([name, value]) => ({ name, value })),
    }))
    .sort((a, b) => b.records - a.records)
}

export function getCategoryAnalytics() {
  const categories = [...new Set(grievanceRecords.map((record) => record.Category || 'Unknown'))]
  return categories.map((category) => {
    const items = grievanceRecords.filter((record) => (record.Category || 'Unknown') === category)
    const monthMap = new Map()

    items.forEach((record) => {
      const date = parseDate(record['Grievance Date'])
      if (!date) return
      const label = formatMonthLabel(date)
      monthMap.set(label, (monthMap.get(label) || 0) + 1)
    })

    return {
      category,
      total: items.length,
      trend: Array.from(monthMap.entries()).map(([month, value]) => ({ month, value })),
      subCategories: Array.from(new Set(items.map((record) => record['Sub Category'] || 'General'))),
    }
  })
}

export function getGrievanceRecords() {
  return grievanceRecords.map((record) => ({
    ...record,
    parsedDate: parseDate(record['Grievance Date']),
  }))
}

export function getDatasetSummary() {
  return {
    lastUpdated: new Date().toISOString(),
    sourceFile: 'citizen-grievances.csv',
    mode: demoMode ? 'Demo data adapter' : 'Live API-ready',
    note: 'This frontend uses historical grievance records as a demonstration data source and can be replaced by a FastAPI service without changing UI logic.',
  }
}

export function applySimulation(referenceDateValue, analysisPeriod) {
  const referenceDate = referenceDateValue ? new Date(referenceDateValue) : new Date()
  const periodMap = {
    'Last 3 months': 3,
    'Last 6 months': 6,
    'Last 12 months': 12,
    'All available historical data': null,
  }

  const startDate = periodMap[analysisPeriod] ? new Date(referenceDate) : null

  if (startDate) {
    startDate.setMonth(startDate.getMonth() - periodMap[analysisPeriod])
  }

  const filteredRecords = grievanceRecords.filter((record) => {
    const date = parseDate(record['Grievance Date'])
    if (!date) return false
    if (periodMap[analysisPeriod] === null) return true
    return date >= startDate && date <= referenceDate
  })

  return {
    referenceDate,
    analysisPeriod,
    totalRecords: filteredRecords.length,
    records: filteredRecords,
    coverage: {
      start: startDate,
      end: referenceDate,
    },
  }
}
