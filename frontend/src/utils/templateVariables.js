const escapeHtml = value => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

const escapeRegExp = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const normalizeSchemaFields = rawFields => {
  if (Array.isArray(rawFields)) return rawFields
  if (typeof rawFields === 'string') {
    try {
      const parsed = JSON.parse(rawFields)
      
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  
  return []
}

export const initTemplateValues = (schemaFields, currentValues = {}) => {
  const fields = normalizeSchemaFields(schemaFields)

  const source = currentValues && typeof currentValues === 'object' && !Array.isArray(currentValues)
    ? currentValues
    : {}

  const next = { ...source }

  for (const field of fields) {
    if (!field?.key) continue
    if (field.type === 'table_list') {
      if (!Array.isArray(next[field.key]) || next[field.key].length === 0) {
        next[field.key] = ['']
      }
    } else if (next[field.key] === undefined || next[field.key] === null) {
      next[field.key] = ''
    }
  }

  return next
}

const formatFieldReplacementHtml = (field, rawValue) => {
  if (field?.type === 'table_list') {
    const rows = Array.isArray(rawValue)
      ? rawValue.map(v => String(v || '').trim()).filter(Boolean)
      : []

    if (rows.length === 0) return ''
    
    return `<ol>${rows.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ol>`
  }

  const text = String(rawValue ?? '').trim()
  if (!text) return ''
  
  return escapeHtml(text).replace(/\r?\n/g, '<br>')
}

export const applyTemplateValuesToHtml = (baseHtml, schemaFields, values = {}) => {
  if (!baseHtml) return ''
  const fields = normalizeSchemaFields(schemaFields)
  const valMap = values && typeof values === 'object' ? values : {}
  let result = String(baseHtml)

  for (const field of fields) {
    if (!field?.key) continue
    const replacement = formatFieldReplacementHtml(field, valMap[field.key])
    if (!replacement) continue

    const k = escapeRegExp(field.key)

    const pattern = new RegExp(
      `(\\{\\{\\s*${k}\\s*\\}\\}|\\{\\s*${k}\\s*\\}|<<\\s*${k}\\s*>>|&lt;&lt;\\s*${k}\\s*&gt;&gt;)`,
      'g',
    )

    result = result.replace(pattern, replacement)
  }

  return result
}
