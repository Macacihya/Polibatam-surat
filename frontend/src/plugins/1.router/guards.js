
import { USER_ROLE, hasRole, isAdmin, isVerifier } from '@/utils/utils'

const ADMIN_ONLY_ROUTES = [
  'setup-template',
  'setup-verification',
  'setup-backup',
  'setup-group-form',
]

const ADMIN_ONLY_PATH_PREFIXES = [
  '/setup/template',
  '/setup/verification',
  '/setup/backup',
  '/setup/group/form',
]

export const setupGuards = router => {
  // 👉 router.beforeEach
  // Docs: https://router.vuejs.org/guide/advanced/navigation-guards.html#global-before-guards
  router.beforeEach(to => {
    /*
         * If it's a public route, continue navigation. This kind of pages are allowed to visited by login & non-login users. Basically, without any restrictions.
         * Examples of public routes are, 404, 403, under maintenance, etc.
         */
    if (to.meta.public)
      return

    const isLoggedIn = localStorage.getItem('App-Token')

    if (to.meta.unauthenticatedOnly) {
      if (isLoggedIn)
        return '/'
      else
        return undefined
    }

    /*
         * If user is not logged in, redirect to login page
         * else check role-based route permissions
         */
    if (!isLoggedIn)
      return '/login'

    // Generic meta.roles guard if configured on page
    if (
      Array.isArray(to.meta?.roles) &&
      to.meta.roles.length > 0 &&
      !isAdmin() &&
      !hasRole(to.meta.roles)
    )
      return '/403'

    const routeName = String(to.name || '')
    const routePath = String(to.path || '')

    // Halaman khusus Admin
    if (
      (
        ADMIN_ONLY_ROUTES.includes(routeName) ||
        ADMIN_ONLY_PATH_PREFIXES.some(prefix => routePath.startsWith(prefix))
      ) &&
      !isAdmin()
    )
      return '/403'

    // Halaman pola penomoran hanya untuk Admin atau Staff TU
    if (
      (routeName === 'setup-numbering' || routePath.startsWith('/setup/numbering')) &&
      !hasRole(USER_ROLE.ADMIN, USER_ROLE.STAFF_TU)
    )
      return '/403'

    // Halaman penerbitan SK hanya untuk Admin atau Staff TU
    if (
      (routeName === 'submission-form-publish' || routePath.startsWith('/submission/form-publish')) &&
      !hasRole(USER_ROLE.ADMIN, USER_ROLE.STAFF_TU)
    )
      return '/403'

    // Halaman daftar persetujuan hanya untuk verifikator / pimpinan / admin
    if (
      (routeName === 'verification' || routePath === '/verification') &&
      !isVerifier()
    )
      return '/403'

    return undefined
  })
}
