import type { ReadingConflict, Snapshot, State } from '../core/types'

/** 解析「字粒宽度」逗号串为逐字位宽度数组；非法时返回 null。 */
export function parseWidthVector(value: unknown): number[] | null {
  const sizes = String(value ?? '').trim().split(/[,，\s]+/).map(Number)
  if (!sizes.length || sizes.some(size => !Number.isSafeInteger(size) || size <= 0 || size > 600)) return null
  return sizes
}

/** 取一次试排实际入选的行 id（兼容旧快照从 inputs 反解）。 */
export function runItemIds(run: Snapshot): string[] {
  if (Array.isArray(run.itemIds) && run.itemIds.length) return [...run.itemIds]
  return run.inputs.map(input => input.split(' · ').pop() ?? input)
}

export type StalePosition = {
  itemId: string
  itemName: string
  position: number
  /** 试排当时该字位使用的字宽。 */
  used: number
  /** 定值后当前生效的字宽。 */
  current: number
}

export type RunCheck = {
  /** 没有待定分歧、没有字宽漂移、引用行都在，才允许签发。 */
  ready: boolean
  pending: ReadingConflict[]
  stale: StalePosition[]
  missing: string[]
  /** 可直接展示或作为签发报错的中文说明。 */
  messages: string[]
}

function itemName(state: State, itemId: string): string {
  return state.items.find(item => item.id === itemId)?.name ?? itemId
}

/**
 * 以「逐字位字宽签名」核对一份试排：
 * - 用到仍有并排分歧的行 → 待定，暂缓签发；
 * - 任一入选字位的当前读数与试排不同 → 过期，须重算（哪怕整行总宽没变）；
 * - 只改备注、或改动未入选的行，不会出现在比对里，试排照常可用。
 * 调用方应传入刚从浏览器存储重读的 state，以核对另一页刚存下的读数。
 */
export function checkRun(state: State, run: Snapshot): RunCheck {
  const ids = runItemIds(run)
  const pending = state.conflicts.filter(conflict => conflict.status === 'pending' && ids.includes(conflict.itemId))
  const stale: StalePosition[] = []
  const missing: string[] = []

  for (const itemId of ids) {
    const item = state.items.find(candidate => candidate.id === itemId)
    if (!item) {
      missing.push(itemId)
      continue
    }
    const current = parseWidthVector(item.values.widths)
    const used = run.widthSignatures?.[itemId]
    if (!current || !used) continue
    const length = Math.max(used.length, current.length)
    for (let position = 0; position < length; position++) {
      const usedWidth = used[position]
      const currentWidth = current[position]
      if (usedWidth !== currentWidth) {
        stale.push({
          itemId,
          itemName: item.name,
          position,
          used: usedWidth ?? Number.NaN,
          current: currentWidth ?? Number.NaN,
        })
      }
    }
  }

  const messages: string[] = []
  if (pending.length) {
    const names = [...new Set(pending.map(conflict => itemName(state, conflict.itemId)))]
    messages.push(
      `试排用到的「${names.join('、')}」仍有 ${pending.length} 处同一字位的两个不同读数并排待选，` +
      '行处于待定状态，试排暂缓签发；请师傅在「字粒行清单」选定读数后重新演算。',
    )
  }
  if (stale.length) {
    const first = stale[0]
    messages.push(
      `本试排之后有 ${stale.length} 个字位的字宽与当前读数不一致（例如「${first.itemName}」第 ${first.position + 1} 字位：` +
      `试排用 ${Number.isNaN(first.used) ? '缺录' : first.used + ' 点'}，当前为 ${Number.isNaN(first.current) ? '缺录' : first.current + ' 点'}；` +
      '读数可能已由师傅定值，或由另一页刚保存）。这份试排已标为过期，必须重新计算才能签发；' +
      '即使整行总宽没有变化，也按逐字位比对判定。',
    )
  }
  if (missing.length) {
    messages.push(`试排引用的行 ${missing.join('、')} 已不存在（可能在另一页被删除），请重新演算后再签发。`)
  }

  return { ready: pending.length === 0 && stale.length === 0 && missing.length === 0, pending, stale, missing, messages }
}

export type RunStatusKey = 'signed' | 'pending' | 'stale' | 'missing' | 'ready'

export function runStatus(state: State, run: Snapshot, signed: boolean): { key: RunStatusKey; label: string; tone: 'good' | 'warn' | 'neutral' } {
  if (signed) return { key: 'signed', label: '已签发', tone: 'good' }
  const check = checkRun(state, run)
  if (check.pending.length) return { key: 'pending', label: '待定·暂缓签发', tone: 'warn' }
  if (check.stale.length) return { key: 'stale', label: '已过期·需重算', tone: 'warn' }
  if (check.missing.length) return { key: 'missing', label: '引用行缺失', tone: 'warn' }
  return { key: 'ready', label: '读数一致·可签发', tone: 'good' }
}

/** 某一行当前是否挂着未选定的分歧。 */
export function rowHasPendingConflict(state: State, itemId: string): boolean {
  return state.conflicts.some(conflict => conflict.status === 'pending' && conflict.itemId === itemId)
}
