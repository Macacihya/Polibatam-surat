import moment from 'moment'

const STORAGE_KEY = 'sepakat_demo_db_v1'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des']
const SUB_STATUSES = ['DRAFT', 'POSTED', 'REVISION', 'APPROVED', 'PUBLISHED', 'REJECTED']
const STATUS_COLORS = ['#6C757D', '#FF9F43', '#FFB400', '#00CFE8', '#28C76F', '#EA5455']

const clone = val => JSON.parse(JSON.stringify(val))

const parseBody = raw => {
  if (!raw) return {}
  if (typeof FormData !== 'undefined' && raw instanceof FormData) {
    const out = {}
    for (const [k, v] of raw.entries()) {
      if (v instanceof File) {
        out[k] = v
      } else {
        try {
          out[k] = (v.startsWith('[') || v.startsWith('{')) ? JSON.parse(v) : v
        } catch {
          out[k] = v
        }
      }
    }

    return out
  }
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw)
    } catch {
      return {}
    }
  }

  return raw
}

const paginate = (items, params = {}) => {
  const page = Math.max(1, Number(params.page) || 1)
  const pageSize = Math.max(1, Number(params.page_size) || 10)
  const start = (page - 1) * pageSize

  return {
    rows: items.slice(start, start + pageSize),
    pagination: {
      page,
      page_size: pageSize,
      total_items: items.length,
      total_pages: Math.max(1, Math.ceil(items.length / pageSize)),
    },
  }
}

const buildMinimalPdfBlob = ({ title = 'Dokumen Resmi', code = '-', date = '-', signer = 'Pejabat Polibatam', tte = '-' }) => {
  const safe = str => String(str || '-').replace(/[^\x20-\x7E]/g, '').replace(/[()\\]/g, '')
  const lines = [
    'POLITEKNIK NEGERI BATAM - DOKUMEN DEMO RESMI',
    `Nomor  : ${safe(code)}`,
    `Judul  : ${safe(title)}`,
    `Tanggal: ${safe(date)}`,
    `Penandatangan: ${safe(signer)}`,
    `TTE    : ${safe(tte)}`,
  ]
  const streamBody = [
    'BT',
    '/F1 12 Tf',
    '50 760 Td',
    '18 TL',
    ...lines.map((l, idx) => `${idx === 0 ? '' : 'T* '}(${l}) Tj`),
    'ET',
  ].join('\n')

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n',
    `4 0 obj << /Length ${streamBody.length} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n',
  ]

  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (const obj of objects) {
    offsets.push(pdf.length)
    pdf += obj
  }
  const xrefPos = pdf.length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`

  return new Blob([pdf], { type: 'application/pdf' })
}

