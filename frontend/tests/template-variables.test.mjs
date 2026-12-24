import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  applyTemplateValuesToHtml,
  initTemplateValues,
  normalizeSchemaFields,
} from '../src/utils/templateVariables.js'

describe('Template dynamic schema_fields helper', () => {
  it('initializes text, textarea, and table_list values while preserving existing data', () => {
    const schema = [
      { key: 'nama_kegiatan', label: 'Nama Kegiatan', type: 'text' },
      { key: 'dasar_tambahan', label: 'Dasar Tambahan', type: 'textarea' },
      { key: 'daftar_peserta', label: 'Daftar Peserta', type: 'table_list' },
    ]
    const initialized = initTemplateValues(schema, {
      nama_kegiatan: 'Seminar Nasional',
    })
    assert.equal(initialized.nama_kegiatan, 'Seminar Nasional')
    assert.equal(initialized.dasar_tambahan, '')
    assert.deepEqual(initialized.daftar_peserta, [''])
  })

  it('replaces {key}, {{key}}, and <<key>> placeholders with escaped values and formats table_list', () => {
    const schema = normalizeSchemaFields(
      JSON.stringify([
        { key: 'nama_kegiatan', type: 'text' },
        { key: 'lokasi', type: 'text' },
        { key: 'anggota', type: 'table_list' },
      ]),
    )
    const base =
      '<p>Kegiatan: {{nama_kegiatan}} di {lokasi} (&lt;&lt;lokasi&gt;&gt;)</p><p>{{anggota}}</p>'
    const rendered = applyTemplateValuesToHtml(base, schema, {
      nama_kegiatan: 'Workshop <AI>',
      lokasi: 'Gedung Utama',
      anggota: ['Andi', 'Budi'],
    })

    assert.ok(rendered.includes('Workshop &lt;AI&gt;'))
    assert.ok(rendered.includes('di Gedung Utama (Gedung Utama)'))
    assert.ok(rendered.includes('<ol><li>Andi</li><li>Budi</li></ol>'))
  })
})
