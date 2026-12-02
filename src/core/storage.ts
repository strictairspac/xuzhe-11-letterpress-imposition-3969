import { meta } from './workspace'
import type { Role, State } from './types'

export const STORAGE_KEY = meta.slug + ':workspace:v1'

const ROLES: Role[] = ['operator', 'reviewer', 'reader']

/** 兼容旧快照：补齐校字分歧与修订号，并保证每条记录都有 readings 容器。 */
export function normalizeState(data: Record<string, unknown>): State {
  const items = Array.isArray(data.items) ? (data.items as State['items']) : []
  for (const item of items) {
    if (!item.readings || typeof item.readings !== 'object') item.readings = {}
  }
  return {
    items,
    runs: Array.isArray(data.runs) ? (data.runs as State['runs']) : [],
    handoffs: Array.isArray(data.handoffs) ? (data.handoffs as State['handoffs']) : [],
    role: ROLES.includes(data.role as Role) ? (data.role as Role) : 'operator',
    conflicts: Array.isArray(data.conflicts) ? (data.conflicts as State['conflicts']) : [],
    readingRev: typeof data.readingRev === 'number' && Number.isFinite(data.readingRev) ? data.readingRev : 0,
    revision: typeof data.revision === 'number' && Number.isFinite(data.revision) ? data.revision : 0,
  }
}

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Record<string, unknown> | null
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    if (!ROLES.includes(data.role as Role)) return
    return normalizeState(data)
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
