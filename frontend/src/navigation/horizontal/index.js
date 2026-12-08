import { isAdmin, isVerifier } from '@/utils/utils'

export const getNavItems = () => {
  const admin = isAdmin()
  const verifier = isVerifier()

  return [
    { title: 'Home', icon: { icon: 'tabler-smart-home' }, to: { name: 'root' } },
    { title: 'Surat Keputusan', icon: { icon: 'tabler-file-text' }, to: { name: 'surat-keputusan' } },
    { title: 'Pengajuan Surat', icon: { icon: 'tabler-file-plus' }, to: { name: 'submission' } },

    ...(verifier ? [{
      title: 'Daftar Persetujuan',
      icon: { icon: 'tabler-list-check' },
      to: { name: 'verification' },
    }] : []),

    {
      title: 'Setup',
      icon: { icon: 'tabler-settings' },
      to: { name: '' },
      children: [
        { title: 'Tag Groups', to: 'setup-group' },
        { title: 'Unit', to: 'setup-unit' },
        { title: 'Pegawai', to: 'setup-user' },
        ...(admin ? [
          { title: 'Alur Verifikasi', to: 'setup-verification' },
          { title: 'Template Surat', to: 'setup-template' },
        ] : []),
      ],
    },
    { title: 'UU RI', icon: { icon: 'tabler-book' }, to: { name: 'regulation' } },
  ]
}

export default getNavItems()