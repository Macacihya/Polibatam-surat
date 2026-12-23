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

export const isAdmin = (user = getCurrentUser()) => {
  const resolved = user || getCurrentUser()
  if (!resolved) return false

  return !!resolved.is_admin || getUserRole(resolved) === USER_ROLE.ADMIN
}

export const hasRoleForUser = (user, ...roles) => {
  const allowed = roles
    .flat()
    .filter(Boolean)
    .map(r => String(r).trim().toUpperCase())

  if (allowed.length === 0) return false

  const resolved = user || getCurrentUser()
  if (!resolved) return false
  if (isAdmin(resolved)) return true

  const currentRole = getUserRole(resolved)

  return allowed.includes(currentRole)
}

export const hasRole = (...roles) => hasRoleForUser(getCurrentUser(), ...roles)

export const isStaffTU = (user = getCurrentUser()) => getUserRole(user || getCurrentUser()) === USER_ROLE.STAFF_TU

export const isPimpinan = (user = getCurrentUser()) => getUserRole(user || getCurrentUser()) === USER_ROLE.PIMPINAN

export const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true'

export const getBackendOrigin = () => {
  const base = import.meta.env.VITE_API_BASE_URL || ''

  return base.replace(/\/api\/v1\/?$/, '')
}

export const isRepositoryFile = raw => {
  if (!raw) return false
  const str = String(raw).trim()
  if (!str) return false
  if (/^(data:|blob:)/i.test(str)) return false
  if (/^https?:\/\//i.test(str)) return /\/repository\//i.test(str)

  return true
}

export const resolveRepositoryUrl = raw => {
  if (!raw) return ''
  const str = String(raw).trim()
  if (!str) return ''
  if (/^(https?:|data:|blob:)/i.test(str)) return str
  if (IS_DEMO_MODE) {
    const label = encodeURIComponent(str.split('/').pop() || 'Pratinjau Berkas Demo')

    return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="240" height="84"><rect width="100%25" height="100%25" fill="%23f8fafc" stroke="%2394a3b8"/><text x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="12" fill="%230f172a">${label}</text></svg>`
  }
  const clean = str.replace(/^\/?(repository\/|public\/)?/, '')

  return `${getBackendOrigin()}/repository/${clean}`
}

export const fetchRepositoryBlobUrl = async raw => {
  if (!raw) return ''
  const str = String(raw).trim()
  if (!str) return ''
  if (IS_DEMO_MODE || !isRepositoryFile(str))
    return resolveRepositoryUrl(str)

  const repoIdx = str.indexOf('/repository/')
  const clean = (repoIdx !== -1 ? str.slice(repoIdx + '/repository/'.length) : str)
    .replace(/^\/?(repository\/|public\/)?/, '')

  const { default: axiosInstance } = await import('./axios')
  const response = await axiosInstance({
    url: `${getBackendOrigin()}/repository/${clean}`,
    method: 'GET',
    responseType: 'blob',
  })

  return URL.createObjectURL(response.data)
}

export const isSafeHttpUrl = raw => {
  try {
    const parsed = new URL(String(raw || '').trim())

    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export const openRepositoryFile = async raw => {
  if (!raw) return
  const str = String(raw).trim()
  if (!str) return

  if (IS_DEMO_MODE || !isRepositoryFile(str)) {
    const resolved = resolveRepositoryUrl(str)
    if (!isSafeHttpUrl(resolved)) return
    window.open(resolved, '_blank', 'noopener,noreferrer')

    return
  }

  // Open tab synchronously inside click gesture to avoid browser popup blocker
  const tab = window.open('', '_blank')
  try {
    const blobUrl = await fetchRepositoryBlobUrl(str)
    if (!blobUrl) {
      tab?.close()

      return
    }
    if (tab) {
      tab.location.href = blobUrl
    } else {
      window.open(blobUrl, '_blank', 'noopener,noreferrer')
    }
    if (blobUrl.startsWith('blob:')) {
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000)
    }
  } catch (err) {
    tab?.close()
    const { toast } = await import('vue-sonner')
    let msg = 'Gagal membuka berkas.'
    if (err?.response?.data instanceof Blob) {
      try {
        msg = JSON.parse(await err.response.data.text())?.message || msg
      } catch {
        // fallback message
      }
    } else if (err?.response?.data?.message) {
      msg = err.response.data.message
    }
    toast.error(msg)
  }
}

export const formatCalendar = date => {
  return date ? moment(date).calendar() : '-'
}

export const formatTanggal = date => {
  return date ? moment(date).format("DD/MM/YYYY") : '-'
}

// ---- Verifikator ----
export const IS_VERIFICATION_MOCK = import.meta.env.VITE_VERIFICATION_MOCK === 'true'

export const getVerifierStages = (user = getCurrentUser()) => {
  if (IS_VERIFICATION_MOCK) return [1, 2, 3]

  try {
    const resolved = user || getCurrentUser()

    return Array.isArray(resolved?.verifier_stages) ? resolved.verifier_stages : []
  } catch (error) {
    return []
  }
}

export const isVerifier = (user = getCurrentUser()) => {
  const resolved = user || getCurrentUser()

  return isAdmin(resolved) || getVerifierStages(resolved).length > 0 || hasRoleForUser(resolved, USER_ROLE.VERIFIKATOR, USER_ROLE.PIMPINAN)
}