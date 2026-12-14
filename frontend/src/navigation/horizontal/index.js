import { USER_ROLE, hasRoleForUser, isAdmin, isVerifier } from '@/utils/utils'

export const getNavItems = (user = null) => {
  const admin = isAdmin(user)
  const verifier = isVerifier(user)
  const canViewNumbering = hasRoleForUser(user, USER_ROLE.ADMIN, USER_ROLE.STAFF_TU)

  return [
    { title: 'Home', icon: { icon: 'tabler-smart-home' }, to: { name: 'root' } },
    {
      title: 'Naskah Dinas',
      icon: { icon: 'tabler-folders' },
      to: { name: '' },
      children: [
        { title: 'Semua Naskah', to: 'naskah-dinas' },
        { title: 'Surat Keputusan', to: 'surat-keputusan' },
        { title: 'Surat Tugas', to: 'surat-tugas' },
      ],
    },
    { title: 'Pengajuan Surat', icon: { icon: 'tabler-file-plus' }, to: { name: 'submission' } },

    ...(verifier ? [{
      title: 'Daftar Persetujuan',
      icon: { icon: 'tabler-list-check' },
      to: { name: 'verification' },
    }] : []),

    {
      title: 'Profil & Link TTE',
      icon: { icon: 'tabler-user-circle' },
      to: { name: 'profile' },
    },

    {
      title: 'Setup',
      icon: { icon: 'tabler-settings' },
      to: { name: '' },
      children: [
        { title: 'Tag Groups', to: 'setup-group' },
        { title: 'Unit', to: 'setup-unit' },
        { title: 'Pegawai', to: 'setup-user' },
        ...(canViewNumbering ? [
          { title: 'Pola Penomoran', to: 'setup-numbering' },
        ] : []),
        ...(admin ? [
          { title: 'Alur Verifikasi', to: 'setup-verification' },
          { title: 'Template Surat', to: 'setup-template' },
          { title: 'Backup & Restore', to: 'setup-backup' },
        ] : []),
      ],
    },
    { title: 'UU RI', icon: { icon: 'tabler-book' }, to: { name: 'regulation' } },
  ]
}

export default getNavItems()