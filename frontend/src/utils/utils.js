import moment from 'moment'

export const USER_ROLE = {
  ADMIN: 'ADMIN',
  STAFF_TU: 'STAFF_TU',
  VERIFIKATOR: 'VERIFIKATOR',
  PIMPINAN: 'PIMPINAN',
  PEGAWAI: 'PEGAWAI',
}

export const USER_ROLES = Object.values(USER_ROLE)

export const USER_ROLE_META = {
  ADMIN: { label: 'Admin', color: 'error', icon: 'tabler-shield-check' },
  STAFF_TU: { label: 'Staff TU', color: 'info', icon: 'tabler-briefcase' },
  VERIFIKATOR: { label: 'Verifikator', color: 'warning', icon: 'tabler-checklist' },
  PIMPINAN: { label: 'Pimpinan', color: 'primary', icon: 'tabler-crown' },
  PEGAWAI: { label: 'Pegawai', color: 'secondary', icon: 'tabler-user' },
}

export const USER_ROLE_OPTIONS = USER_ROLES.map(role => ({
  title: USER_ROLE_META[role].label,
  value: role,
}))

export const getCurrentUser = () => {
  try {
    return JSON.parse(localStorage.getItem('App-User'))
  } catch (error) {
    return null
  }
}

export const getUserRole = (user = getCurrentUser()) => {
  if (!user) return USER_ROLE.PEGAWAI
  if (user.is_admin) return USER_ROLE.ADMIN

  const upper = String(user.role || '').trim().toUpperCase()
  if (USER_ROLES.includes(upper)) return upper

  return USER_ROLE.PEGAWAI
}

export const getRoleMeta = userOrRole => {
  const role = typeof userOrRole === 'string'
    ? String(userOrRole || '').trim().toUpperCase()
    : getUserRole(userOrRole)

  return USER_ROLE_META[role] || USER_ROLE_META.PEGAWAI
}

export const hasRole = (...roles) => {
  const allowed = roles
    .flat()
    .filter(Boolean)
    .map(r => String(r).trim().toUpperCase())

  if (allowed.length === 0) return false

  const user = getCurrentUser()
  if (!user) return false

  const currentRole = getUserRole(user)

  return allowed.includes(currentRole)
}

export const isAdmin = () => {
  const user = getCurrentUser()
  if (!user) return false

  return !!user.is_admin || getUserRole(user) === USER_ROLE.ADMIN
}

export const isStaffTU = () => getUserRole() === USER_ROLE.STAFF_TU

export const isPimpinan = () => getUserRole() === USER_ROLE.PIMPINAN

export const getBackendOrigin = () => {
  const base = import.meta.env.VITE_API_BASE_URL || ''

  return base.replace(/\/api\/v1\/?$/, '')
}

export const resolveRepositoryUrl = raw => {
  if (!raw) return ''
  const str = String(raw).trim()
  if (!str) return ''
  if (/^https?:\/\//i.test(str)) return str
  const clean = str.replace(/^\/?(repository\/|public\/)?/, '')

  return `${getBackendOrigin()}/repository/${clean}`
}

export const formatCalendar = date => {
  return date ? moment(date).calendar() : '-'
}

export const formatTanggal = date => {
  return date ? moment(date).format("DD/MM/YYYY") : '-'
}

// ---- Verifikator ----
export const IS_VERIFICATION_MOCK = import.meta.env.VITE_VERIFICATION_MOCK === 'true'

export const getVerifierStages = () => {
  if (IS_VERIFICATION_MOCK) return [1, 2, 3]

  try {
    const user = getCurrentUser()

    return Array.isArray(user?.verifier_stages) ? user.verifier_stages : []
  } catch (error) {
    return []
  }
}

export const isVerifier = () => {
  return getVerifierStages().length > 0 || hasRole(USER_ROLE.VERIFIKATOR, USER_ROLE.PIMPINAN)
}