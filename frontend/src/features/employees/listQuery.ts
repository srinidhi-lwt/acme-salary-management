// The employee list's search, filters, sort and page, kept in the page
// address so the back button, a refresh and a shared link all keep them.

export const STATUSES = ['active', 'on_notice', 'left', 'all'] as const
export const EMPLOYMENT_TYPES = ['all', 'full_time', 'contractor'] as const
export const TENURES = ['any', 'under_1', '1', '3', '5', '6', '10'] as const
export const SORTS = ['name', 'joined', 'salary'] as const

export type Status = (typeof STATUSES)[number]
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number]
export type Tenure = (typeof TENURES)[number]
export type Sort = (typeof SORTS)[number]

export type ListQuery = {
  q: string
  status: Status
  countries: string[]
  departments: number[]
  jobTitles: number[]
  type: EmploymentType
  tenure: Tenure
  sort: Sort
  dir: 'asc' | 'desc'
  page: number
}

export const PER_PAGE = 50

export const DEFAULT_QUERY: ListQuery = {
  q: '',
  status: 'active',
  countries: [],
  departments: [],
  jobTitles: [],
  type: 'all',
  tenure: 'any',
  sort: 'name',
  dir: 'asc',
  page: 1,
}

function oneOf<T extends string>(allowed: readonly T[], value: string | null, fallback: T): T {
  return value !== null && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

function words(value: string | null): string[] {
  return (value ?? '').split(',').map((w) => w.trim()).filter(Boolean)
}

function ids(value: string | null): number[] {
  return words(value).map(Number).filter((n) => Number.isInteger(n) && n > 0)
}

// Unknown or broken values fall back to the defaults instead of failing.
export function fromSearchParams(params: URLSearchParams): ListQuery {
  const page = Number(params.get('page'))
  return {
    q: params.get('q') ?? '',
    status: oneOf(STATUSES, params.get('status'), DEFAULT_QUERY.status),
    countries: words(params.get('country')).map((c) => c.toUpperCase()),
    departments: ids(params.get('department')),
    jobTitles: ids(params.get('job_title')),
    type: oneOf(EMPLOYMENT_TYPES, params.get('type'), DEFAULT_QUERY.type),
    tenure: oneOf(TENURES, params.get('tenure'), DEFAULT_QUERY.tenure),
    sort: oneOf(SORTS, params.get('sort'), DEFAULT_QUERY.sort),
    dir: params.get('dir') === 'desc' ? 'desc' : 'asc',
    page: Number.isInteger(page) && page > 1 ? page : 1,
  }
}

// Only values that differ from the defaults appear, so a fresh list has a clean address.
export function toSearchParams(query: ListQuery): URLSearchParams {
  const params = new URLSearchParams()
  const set = (key: string, value: string, fallback: string) => {
    if (value !== fallback) params.set(key, value)
  }
  set('q', query.q.trim(), '')
  set('status', query.status, DEFAULT_QUERY.status)
  set('country', query.countries.join(','), '')
  set('department', query.departments.join(','), '')
  set('job_title', query.jobTitles.join(','), '')
  set('type', query.type, DEFAULT_QUERY.type)
  set('tenure', query.tenure, DEFAULT_QUERY.tenure)
  set('sort', query.sort, DEFAULT_QUERY.sort)
  set('dir', query.dir, DEFAULT_QUERY.dir)
  set('page', String(query.page), '1')
  return params
}

// The same values in the names the API expects.
export function toApiParams(query: ListQuery): Record<string, string | number | undefined> {
  return {
    q: query.q.trim() || undefined,
    status: query.status,
    country: query.countries.join(',') || undefined,
    department: query.departments.join(',') || undefined,
    job_title: query.jobTitles.join(',') || undefined,
    employment_type: query.type === 'all' ? undefined : query.type,
    tenure: query.tenure === 'any' ? undefined : query.tenure,
    sort: query.sort,
    dir: query.dir,
    page: query.page,
    per_page: PER_PAGE,
  }
}

// The filters alone, for the stats: no paging or sort.
export function toFilterParams(query: ListQuery): Record<string, string | number | undefined> {
  const { sort: _sort, dir: _dir, page: _page, per_page: _perPage, ...filters } = toApiParams(query)
  return filters
}

// Any change except moving between pages starts again at page 1, so a
// new filter never lands on an empty page 37.
export function applyChange(query: ListQuery, change: Partial<ListQuery>): ListQuery {
  const next = { ...query, ...change }
  if (!('page' in change)) next.page = 1
  // Salaries in different currencies can't be ranked together.
  if (next.sort === 'salary' && next.countries.length !== 1) next.sort = 'name'
  return next
}

export function canSortBySalary(query: ListQuery): boolean {
  return query.countries.length === 1
}