export const makeDemoSvgDataUrl = label => {
  const text = encodeURIComponent(String(label || 'TTE Demo Polibatam'))

  return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="220" height="80"><rect width="100%25" height="100%25" fill="%23f8fafc" stroke="%2394a3b8"/><text x="50%25" y="50%25" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="12" fill="%230f172a">${text}</text></svg>`
}

function createSeedState() {
  const ago = (hours = 1) => moment().subtract(hours, 'hours').toISOString()

  const users = [
    {
      id: 'admin',
      nip: 'admin',
      nama: 'Super Administrator (Dummy)',
      gelar_dpn: '',
      gelar_blk: '',
      email: 'admin@polibatam.ac.id',
      is_admin: true,
      role: 'ADMIN',
      unit: 'Pusat Informasi & Komputer (P3M)',
      staff: 'Tenaga Kependidikan',
      status_karyawan: 'PNS',
      line_number: '081200000001',
      tte_link: 'https://tte.polibatam.ac.id/verify/admin',
      is_active: true,
      is_deleted: false,
    },
    {
      id: 'dosen',
      nip: 'dosen',
      nama: 'Budi Santoso',
      gelar_dpn: 'Dr.',
      gelar_blk: 'M.Kom',
      email: 'dosen@polibatam.ac.id',
      is_admin: false,
      role: 'PEGAWAI',
      unit: 'Jurusan Teknik Informatika',
      staff: 'Tenaga Pendidik',
      status_karyawan: 'Dosen Tetap',
      line_number: '081200000002',
      tte_link: null,
      is_active: true,
      is_deleted: false,
    },
    {
      id: '198001012005',
      nip: '198001012005',
      nama: 'Ahmad Fauzi',
      gelar_dpn: '',
      gelar_blk: 'M.T.',
      email: 'ahmad@polibatam.ac.id',
      is_admin: false,
      role: 'VERIFIKATOR',
      unit: 'Jurusan Teknik Elektro',
      staff: 'Ketua Jurusan',
      status_karyawan: 'PNS',
      line_number: '081200000003',
      tte_link: null,
      is_active: true,
      is_deleted: false,
    },
    {
      id: 'staff',
      nip: 'staff',
      nama: 'Siti Rahmawati',
      gelar_dpn: '',
      gelar_blk: 'S.Tr.Kom',
      email: 'staff@polibatam.ac.id',
      is_admin: false,
      role: 'STAFF_TU',
      unit: 'Bagian Umum & Keuangan',
      staff: 'Staff Tata Usaha',
      status_karyawan: 'Pegawai Tetap',
      line_number: '081200000004',
      tte_link: null,
      is_active: true,
      is_deleted: false,
    },
    {
      id: 'direktur',
      nip: 'direktur',
      nama: 'Bambang Hendrawan',
      gelar_dpn: 'Ir.',
      gelar_blk: 'S.T., M.S.M., Ph.D.',
      email: 'direktur@polibatam.ac.id',
      is_admin: false,
      role: 'PIMPINAN',
      unit: 'Pimpinan Politeknik Negeri Batam',
      staff: 'Direktur',
      status_karyawan: 'PNS',
      line_number: '081200000005',
      tte_link: 'https://tte.polibatam.ac.id/index.php?page=qrsign&id=TWVBODVpV01nZGM9',
      is_active: true,
      is_deleted: false,
    },
    {
      id: '197903032003',
      nip: '197903032003',
      nama: 'Hendra Wijaya',
      gelar_dpn: '',
      gelar_blk: 'M.Si.',
      email: 'hendra@polibatam.ac.id',
      is_admin: false,
      role: 'PIMPINAN',
      unit: 'Wakil Direktur I',
      staff: 'Wakil Direktur',
      status_karyawan: 'PNS',
      line_number: '081200000006',
      tte_link: 'https://tte.polibatam.ac.id/index.php?page=qrsign&id=TWVBODVpV01nZGM9',
      is_active: true,
      is_deleted: false,
    },
  ]

  const units = [
    { id: 'unit-1', name: 'Jurusan Teknik Informatika', leader_id: '198001012005', created_at: ago(200) },
    { id: 'unit-2', name: 'Jurusan Teknik Elektro', leader_id: '198001012005', created_at: ago(200) },
    { id: 'unit-3', name: 'Bagian Umum & Keuangan', leader_id: 'staff', created_at: ago(200) },
    { id: 'unit-4', name: 'Pusat Informasi & Komputer (P3M)', leader_id: 'admin', created_at: ago(200) },
    { id: 'unit-5', name: 'Pimpinan Politeknik Negeri Batam', leader_id: 'direktur', created_at: ago(200) },
  ]

  const groups = [
    {
      id: 'grp-1',
      name: 'Senat Akademik',
      note: 'Penerima SK Akademik',
      users: [{ user_id: 'dosen' }, { user_id: '198001012005' }],
      units: [{ unit_name: 'Jurusan Teknik Informatika' }],
      created_at: ago(150),
    },
    {
      id: 'grp-2',
      name: 'Tim Mutu & Tata Usaha',
      note: 'Koordinasi penerbitan naskah',
      users: [{ user_id: 'staff' }],
      units: [{ unit_name: 'Bagian Umum & Keuangan' }],
      created_at: ago(150),
    },
  ]

  const documentTypes = [
    { id: 'dt-1', code: 'SK', name: 'Surat Keputusan', description: 'SK Non-Honor & Kegiatan Kampus', is_active: true },
    { id: 'dt-2', code: 'ST', name: 'Surat Tugas', description: 'Penugasan pegawai/dosen', is_active: true },
    { id: 'dt-3', code: 'PD', name: 'Peraturan Direktur', description: 'Kebijakan resmi pimpinan', is_active: true },
  ]

  const templates = [
    {
      id: 'tpl-1',
      code: 'TPL-SK-01',
      title: 'Template Standar Surat Keputusan',
      type: 'Surat Keputusan',
      description: 'Format baku SK Polibatam dengan tabel susunan panitia',
      filepath: 'template-sk.docx',
      is_active: true,
      schema_fields: [
        { key: 'unit_pengusul', label: 'Unit Pengusul', type: 'text', required: true },
        { key: 'ketua_panitia', label: 'Nama Ketua Panitia', type: 'text', required: true },
      ],
      html: '<h2>KEPUTUSAN DIREKTUR POLITEKNIK NEGERI BATAM</h2><p>Menimbang dan mengingat ketentuan akademik yang berlaku, menetapkan susunan tim pelaksana sebagaimana tercantum pada tabel berikut:</p><table><thead><tr><th>No</th><th>Nama</th><th>Jabatan dalam Tim</th></tr></thead><tbody><tr><td>1</td><td>Dr. Budi Santoso, M.Kom</td><td>Ketua Pelaksana</td></tr><tr><td>2</td><td>Siti Rahmawati, S.Tr.Kom</td><td>Sekretaris</td></tr></tbody></table>',
      created_at: ago(180),
    },
    {
      id: 'tpl-2',
      code: 'TPL-ST-01',
      title: 'Template Surat Tugas Dosen',
      type: 'Surat Tugas',
      description: 'Format penugasan seminar, riset, dan pengabdian',
      filepath: 'template-st.docx',
      is_active: true,
      schema_fields: [{ key: 'kegiatan', label: 'Nama Kegiatan', type: 'text', required: true }],
      html: '<h2>SURAT TUGAS</h2><p>Direktur Politeknik Negeri Batam menugaskan nama di bawah ini untuk melaksanakan kegiatan Tri Dharma Perguruan Tinggi.</p>',
      created_at: ago(160),
    },
  ]

  const numberingPatterns = [
    { id: 'num-1', type: 'Surat Keputusan', pattern: '{NO}/PL29/SK/{ROMAWI}/{TAHUN}', last_number: 4, year: 2026, reset_yearly: true, is_active: true },
    { id: 'num-2', type: 'Surat Tugas', pattern: '{NO}/PL29/ST/{ROMAWI}/{TAHUN}', last_number: 2, year: 2026, reset_yearly: true, is_active: true },
  ]

  const stages = [
    { stage: 1, name: 'Verifikasi Unit', description: 'Kepala Unit / Ketua Jurusan', is_by_unit: true, verifierIds: ['198001012005'] },
    { stage: 2, name: 'Verifikasi Bagian Umum', description: 'Tata Usaha & Administrasi', is_by_unit: false, verifierIds: ['staff'] },
    { stage: 3, name: 'Verifikasi Pimpinan', description: 'Pengesahan Direktur', is_by_unit: false, verifierIds: ['direktur', '197903032003'] },
  ]

  const sampleHtml = '<h3>KEPUTUSAN DIREKTUR POLITEKNIK NEGERI BATAM</h3><p>Menimbang bahwa untuk kelancaran pelaksanaan kegiatan akademik tahun 2026 perlu ditetapkan tim pelaksana.</p><table><thead><tr><th>No</th><th>Nama</th><th>Peran</th></tr></thead><tbody><tr><td>1</td><td>Dr. Budi Santoso, M.Kom</td><td>Ketua Panitia</td></tr><tr><td>2</td><td>Ahmad Fauzi, M.T.</td><td>Anggota</td></tr></tbody></table>'

  const submissions = [
    {
      id: 'sub-demo-1',
      title: 'SK Panitia Pengabdian Masyarakat Prodi TI 2026',
      type: 'Surat Keputusan',
      status: 'POSTED',
      current_stage: 1,
      total_stages: 3,
      creator_id: 'dosen',
      pickup_plan: moment().add(7, 'days').format('YYYY-MM-DD'),
      template_id: 'tpl-1',
      editor_content: sampleHtml,
      filepath: '',
      list_consider: ['Pelaksanaan program pengabdian masyarakat semester genap'],
      list_observe: ['Statuta Politeknik Negeri Batam'],
      list_decide: ['Menetapkan panitia pelaksana kegiatan'],
      user_ids: ['dosen', '198001012005'],
      group_ids: ['grp-1'],
      unit_names: ['Jurusan Teknik Informatika'],
      created_at: ago(30),
      updated_at: ago(6),
      submitted_at: ago(30),
      verifications: [
        { stage: 1, stage_name: 'Verifikasi Unit', verifier_id: '198001012005', status: 'PENDING', remarks: null, acted_at: null, is_replaced: false },
        { stage: 2, stage_name: 'Verifikasi Bagian Umum', verifier_id: 'staff', status: 'PENDING', remarks: null, acted_at: null, is_replaced: false },
        { stage: 3, stage_name: 'Verifikasi Pimpinan', verifier_id: 'direktur', status: 'PENDING', remarks: null, acted_at: null, is_replaced: false },
      ],
      logs: [{ id: 'log-1', status: 'POSTED', remarks: 'Dr. Budi Santoso mengajukan surat keputusan', creator_id: 'dosen', created_at: ago(30) }],
      versions: [{ id: 'ver-1', version_number: 1, status: 'POSTED', notes: 'Pengajuan awal', editor_content: sampleHtml, filepath: '', is_active: false, creator_id: 'dosen', created_at: ago(30) }],
    },
    {
      id: 'sub-demo-2',
      title: 'SK Tim Reviewer Penelitian Dosen Muda 2026',
      type: 'Surat Keputusan',
      status: 'POSTED',
      current_stage: 2,
      total_stages: 3,
      creator_id: 'dosen',
      pickup_plan: moment().add(5, 'days').format('YYYY-MM-DD'),
      template_id: 'tpl-1',
      editor_content: sampleHtml,
      filepath: '',
      list_consider: ['Evaluasi proposal penelitian internal'],
      list_observe: ['Pedoman P3M Polibatam'],
      list_decide: ['Mengangkat reviewer penelitian'],
      user_ids: ['dosen'],
      group_ids: [],
      unit_names: ['Pusat Informasi & Komputer (P3M)'],
      created_at: ago(48),
      updated_at: ago(12),
      submitted_at: ago(48),
      verifications: [
        { stage: 1, stage_name: 'Verifikasi Unit', verifier_id: '198001012005', status: 'APPROVED', remarks: 'Sudah sesuai format unit', acted_at: ago(12), is_replaced: false },
        { stage: 2, stage_name: 'Verifikasi Bagian Umum', verifier_id: 'staff', status: 'PENDING', remarks: null, acted_at: null, is_replaced: false },
        { stage: 3, stage_name: 'Verifikasi Pimpinan', verifier_id: 'direktur', status: 'PENDING', remarks: null, acted_at: null, is_replaced: false },
      ],
      logs: [
        { id: 'log-2b', status: 'TAHAP_1_DISETUJUI', remarks: 'Disetujui pada Verifikasi Unit oleh Ahmad Fauzi', creator_id: '198001012005', created_at: ago(12) },
        { id: 'log-2a', status: 'POSTED', remarks: 'Pengajuan dikirim ke tahap verifikasi', creator_id: 'dosen', created_at: ago(48) },
      ],
      versions: [{ id: 'ver-2', version_number: 1, status: 'POSTED', notes: 'Pengajuan awal', editor_content: sampleHtml, filepath: '', is_active: false, creator_id: 'dosen', created_at: ago(48) }],
    },
    {
      id: 'sub-demo-3',
      title: 'SK Penugasan Dosen Pembimbing Magang Industri',
      type: 'Surat Keputusan',
      status: 'POSTED',
      current_stage: 3,
      total_stages: 3,
      creator_id: 'dosen',
      pickup_plan: moment().add(3, 'days').format('YYYY-MM-DD'),
      template_id: 'tpl-1',
      editor_content: sampleHtml,
      filepath: '',
      list_consider: ['Penempatan mahasiswa magang semester berjalan'],
      list_observe: ['Kurikulum MBKM Polibatam'],
      list_decide: ['Menugaskan dosen pembimbing'],
      user_ids: ['dosen'],
      group_ids: [],
      unit_names: ['Jurusan Teknik Informatika'],
      created_at: ago(60),
      updated_at: ago(4),
      submitted_at: ago(60),
      verifications: [
        { stage: 1, stage_name: 'Verifikasi Unit', verifier_id: '198001012005', status: 'APPROVED', remarks: 'Oke', acted_at: ago(24), is_replaced: false },
        { stage: 2, stage_name: 'Verifikasi Bagian Umum', verifier_id: 'staff', status: 'APPROVED', remarks: 'Nomor siap', acted_at: ago(4), is_replaced: false },
        { stage: 3, stage_name: 'Verifikasi Pimpinan', verifier_id: 'direktur', status: 'PENDING', remarks: null, acted_at: null, is_replaced: false },
      ],
      logs: [
        { id: 'log-3c', status: 'TAHAP_2_DISETUJUI', remarks: 'Disetujui pada Verifikasi Bagian Umum oleh Siti Rahmawati', creator_id: 'staff', created_at: ago(4) },
        { id: 'log-3b', status: 'TAHAP_1_DISETUJUI', remarks: 'Disetujui pada Verifikasi Unit oleh Ahmad Fauzi', creator_id: '198001012005', created_at: ago(24) },
        { id: 'log-3a', status: 'POSTED', remarks: 'Pengajuan awal', creator_id: 'dosen', created_at: ago(60) },
      ],
      versions: [{ id: 'ver-3', version_number: 1, status: 'POSTED', notes: 'Pengajuan awal', editor_content: sampleHtml, filepath: '', is_active: false, creator_id: 'dosen', created_at: ago(60) }],
    },
    {
      id: 'sub-demo-4',
      title: 'SK Penetapan Panitia Wisuda Polibatam 2026',
      type: 'Surat Keputusan',
      status: 'APPROVED',
      current_stage: 3,
      total_stages: 3,
      creator_id: 'dosen',
      pickup_plan: moment().add(2, 'days').format('YYYY-MM-DD'),
      template_id: 'tpl-1',
      editor_content: sampleHtml,
      filepath: '',
      list_consider: ['Persiapan wisuda ke-22'],
      list_observe: ['Kalender Akademik 2026'],
      list_decide: ['Menetapkan panitia wisuda'],
      user_ids: ['dosen', 'staff'],
      group_ids: ['grp-1'],
      unit_names: ['Bagian Umum & Keuangan'],
      created_at: ago(96),
      updated_at: ago(3),
      submitted_at: ago(96),
      verifications: [
        { stage: 1, stage_name: 'Verifikasi Unit', verifier_id: '198001012005', status: 'APPROVED', remarks: 'Setuju', acted_at: ago(40), is_replaced: false },
        { stage: 2, stage_name: 'Verifikasi Bagian Umum', verifier_id: 'staff', status: 'APPROVED', remarks: 'Lengkap', acted_at: ago(20), is_replaced: false },
        { stage: 3, stage_name: 'Verifikasi Pimpinan', verifier_id: 'direktur', status: 'APPROVED', remarks: 'Disahkan', acted_at: ago(3), is_replaced: false },
      ],
      logs: [{ id: 'log-4', status: 'APPROVED', remarks: 'Seluruh 3 tahap disetujui, siap diterbitkan', creator_id: 'direktur', created_at: ago(3) }],
      versions: [{ id: 'ver-4', version_number: 1, status: 'APPROVED', notes: 'Naskah final terverifikasi', editor_content: sampleHtml, filepath: '', is_active: true, creator_id: 'direktur', created_at: ago(3) }],
    },
    {
      id: 'sub-demo-5',
      title: 'SK Susunan Pengurus Lab Rekayasa Perangkat Lunak',
      type: 'Surat Keputusan',
      status: 'PUBLISHED',
      code: '004/PL29/SK/XII/2026',
      current_stage: 3,
      total_stages: 3,
      creator_id: 'dosen',
      pickup_plan: moment().format('YYYY-MM-DD'),
      published_at: ago(8),
      template_id: 'tpl-1',
      editor_content: sampleHtml,
      filepath: 'pdf/demo-sk-rpl.pdf',
      list_consider: ['Pengelolaan laboratorium Prodi TI'],
      list_observe: ['SK Struktur Jurusan'],
      list_decide: ['Menunjuk kepala dan asisten lab'],
      user_ids: ['dosen'],
      group_ids: ['grp-1'],
      unit_names: ['Jurusan Teknik Informatika'],
      created_at: ago(120),
      updated_at: ago(8),
      submitted_at: ago(120),
      verifications: [
        { stage: 1, stage_name: 'Verifikasi Unit', verifier_id: '198001012005', status: 'APPROVED', remarks: 'Sesuai', acted_at: ago(60), is_replaced: false },
        { stage: 2, stage_name: 'Verifikasi Bagian Umum', verifier_id: 'staff', status: 'APPROVED', remarks: 'Sesuai', acted_at: ago(30), is_replaced: false },
        { stage: 3, stage_name: 'Verifikasi Pimpinan', verifier_id: 'direktur', status: 'APPROVED', remarks: 'Terbit', acted_at: ago(10), is_replaced: false },
      ],
      logs: [{ id: 'log-5', status: 'PUBLISHED', remarks: 'SK resmi diterbitkan dengan nomor 004/PL29/SK/XII/2026', creator_id: 'admin', created_at: ago(8) }],
      versions: [{ id: 'ver-5', version_number: 1, status: 'PUBLISHED', notes: 'Dokumen resmi diterbitkan', editor_content: sampleHtml, filepath: 'pdf/demo-sk-rpl.pdf', is_active: true, creator_id: 'admin', created_at: ago(8) }],
    },
    {
      id: 'sub-demo-6',
      title: 'SK Pengadaan Peralatan Lab Teknik Elektro',
      type: 'Surat Keputusan',
      status: 'POSTED',
      current_stage: 1,
      total_stages: 3,
      creator_id: '198001012005',
      pickup_plan: moment().add(10, 'days').format('YYYY-MM-DD'),
      template_id: 'tpl-1',
      editor_content: sampleHtml,
      filepath: '',
      list_consider: ['Pengusul merupakan verifikator tunggal Tahap 1 sehingga perlu pengganti'],
      list_observe: ['Aturan anti self-approval'],
      list_decide: ['Menunggu Admin menunjuk pengganti Tahap 1'],
      user_ids: ['198001012005'],
      group_ids: [],
      unit_names: ['Jurusan Teknik Elektro'],
      created_at: ago(18),
      updated_at: ago(18),
      submitted_at: ago(18),
      verifications: [
        { stage: 1, stage_name: 'Verifikasi Unit', verifier_id: '198001012005', status: 'NEEDS_REPLACEMENT', remarks: 'Menunggu Admin menunjuk verifikator pengganti', acted_at: null, is_replaced: false },
        { stage: 2, stage_name: 'Verifikasi Bagian Umum', verifier_id: 'staff', status: 'PENDING', remarks: null, acted_at: null, is_replaced: false },
        { stage: 3, stage_name: 'Verifikasi Pimpinan', verifier_id: 'direktur', status: 'PENDING', remarks: null, acted_at: null, is_replaced: false },
      ],
      logs: [{ id: 'log-6', status: 'POSTED', remarks: 'Menunggu Admin menunjuk verifikator pengganti Tahap 1', creator_id: '198001012005', created_at: ago(18) }],
      versions: [],
    },
    {
      id: 'sub-demo-7',
      title: 'Surat Tugas Seminar Nasional Vokasi 2026',
      type: 'Surat Tugas',
      status: 'REVISION',
      current_stage: 1,
      total_stages: 3,
      creator_id: 'dosen',
      pickup_plan: moment().add(4, 'days').format('YYYY-MM-DD'),
      template_id: 'tpl-2',
      editor_content: '<p>Mohon melengkapi jadwal pelaksanaan seminar pada naskah.</p>',
      filepath: '',
      list_consider: [],
      list_observe: [],
      list_decide: [],
      user_ids: ['dosen'],
      group_ids: [],
      unit_names: ['Jurusan Teknik Informatika'],
      created_at: ago(72),
      updated_at: ago(14),
      submitted_at: ago(72),
      verifications: [
        { stage: 1, stage_name: 'Verifikasi Unit', verifier_id: '198001012005', status: 'REVISION', remarks: 'Tambahkan tanggal pelaksanaan & lokasi ruangan', acted_at: ago(14), is_replaced: false },
        { stage: 2, stage_name: 'Verifikasi Bagian Umum', verifier_id: 'staff', status: 'PENDING', remarks: null, acted_at: null, is_replaced: false },
        { stage: 3, stage_name: 'Verifikasi Pimpinan', verifier_id: 'direktur', status: 'PENDING', remarks: null, acted_at: null, is_replaced: false },
      ],
      logs: [{ id: 'log-7', status: 'REVISION', remarks: 'Diminta revisi pada Verifikasi Unit', reject_remarks: 'Tambahkan tanggal pelaksanaan & lokasi ruangan', creator_id: '198001012005', created_at: ago(14) }],
      versions: [],
    },
    {
      id: 'sub-demo-8',
      title: 'Draf SK Pembina UKM Mahasiswa',
      type: 'Surat Keputusan',
      status: 'DRAFT',
      current_stage: 1,
      total_stages: 3,
      creator_id: 'dosen',
      pickup_plan: moment().add(14, 'days').format('YYYY-MM-DD'),
      template_id: 'tpl-1',
      editor_content: '<p>Draf awal pembina UKM Mahasiswa Polibatam.</p>',
      filepath: '',
      list_consider: ['Pembinaan organisasi kemahasiswaan'],
      list_observe: ['Pedoman Kemahasiswaan'],
      list_decide: ['Menunjuk dosen pembina UKM'],
      user_ids: ['dosen'],
      group_ids: [],
      unit_names: ['Jurusan Teknik Informatika'],
      created_at: ago(20),
      updated_at: ago(20),
      drafted_at: ago(20),
      verifications: [],
      logs: [{ id: 'log-8', status: 'DRAFT', remarks: 'Simpan draft awal', creator_id: 'dosen', created_at: ago(20) }],
      versions: [],
    },
  ]

  const documents = [
    {
      id: 'doc-demo-1',
      code: '004/PL29/SK/XII/2026',
      name: 'SK Susunan Pengurus Lab Rekayasa Perangkat Lunak',
      type: 'SURAT_KEPUTUSAN',
      date: ago(8),
      filepath: 'pdf/demo-sk-rpl.pdf',
      pdf_filepath: 'pdf/demo-sk-rpl.pdf',
      remarks: 'Dokumen resmi diterbitkan',
      submission_id: 'sub-demo-5',
      creator_id: 'admin',
      users: [{ user_id: 'dosen' }],
      groups: [{ group_id: 'grp-1' }],
      units: [{ unit_name: 'Jurusan Teknik Informatika' }],
      created_at: ago(8),
    },
    {
      id: 'doc-demo-2',
      code: '002/PL29/ST/XII/2026',
      name: 'Surat Tugas Pelatihan K3 Laboratorium',
      type: 'SURAT_TUGAS',
      date: ago(50),
      filepath: 'pdf/demo-st-k3.pdf',
      pdf_filepath: 'pdf/demo-st-k3.pdf',
      remarks: '',
      submission_id: null,
      creator_id: 'admin',
      users: [{ user_id: 'dosen' }, { user_id: '198001012005' }],
      groups: [],
      units: [{ unit_name: 'Jurusan Teknik Informatika' }],
      created_at: ago(50),
    },
  ]

  const regulations = [
    { id: 'reg-1', title: 'UU No. 12 Tahun 2012 tentang Pendidikan Tinggi', filepath: 'uu-12-2012.pdf', created_at: ago(300) },
    { id: 'reg-2', title: 'Permendikbudristek No. 53 Tahun 2023 tentang Penjaminan Mutu Pendidikan Tinggi', filepath: 'permen-53-2023.pdf', created_at: ago(250) },
  ]

  const notifications = [
    { id: 'notif-1', user_id: '198001012005', title: 'Tugas Verifikasi Unit (Tahap 1)', message: 'Pengajuan "SK Panitia Pengabdian Masyarakat Prodi TI 2026" menunggu keputusan Anda.', link: '/submission/sub-demo-1', is_read: false, created_at: ago(6) },
    { id: 'notif-2', user_id: 'staff', title: 'Tugas Verifikasi Bagian Umum (Tahap 2)', message: 'Pengajuan "SK Tim Reviewer Penelitian Dosen Muda 2026" menunggu verifikasi Anda.', link: '/submission/sub-demo-2', is_read: false, created_at: ago(12) },
    { id: 'notif-3', user_id: 'direktur', title: 'Tugas Verifikasi Pimpinan (Tahap 3)', message: 'Pengajuan "SK Penugasan Dosen Pembimbing Magang Industri" menunggu pengesahan Anda.', link: '/submission/sub-demo-3', is_read: false, created_at: ago(4) },
    { id: 'notif-4', user_id: 'admin', title: 'Perlu Verifikator Pengganti (Verifikasi Unit)', message: 'Pengusul Ahmad Fauzi adalah satu-satunya verifikator Tahap 1 pada "SK Pengadaan Peralatan Lab Teknik Elektro".', link: '/submission/sub-demo-6', is_read: false, created_at: ago(18) },
    { id: 'notif-5', user_id: 'dosen', title: 'Pengajuan SK Perlu Revisi', message: '"Surat Tugas Seminar Nasional Vokasi 2026" perlu diperbaiki.', link: '/submission/sub-demo-7', is_read: false, created_at: ago(14) },
  ]

  return { users, units, groups, documentTypes, templates, numberingPatterns, stages, submissions, documents, regulations, notifications }
}

const loadDb = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // ignore corrupted local storage
  }
  const seed = createSeedState()
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seed))

  return seed
}

const saveDb = db => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db))
  } catch {
    // ignore storage quota errors
  }
}

const getVerifierStagesForUser = (db, user) => {
  if (!user) return []
  if (user.is_admin || user.role === 'ADMIN') return [1, 2, 3]
  const set = new Set()
  for (const st of db.stages) {
    if (st.verifierIds.includes(user.id)) set.add(st.stage)
  }
  if (db.units.some(u => u.leader_id === user.id)) set.add(1)
  for (const sub of db.submissions) {
    if (sub.status !== 'POSTED' || sub.creator_id === user.id) continue
    for (const v of sub.verifications || []) {
      if (v.status === 'PENDING' && v.verifier_id === user.id) set.add(v.stage)
    }
  }

  return Array.from(set).sort((a, b) => a - b)
}

const resolveSessionUser = (db, headers = {}) => {
  const auth = typeof headers?.get === 'function'
    ? headers.get('Authorization')
    : (headers?.Authorization || headers?.authorization || '')
  const token = String(auth || '').replace(/^Bearer\s+/i, '').trim()
  let userId = token.startsWith('demo-token:') ? token.slice('demo-token:'.length) : ''
  if (!userId) {
    try {
      userId = JSON.parse(localStorage.getItem('App-User') || 'null')?.id || ''
    } catch {
      userId = ''
    }
  }
  const user = db.users.find(u => !u.is_deleted && (u.id === userId || u.nip === userId))
  if (!user) return null

  return { ...clone(user), verifier_stages: getVerifierStagesForUser(db, user) }
}

const hydrateVerificationSteps = (db, sub) => {
  const totalStages = Number(sub.total_stages) || 3
  const currentStage = Number(sub.current_stage) || 1
  const findUser = id => db.users.find(u => u.id === id) || null

  return db.stages
    .filter(sc => sc.stage <= totalStages)
    .map(sc => {
      const v = (sub.verifications || []).find(x => x.stage === sc.stage)
      let state = 'PENDING'
      if (v?.status === 'APPROVED') state = 'DONE'
      else if (v?.status === 'REVISION') state = 'REVISION'
      else if (v?.status === 'REJECTED') state = 'REJECTED'
      else if (v?.status === 'NEEDS_REPLACEMENT') state = 'NEEDS_REPLACEMENT'
      else if (sub.status === 'REVISION' && currentStage === sc.stage) state = 'REVISION'
      else if (sub.status === 'REJECTED' && currentStage === sc.stage) state = 'REJECTED'
      else if (['APPROVED', 'PUBLISHED'].includes(sub.status)) state = 'DONE'
      else if (sub.status !== 'DRAFT' && sc.stage < currentStage) state = 'DONE'
      else if (sub.status === 'POSTED' && sc.stage === currentStage) state = 'CURRENT'

      const acted = ['DONE', 'REVISION', 'REJECTED'].includes(state)
      const assigned = v?.verifier_id && v.verifier_id !== sub.creator_id && v?.status !== 'NEEDS_REPLACEMENT' ? findUser(v.verifier_id) : null
      const candidates = sc.verifierIds.map(findUser).filter(u => u && u.id !== sub.creator_id)
      const verifiers = state === 'NEEDS_REPLACEMENT'
        ? []
        : v?.is_replaced && assigned
        ? [assigned]
        : sc.is_by_unit && assigned
        ? [assigned]
        : candidates.length > 0
        ? candidates
        : assigned
        ? [assigned]
        : []

      return {
        stage: sc.stage,
        name: v?.stage_name || sc.name,
        state,
        needs_replacement: state === 'NEEDS_REPLACEMENT',
        verifiers: acted && assigned ? [assigned] : verifiers,
        acted_by: acted ? assigned : null,
        acted_at: acted ? v?.acted_at : null,
        remarks: state === 'REJECTED' || state === 'REVISION' ? v?.remarks : null,
      }
    })
}

const hydrateSubmission = (db, sub, me) => {
  const findUser = id => clone(db.users.find(u => u.id === id) || null)
  const steps = hydrateVerificationSteps(db, sub)
  const verifications = steps.map(step => {
    const v = (sub.verifications || []).find(x => x.stage === step.stage)
    const assigned = step.needs_replacement ? null : findUser(v?.verifier_id)

    return {
      id: `${sub.id}-v${step.stage}`,
      stage: step.stage,
      stage_name: step.name,
      verifier_id: v?.verifier_id || null,
      verifier: assigned,
      status: v?.status || 'PENDING',
      needs_replacement: step.needs_replacement,
      acted_by: step.acted_by,
      acted_at: step.acted_at,
      remarks: v?.remarks || null,
      candidate_verifiers: step.verifiers.map(u => ({ id: u.id, nip: u.nip, nama: u.nama, unit: u.unit })),
    }
  })

  const currentStep = steps.find(s => s.stage === sub.current_stage)

  return {
    ...clone(sub),
    creator: findUser(sub.creator_id),
    template: clone(db.templates.find(t => t.id === sub.template_id) || null),
    users: (sub.user_ids || []).map(uid => ({ user_id: uid, user: findUser(uid) })),
    groups: (sub.group_ids || []).map(gid => ({ group_id: gid, group: clone(db.groups.find(g => g.id === gid) || null) })),
    units: (sub.unit_names || []).map(name => ({ unit_name: name })),
    attachments: [],
    verifications,
    verification_steps: steps,
    needs_replacement: Boolean(currentStep?.needs_replacement),
    logs: (sub.logs || []).map(l => ({ ...clone(l), creator: findUser(l.creator_id) })),
    versions: (sub.versions || []).map(v => ({ ...clone(v), creator: findUser(v.creator_id) })),
    is_tagged: Boolean(me && (sub.user_ids || []).includes(me.id)),
  }
}

const initVerificationRows = (db, sub) => {
  const creatorUnit = db.units.find(u => u.name === (db.users.find(x => x.id === sub.creator_id)?.unit || ''))
  sub.verifications = db.stages.map(sc => {
    let picked = sc.stage === 1 && creatorUnit?.leader_id && creatorUnit.leader_id !== sub.creator_id
      ? creatorUnit.leader_id
      : sc.verifierIds.find(id => id !== sub.creator_id) || null
    const needs = !picked

    return {
      stage: sc.stage,
      stage_name: sc.name,
      verifier_id: picked || sub.creator_id || 'admin',
      status: needs ? 'NEEDS_REPLACEMENT' : 'PENDING',
      remarks: needs ? 'Menunggu Admin menunjuk verifikator pengganti' : null,
      acted_at: null,
      is_replaced: false,
    }
  })
}

const canUserApproveStage = (db, sub, user, stageNo) => {
  if (!user || sub.status !== 'POSTED' || sub.current_stage !== stageNo || sub.creator_id === user.id) return false
  const v = (sub.verifications || []).find(x => x.stage === stageNo)
  if (!v || v.status !== 'PENDING') return false
  if (user.is_admin || user.role === 'ADMIN') return true
  if (v.verifier_id === user.id) return true
  if (v.is_replaced) return false
  const sc = db.stages.find(s => s.stage === stageNo)
  if (sc?.verifierIds.includes(user.id)) return true
  if (stageNo === 1) {
    const creatorUnit = db.users.find(u => u.id === sub.creator_id)?.unit

    return db.units.some(u => u.leader_id === user.id && u.name === creatorUnit)
  }

  return false
}

const resOk = (config, data, extra = {}) => ({
  data: { status: true, message: extra.message || 'Berhasil', data, ...extra },
  status: 200,
  statusText: 'OK',
  headers: {},
  config,
})

const resErr = (config, status, message) => Promise.reject({
  response: { status, data: { status: false, message } },
  config,
})

export const handleDemoRequest = async config => {
  const method = String(config.method || 'GET').toUpperCase()
  const rawUrl = String(config.url || '/')
  const [rawPath, qs] = rawUrl.split('?')
  const path = rawPath.replace(/^https?:\/\/[^/]+/, '').replace(/^\/api\/v1/, '') || '/'
  const params = { ...(config.params || {}) }
  if (qs) {
    for (const [k, v] of new URLSearchParams(qs).entries()) params[k] = v
  }
  const body = parseBody(config.data)
  const db = loadDb()

  // Auth
  if (method === 'POST' && path === '/login') {
    const key = String(body.username || '').trim().toLowerCase()
    const aliases = { ahmad: '198001012005', ahmadfauzi: '198001012005', budi: 'dosen', budisantoso: 'dosen', siti: 'staff', hendra: '197903032003', wadir: '197903032003' }
    const nip = aliases[key] || key
    const found = db.users.find(u => !u.is_deleted && (u.nip.toLowerCase() === nip || u.id.toLowerCase() === nip))
    if (!found) return resErr(config, 401, 'Akun demo tersedia: admin, dosen, 198001012005, staff, direktur')
    const userPayload = { ...clone(found), verifier_stages: getVerifierStagesForUser(db, found) }

    return resOk(config, { user: userPayload, token: `demo-token:${found.id}` }, { message: 'Login berhasil (Mode Demo)' })
  }

  const me = resolveSessionUser(db, config.headers)
  if (!me) return resErr(config, 401, 'Sesi demo habis, silakan login ulang')
  if (method === 'GET' && path === '/whoami') return resOk(config, me)

  // Dashboard
  if (method === 'GET' && path === '/dashboard') {
    const visibleDocs = me.is_admin ? db.documents : db.documents.filter(d => d.users.some(u => u.user_id === me.id) || d.units.some(u => u.unit_name === me.unit))
    const histories = visibleDocs.slice(0, 10).map(d => clone(d))

    return resOk(config, {
      surat_tugas_count: visibleDocs.filter(d => d.type === 'SURAT_TUGAS').length,
      surat_keputusan_count: visibleDocs.filter(d => d.type === 'SURAT_KEPUTUSAN').length,
      histories,
    })
  }
  if (method === 'GET' && path === '/dashboard/submission-by-status-bar-chart') {
    const datasets = SUB_STATUSES.map((status, idx) => {
      const data = Array(12).fill(0)
      for (const s of db.submissions) {
        if (s.status === status) data[new Date(s.created_at).getMonth()] += 1
      }

      return { label: status, fill: false, tension: 0.5, backgroundColor: STATUS_COLORS[idx], borderColor: STATUS_COLORS[idx], pointBorderColor: 'transparent', data }
    })

    return resOk(config, { labels: MONTHS, datasets })
  }
  if (method === 'GET' && path === '/dashboard/submission-by-status-donut-chart') {
    const datasets = SUB_STATUSES.map(st => db.submissions.filter(s => s.status === st).length)

    return resOk(config, { labels: SUB_STATUSES, datasets })
  }

  // Notifications
  if (method === 'GET' && path === '/notification') {
    const list = db.notifications.filter(n => n.user_id === me.id)
    const unreadCount = list.filter(n => !n.is_read).length
    const rows = params.unread_only === 'true' ? list.filter(n => !n.is_read) : list

    return resOk(config, { notifications: rows.sort((a, b) => b.created_at.localeCompare(a.created_at)), unread_count: unreadCount })
  }
  if (method === 'PUT' && path === '/notification/read-all') {
    db.notifications.forEach(n => { if (n.user_id === me.id) n.is_read = true })
    saveDb(db)

    return resOk(config, null)
  }
  let m
  if ((m = path.match(/^\/notification\/([^/]+)\/(read|unread)$/)) && method === 'PUT') {
    const n = db.notifications.find(x => x.id === m[1] && x.user_id === me.id)
    if (n) { n.is_read = m[2] === 'read'; saveDb(db) }

    return resOk(config, n || null)
  }
  if ((m = path.match(/^\/notification\/([^/]+)$/)) && method === 'DELETE') {
    db.notifications = db.notifications.filter(x => !(x.id === m[1] && x.user_id === me.id))
    saveDb(db)

    return resOk(config, null)
  }

  // Submissions
  if (method === 'POST' && path === '/submission/draft-document') {
    const html = body.file ? '<h3>Naskah Dokumen Word (Demo Upload)</h3><p>Berkas .docx berhasil dimuat dalam mode demo.</p>' : (body.html || '<p></p>')

    return resOk(config, { html, filepath: body.existing_filepath || `demo-draft-${Date.now()}.docx` })
  }
  if (method === 'GET' && path === '/submission') {
    const scoped = me.is_admin || me.role === 'STAFF_TU'
      ? db.submissions
      : db.submissions.filter(s => s.creator_id === me.id || (s.user_ids || []).includes(me.id) || (s.verifications || []).some(v => v.verifier_id === me.id) || me.verifier_stages.includes(s.current_stage))
    const meta = { ALL: scoped.length, DRAFT: 0, POSTED: 0, REVISION: 0, APPROVED: 0, PUBLISHED: 0, REJECTED: 0 }
    scoped.forEach(s => { if (meta[s.status] !== undefined) meta[s.status] += 1 })
    const q = String(params.search || '').toLowerCase()
    const filtered = scoped.filter(s =>
      (!params.status || params.status === 'ALL' || s.status === params.status) &&
      (!params.type || s.type === params.type) &&
      (!q || s.title.toLowerCase().includes(q)))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map(s => hydrateSubmission(db, s, me))
    const { rows, pagination } = paginate(filtered, params)

    return resOk(config, rows, { pagination, meta })
  }
  if (method === 'POST' && path === '/submission') {
    const now = new Date().toISOString()
    const sub = {
      id: `sub-demo-${Date.now()}`,
      title: body.title || 'Pengajuan SK Baru',
      type: body.type || 'Surat Keputusan',
      status: body.status || 'DRAFT',
      current_stage: 1,
      total_stages: 3,
      creator_id: me.id,
      pickup_plan: body.pickup_plan || moment().add(7, 'days').format('YYYY-MM-DD'),
      template_id: body.template_id || null,
      editor_content: body.editor_content || '<p></p>',
      filepath: typeof body.filepath === 'string' ? body.filepath : '',
      list_consider: Array.isArray(body.list_consider) ? body.list_consider : [],
      list_observe: Array.isArray(body.list_observe) ? body.list_observe : [],
      list_decide: Array.isArray(body.list_decide) ? body.list_decide : [],
      user_ids: Array.isArray(body.users) ? body.users : [],
      group_ids: Array.isArray(body.groups) ? body.groups : [],
      unit_names: Array.isArray(body.units) ? body.units : [],
      created_at: now,
      updated_at: now,
      drafted_at: body.status === 'DRAFT' ? now : null,
      submitted_at: body.status === 'POSTED' ? now : null,
      verifications: [],
      logs: [{ id: `log-${Date.now()}`, status: body.status || 'DRAFT', remarks: `${me.nama} membuat pengajuan ${body.title || ''}`, creator_id: me.id, created_at: now }],
      versions: [{ id: `ver-${Date.now()}`, version_number: 1, status: body.status || 'DRAFT', notes: body.status === 'DRAFT' ? 'Simpan draft awal' : 'Pengajuan awal', editor_content: body.editor_content || '', filepath: '', is_active: false, creator_id: me.id, created_at: now }],
    }
    if (sub.status === 'POSTED') initVerificationRows(db, sub)
    db.submissions.unshift(sub)
    saveDb(db)

    return resOk(config, hydrateSubmission(db, sub, me))
  }
  if ((m = path.match(/^\/submission\/([^/]+)\/document$/)) && method === 'GET') {
    const sub = db.submissions.find(s => s.id === m[1])
    if (!sub) return resErr(config, 404, 'Pengajuan tidak ditemukan')

    return resOk(config, { html: sub.editor_content || '<p></p>', filepath: sub.filepath || '' })
  }
  if ((m = path.match(/^\/submission\/([^/]+)\/versions$/)) && method === 'GET') {
    const sub = db.submissions.find(s => s.id === m[1])

    return resOk(config, (sub?.versions || []).map(v => ({ ...clone(v), creator: clone(db.users.find(u => u.id === v.creator_id) || null) })))
  }
  if ((m = path.match(/^\/submission\/([^/]+)\/verification$/)) && method === 'GET') {
    const sub = db.submissions.find(s => s.id === m[1])
    if (!sub) return resErr(config, 404, 'Pengajuan tidak ditemukan')

    return resOk(config, { current_stage: sub.current_stage, steps: hydrateVerificationSteps(db, sub) })
  }
  if ((m = path.match(/^\/submission\/([^/]+)\/replace-verifier$/)) && method === 'PUT') {
    if (!me.is_admin && me.role !== 'ADMIN') return resErr(config, 403, 'Hanya Admin yang dapat mengganti verifikator')
    const sub = db.submissions.find(s => s.id === m[1])
    if (!sub) return resErr(config, 404, 'Pengajuan tidak ditemukan')
    const rep = db.users.find(u => u.id === body.verifier_id || u.nip === body.verifier_id)
    if (!rep || rep.id === sub.creator_id) return resErr(config, 400, 'Pengganti tidak valid atau merupakan pengusul sendiri')
    const target = sub.verifications.find(v => v.stage === Number(body.stage))
    if (!target) return resErr(config, 404, 'Tahap tidak ditemukan')
    target.verifier_id = rep.id
    target.status = 'PENDING'
    target.remarks = null
    target.acted_at = null
    target.is_replaced = true
    sub.updated_at = new Date().toISOString()
    sub.logs.unshift({ id: `log-${Date.now()}`, status: sub.status, remarks: `Admin menunjuk ${rep.nama} sebagai verifikator pengganti Tahap ${target.stage}`, creator_id: me.id, created_at: sub.updated_at })
    db.notifications.unshift({ id: `notif-${Date.now()}`, user_id: rep.id, title: `Ditunjuk Verifikator Pengganti Tahap ${target.stage}`, message: `Anda ditunjuk untuk "${sub.title}".`, link: `/submission/${sub.id}`, is_read: false, created_at: sub.updated_at })
    saveDb(db)

    return resOk(config, hydrateSubmission(db, sub, me), { message: `Verifikator pengganti Tahap ${target.stage} ditetapkan.` })
  }
  if ((m = path.match(/^\/submission\/publish\/([^/]+)$/)) && method === 'PUT') {
    const sub = db.submissions.find(s => s.id === m[1])
    if (!sub) return resErr(config, 404, 'Pengajuan tidak ditemukan')
    const now = new Date().toISOString()
    const code = String(body.code || '').trim() || `00${db.documents.length + 5}/PL29/SK/XII/2026`
    const docId = `doc-demo-${Date.now()}`
    sub.status = 'PUBLISHED'
    sub.code = code
    sub.published_at = now
    sub.updated_at = now
    sub.filepath = `pdf/${docId}.pdf`
    sub.logs.unshift({ id: `log-${Date.now()}`, status: 'PUBLISHED', remarks: `Dokumen resmi diterbitkan (${code})`, creator_id: me.id, created_at: now })
    db.documents.unshift({
      id: docId,
      code,
      name: body.title || sub.title,
      type: String(body.type || sub.type || '').toLowerCase().includes('tugas') ? 'SURAT_TUGAS' : 'SURAT_KEPUTUSAN',
      date: body.date || now,
      filepath: `pdf/${docId}.pdf`,
      pdf_filepath: `pdf/${docId}.pdf`,
      remarks: '',
      submission_id: sub.id,
      creator_id: me.id,
      users: (body.users || sub.user_ids || []).map(uid => ({ user_id: uid })),
      groups: (body.groups || sub.group_ids || []).map(gid => ({ group_id: gid })),
      units: (body.units || sub.unit_names || []).map(u => ({ unit_name: u })),
      created_at: now,
    })
    saveDb(db)

    return resOk(config, hydrateSubmission(db, sub, me))
  }
  if ((m = path.match(/^\/submission\/status\/([^/]+)$/)) && method === 'PUT') {
    const sub = db.submissions.find(s => s.id === m[1])
    if (!sub) return resErr(config, 404, 'Pengajuan tidak ditemukan')
    const now = new Date().toISOString()
    sub.status = body.status || sub.status
    sub.updated_at = now
    if (sub.status === 'POSTED') {
      sub.submitted_at = sub.submitted_at || now
      if (!sub.verifications?.length) initVerificationRows(db, sub)
    }
    saveDb(db)

    return resOk(config, hydrateSubmission(db, sub, me))
  }
  if ((m = path.match(/^\/submission\/([^/]+)$/)) && ['GET', 'PUT', 'DELETE'].includes(method)) {
    const idx = db.submissions.findIndex(s => s.id === m[1])
    if (idx === -1) return resErr(config, 404, 'Pengajuan tidak ditemukan')
    const sub = db.submissions[idx]
    if (method === 'GET') return resOk(config, hydrateSubmission(db, sub, me))
    if (method === 'DELETE') {
      db.submissions.splice(idx, 1)
      saveDb(db)

      return resOk(config, null, { message: 'Pengajuan dihapus' })
    }
    const prevStatus = sub.status
    const now = new Date().toISOString()
    Object.assign(sub, {
      title: body.title ?? sub.title,
      type: body.type ?? sub.type,
      pickup_plan: body.pickup_plan ?? sub.pickup_plan,
      template_id: body.template_id ?? sub.template_id,
      editor_content: body.editor_content ?? sub.editor_content,
      status: body.status ?? sub.status,
      updated_at: now,
    })
    if (Array.isArray(body.users)) sub.user_ids = body.users
    if (Array.isArray(body.groups)) sub.group_ids = body.groups
    if (Array.isArray(body.units)) sub.unit_names = body.units
    if (sub.status === 'POSTED') {
      sub.submitted_at = now
      if (prevStatus === 'DRAFT' || !sub.verifications?.length) {
        initVerificationRows(db, sub)
      } else if (['REVISION', 'REJECTED'].includes(prevStatus)) {
        sub.current_stage = 1
        sub.verifications.forEach(v => {
          v.status = v.verifier_id === sub.creator_id ? 'NEEDS_REPLACEMENT' : 'PENDING'
          v.remarks = v.status === 'NEEDS_REPLACEMENT' ? 'Menunggu Admin menunjuk verifikator pengganti' : null
          v.acted_at = null
        })
      }
    }
    sub.versions.unshift({ id: `ver-${Date.now()}`, version_number: sub.versions.length + 1, status: sub.status, notes: 'Pembaruan dokumen', editor_content: sub.editor_content, filepath: '', is_active: false, creator_id: me.id, created_at: now })
    sub.logs.unshift({ id: `log-${Date.now()}`, status: sub.status, remarks: `${me.nama} memperbarui pengajuan`, creator_id: me.id, created_at: now })
    saveDb(db)

    return resOk(config, hydrateSubmission(db, sub, me))
  }

  // Verification
  if (method === 'GET' && path === '/verification/stages') {
    const data = db.stages.map(s => ({
      stage: s.stage,
      name: s.name,
      description: s.description,
      is_by_unit: s.is_by_unit,
      verifiers: s.verifierIds.map(id => clone(db.users.find(u => u.id === id))).filter(Boolean),
    }))

    return resOk(config, data)
  }
  if ((m = path.match(/^\/verification\/stages\/(\d)\/verifiers(?:\/([^/]+))?$/))) {
    const sc = db.stages.find(s => s.stage === Number(m[1]))
    if (!sc) return resErr(config, 404, 'Tahap tidak ditemukan')
    if (method === 'POST') {
      const u = db.users.find(x => x.nip === body.nip || x.id === body.nip)
      if (!u) return resErr(config, 404, 'Pegawai tidak ditemukan')
      if (!sc.verifierIds.includes(u.id)) sc.verifierIds.push(u.id)
      saveDb(db)

      return resOk(config, sc, { message: `${u.nama} ditambahkan ke Tahap ${sc.stage}` })
    }
    if (method === 'DELETE') {
      const u = db.users.find(x => x.nip === m[2] || x.id === m[2])
      sc.verifierIds = sc.verifierIds.filter(id => id !== m[2] && id !== u?.id)
      saveDb(db)

      return resOk(config, sc, { message: 'Verifikator dihapus dari tahap' })
    }
  }
  if (method === 'GET' && path === '/verification/approvals') {
    const stageNo = Number(params.stage) || 1
    const q = String(params.search || '').toLowerCase()
    const isAdminUser = me.is_admin || me.role === 'ADMIN'
    const eligibleForStage = (sub, st) => {
      if (sub.status !== 'POSTED' || sub.current_stage !== st) return false
      const v = (sub.verifications || []).find(x => x.stage === st)
      if (isAdminUser) return true
      if (v?.status !== 'PENDING' || sub.creator_id === me.id) return false

      return canUserApproveStage(db, sub, me, st)
    }
    const per_stage = {
      1: db.submissions.filter(s => eligibleForStage(s, 1)).length,
      2: db.submissions.filter(s => eligibleForStage(s, 2)).length,
      3: db.submissions.filter(s => eligibleForStage(s, 3)).length,
    }
    const matched = db.submissions
      .filter(s => eligibleForStage(s, stageNo) && (!q || s.title.toLowerCase().includes(q)))
      .map(s => ({ ...hydrateSubmission(db, s, me), stage_entered_at: s.updated_at }))
    const { rows, pagination } = paginate(matched, params)

    return resOk(config, rows, { pagination, meta: { per_stage } })
  }
  if ((m = path.match(/^\/verification\/approvals\/([^/]+)\/(approve|revision|reject)$/)) && method === 'PUT') {
    const sub = db.submissions.find(s => s.id === m[1])
    if (!sub) return resErr(config, 404, 'Pengajuan tidak ditemukan')
    const v = (sub.verifications || []).find(x => x.stage === sub.current_stage)
    if (v?.status === 'NEEDS_REPLACEMENT') return resErr(config, 400, 'Tahap ini menunggu penunjukan verifikator pengganti oleh Admin')
    if (!canUserApproveStage(db, sub, me, sub.current_stage)) return resErr(config, 403, 'Anda tidak berwenang memverifikasi tahap ini')
    const now = new Date().toISOString()
    v.verifier_id = me.id
    v.acted_at = now
    v.remarks = body.remarks || ''
    if (m[2] === 'approve') {
      v.status = 'APPROVED'
      sub.logs.unshift({ id: `log-${Date.now()}`, status: `TAHAP_${sub.current_stage}_DISETUJUI`, remarks: `Disetujui pada ${v.stage_name} oleh ${me.nama}`, creator_id: me.id, created_at: now })
      if (sub.current_stage >= (sub.total_stages || 3)) sub.status = 'APPROVED'
      else sub.current_stage += 1
    } else {
      const nextStatus = m[2] === 'revision' ? 'REVISION' : 'REJECTED'
      v.status = nextStatus
      sub.status = nextStatus
      sub.logs.unshift({ id: `log-${Date.now()}`, status: nextStatus, remarks: `${nextStatus === 'REVISION' ? 'Diminta revisi' : 'Ditolak'} oleh ${me.nama}`, reject_remarks: body.remarks || '', creator_id: me.id, created_at: now })
    }
    sub.updated_at = now
    saveDb(db)

    return resOk(config, hydrateSubmission(db, sub, me), { message: 'Keputusan verifikasi berhasil disimpan (Mode Demo)' })
  }

  // Documents (Naskah Dinas)
  if ((m = path.match(/^\/document\/([^/]+)\/download$/)) && method === 'GET') {
    const doc = db.documents.find(d => d.id === m[1])
    if (!doc) return resErr(config, 404, 'Dokumen tidak ditemukan')
    const sub = db.submissions.find(s => s.id === doc.submission_id)
    const signer = db.users.find(u => u.id === 'direktur') || me
    const blob = buildMinimalPdfBlob({
      title: doc.name,
      code: doc.code,
      date: moment(doc.date).format('DD MMMM YYYY'),
      signer: `${signer.nama} (${signer.nip})`,
      tte: signer.tte_link || sub?.code || 'Demo TTE',
    })

    return { data: blob, status: 200, statusText: 'OK', headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${(doc.code || doc.id).replace(/[^\w.-]+/g, '_')}.pdf"` }, config }
  }
  if (method === 'GET' && path === '/document') {
    const q = String(params.search || '').toLowerCase()
    const visible = me.is_admin ? db.documents : db.documents.filter(d => d.users.some(u => u.user_id === me.id) || d.units.some(u => u.unit_name === me.unit) || d.groups.some(g => db.groups.find(x => x.id === g.group_id)?.users.some(u => u.user_id === me.id)))
    const list = visible.filter(d => (!params.type || params.type === 'ALL' || d.type === params.type) && (!q || `${d.name} ${d.code}`.toLowerCase().includes(q))).map(d => ({ ...clone(d), creator: clone(db.users.find(u => u.id === d.creator_id) || null) }))
    const { rows, pagination } = paginate(list, params)

    return resOk(config, rows, { pagination })
  }
  if ((m = path.match(/^\/document\/([^/]+)$/)) && ['GET', 'PUT', 'DELETE'].includes(method)) {
    const idx = db.documents.findIndex(d => d.id === m[1])
    if (idx === -1) return resErr(config, 404, 'Dokumen tidak ditemukan')
    if (method === 'DELETE') { db.documents.splice(idx, 1); saveDb(db); return resOk(config, null, { message: 'Dokumen dihapus' }) }
    if (method === 'PUT') { Object.assign(db.documents[idx], body); saveDb(db) }

    return resOk(config, clone(db.documents[idx]))
  }

  // Users & Profile
  if (method === 'GET' && path === '/user/profile') return resOk(config, me)
  if (method === 'PUT' && path === '/user/profile') {
    const target = db.users.find(u => u.id === me.id)
    if (body.email !== undefined) target.email = body.email
    if (body.line_number !== undefined) target.line_number = body.line_number
    if (body.tte_file instanceof File) target.tte_link = `tte-demo-${body.tte_file.name}`
    else if (body.tte_link !== undefined) target.tte_link = body.tte_link || null
    saveDb(db)

    return resOk(config, { ...clone(target), verifier_stages: getVerifierStagesForUser(db, target) }, { message: 'Profil & TTE diperbarui' })
  }
  if (method === 'GET' && path === '/user') {
    const q = String(params.search || '').toLowerCase()
    const list = db.users.filter(u => !u.is_deleted && (!q || `${u.nama} ${u.nip} ${u.unit}`.toLowerCase().includes(q))).map(clone)
    const { rows, pagination } = paginate(list, params)

    return resOk(config, rows, { pagination })
  }
  if (method === 'POST' && path === '/user') {
    const newUser = { id: body.nip || `usr-${Date.now()}`, ...body, is_admin: body.role === 'ADMIN', is_active: true, is_deleted: false }
    db.users.push(newUser); saveDb(db)

    return resOk(config, newUser, { message: 'Pegawai ditambahkan' })
  }
  if ((m = path.match(/^\/user\/role\/([^/]+)$/)) && method === 'PUT') {
    const target = db.users.find(u => u.nip === m[1] || u.id === m[1])
    if (!target) return resErr(config, 404, 'Pegawai tidak ditemukan')
    target.role = body.role; target.is_admin = body.role === 'ADMIN'; saveDb(db)

    return resOk(config, target, { message: 'Role diperbarui' })
  }
  if ((m = path.match(/^\/user\/([^/]+)$/)) && ['GET', 'PUT', 'DELETE'].includes(method)) {
    const idx = db.users.findIndex(u => u.id === m[1] || u.nip === m[1])
    if (idx === -1) return resErr(config, 404, 'Pegawai tidak ditemukan')
    if (method === 'DELETE') { db.users[idx].is_deleted = true; saveDb(db); return resOk(config, null, { message: 'Pegawai dihapus' }) }
    if (method === 'PUT') { Object.assign(db.users[idx], body); if (body.role) db.users[idx].is_admin = body.role === 'ADMIN'; saveDb(db) }

    return resOk(config, clone(db.users[idx]))
  }

  // Simple CRUD collections (unit, group, document-types, templates, numbering, regulation)
  const simpleCrud = (prefix, listKey, singleFields = item => item) => {
    if (path === prefix && method === 'GET') {
      const q = String(params.search || '').toLowerCase()
      const filtered = db[listKey].filter(x => (!q || JSON.stringify(x).toLowerCase().includes(q)) && (params.is_active === undefined || String(x.is_active) === String(params.is_active))).map(x => singleFields(clone(x)))
      if (prefix === '/document-types' || prefix === '/templates' || prefix === '/numbering') return resOk(config, filtered)
      const { rows, pagination } = paginate(filtered, params)

      return resOk(config, rows, { pagination })
    }
    if (path === prefix && method === 'POST') {
      const item = { id: `${listKey}-${Date.now()}`, ...body, is_active: body.is_active ?? true, created_at: new Date().toISOString() }
      db[listKey].unshift(item); saveDb(db)

      return resOk(config, item)
    }
    const matchId = path.match(new RegExp(`^${prefix}/([^/]+)$`))
    if (matchId && ['GET', 'PUT', 'DELETE'].includes(method)) {
      const idx = db[listKey].findIndex(x => x.id === matchId[1])
      if (idx === -1) return resErr(config, 404, 'Data tidak ditemukan')
      if (method === 'DELETE') { db[listKey].splice(idx, 1); saveDb(db); return resOk(config, null) }
      if (method === 'PUT') { Object.assign(db[listKey][idx], body); saveDb(db) }

      return resOk(config, singleFields(clone(db[listKey][idx])))
    }

    return null
  }

  if ((m = path.match(/^\/templates\/([^/]+)\/content$/)) && method === 'GET') {
    const tpl = db.templates.find(t => t.id === m[1])

    return resOk(config, { html: tpl?.html || '<p>Isi template</p>', filepath: tpl?.filepath || '', schema_fields: tpl?.schema_fields || [] })
  }
  if (path === '/numbering/preview' && method === 'GET') {
    const p = db.numberingPatterns.find(n => n.type === params.type) || db.numberingPatterns[0]
    const next = (p?.last_number || 0) + 1
    const suggested = String(p?.pattern || '{NO}/PL29/SK/{ROMAWI}/{TAHUN}').replace('{NO}', String(next).padStart(3, '0')).replace('{ROMAWI}', 'XII').replace('{TAHUN}', '2026')

    return resOk(config, { pattern: p?.pattern, next_number: next, suggested_code: suggested })
  }
  if (path === '/backup/export' && method === 'POST') {
    return { data: new Blob([JSON.stringify(db, null, 2)], { type: 'application/zip' }), status: 200, statusText: 'OK', headers: { 'content-disposition': 'attachment; filename="sepakat-demo-backup.zip"' }, config }
  }
  if (path === '/backup/restore' && method === 'POST') {
    localStorage.removeItem(STORAGE_KEY)

    return resOk(config, { restored: true }, { message: 'Data demo berhasil direset ke kondisi awal.' })
  }

  const crudHandled =
    simpleCrud('/unit', 'units', u => ({ ...u, leader: clone(db.users.find(x => x.id === u.leader_id) || null) })) ||
    simpleCrud('/group', 'groups', g => ({ ...g, users: (g.users || []).map(x => ({ ...x, user: clone(db.users.find(u => u.id === x.user_id) || null) })) })) ||
    simpleCrud('/document-types', 'documentTypes') ||
    simpleCrud('/templates', 'templates') ||
    simpleCrud('/numbering', 'numberingPatterns') ||
    simpleCrud('/regulation', 'regulations')
  if (crudHandled) return crudHandled

  if (method === 'POST' && (path === '/unit/generate' || path === '/user/generate' || path === '/regulation/bulk')) {
    return resOk(config, null, { message: 'Sinkronisasi demo selesai.' })
  }

  return resErr(config, 404, `Endpoint demo belum tersedia: ${method} ${path}`)
}
