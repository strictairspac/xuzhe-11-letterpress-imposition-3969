import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { checkRun, parseWidthVector } from '../domain/collation'
import { readState, writeState, STORAGE_KEY } from './storage'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import { pageId, pageLabel } from './page'
import type { Item, Parameters, Role, State, ReadingConflict, ReadingEntry } from './types'

function initialState(): State {
  return { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', conflicts: [], readingRev: 0, revision: 0 }
}

export function createWorkspace() {
  let current: State = readState() ?? initialState()
  const observers = new Set<() => void>()

  function notify() {
    for (const refresh of observers) refresh()
  }

  // 同一台电脑的另一个校字页写入共享存储后，本页立即跟进，保证两边状态一致。
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key !== STORAGE_KEY) return
      const fresh = readState()
      if (fresh) {
        current = fresh
        notify()
      }
    })
  }

  /** 关键动作（如锁版签发）前从存储重读，核对另一页刚存下的读数。 */
  function syncFromStorage(): State {
    const fresh = readState()
    if (fresh) {
      current = fresh
      notify()
    }
    return current
  }

  /**
   * 以存储中的最新状态为底稿做同步修改再整体写回。
   * 两个页面各自的提交都基于对方刚保存的状态，因此改不同字位会叠加保留，
   * 不会用本页的旧快照覆盖另一页的读数。若写回前发现另一页刚提交过
   * （revision 已变），就在最新底稿上重放本次修改，消解同时提交的竞态。
   */
  function mutate(action: (draft: State) => string | void): string {
    for (let attempt = 0; attempt < 5; attempt++) {
      const base = readState() ?? current
      const draft: State = structuredClone(base)
      const error = action(draft)
      if (error) return error
      const probe = readState()
      if (probe && probe.revision !== base.revision) continue
      draft.revision = (base.revision ?? 0) + 1
      const writeError = writeState(draft)
      if (writeError) return writeError
      current = draft
      notify()
      return ''
    }
    return '另一页刚保存了新的校字读数，请再提交一次。'
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    sync: syncFromStorage,
    role(role: Role) {
      return mutate(draft => { draft.role = role })
    },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      return mutate(draft => {
        if (draft.role !== 'operator') return '当前身份仅可查看原始记录。'
        if (!item.id) {
          draft.items.push({ ...item, id: crypto.randomUUID(), readings: {} })
          return
        }
        const index = draft.items.findIndex(existing => existing.id === item.id)
        if (index < 0) {
          draft.items.push({ ...item, readings: {} })
          return
        }
        // 普通编辑（含只改备注）保留校字累积的字位读数与分歧痕迹。
        const previous = draft.items[index]
        draft.items[index] = { ...item, id: previous.id, readings: previous.readings ?? {} }
      })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return mutate(draft => {
        if (draft.role !== 'operator') return '当前身份仅可查看原始记录。'
        draft.items = draft.items.filter(item => item.id !== id)
        draft.conflicts = draft.conflicts.filter(conflict => conflict.itemId !== id)
      })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const error = validateFields(controls, parameters)
      if (error) return error
      return mutate(draft => {
        if (draft.role === 'reader') return '访客仅可查看已有结论。'
        const items = draft.items.filter(item => selected.includes(item.id))
        if (!items.length) return '请至少选择一条记录。'
        try {
          const widthSignatures: Record<string, number[]> = {}
          for (const item of items) {
            const signature = parseWidthVector(item.values.widths)
            if (signature) widthSignatures[item.id] = signature
          }
          // 含待定行也允许试排；是否能签发由 checkRun 在签发时拦截。
          const run = createSnapshot(items, parameters, scenario, {
            itemIds: items.map(item => item.id),
            widthSignatures,
            readingRev: draft.readingRev ?? 0,
          })
          draft.runs = [run, ...draft.runs]
        } catch {
          return '演算未完成，请检查当前输入和参数。'
        }
      })
    },
    sign(runId: string, note: string) {
      return mutate(draft => {
        if (draft.role !== 'reviewer') return '请切换到复核员后签发。'
        if (!note.trim()) return '请填写交接说明。'
        const run = draft.runs.find(row => row.id === runId)
        if (!run) return '这份演算记录已经不存在。'
        if (draft.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
        // 锁版签发前核对共享存储里另一页刚存下的读数：
        // 待定分歧未选定、或试排后字宽被定值/跨页改动，一律暂缓签发。
        const check = checkRun(draft, run)
        if (!check.ready) return check.messages.join(' ')
        draft.handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...draft.handoffs]
      })
    },
    /** 学徒在某一页提交一个字位的实测读数。 */
    submitReading(input: { itemId: string; position: number; value: number }) {
      if (current.role === 'reader') return '访客仅可查看校字读数。'
      return mutate(draft => {
        if (draft.role === 'reader') return '访客仅可查看校字读数。'
        const item = draft.items.find(candidate => candidate.id === input.itemId)
        if (!item) return '记录不存在，可能已在另一页被删除。'
        const vector = parseWidthVector(item.values.widths)
        if (!vector) return '该行字粒宽度不是有效正整数序列，请先用记录编辑修正宽度。'
        const position = input.position
        if (!Number.isInteger(position) || position < 0 || position >= vector.length) return '字位不在该行字粒数量范围内。'
        const value = Number(input.value)
        if (!Number.isInteger(value) || value <= 0 || value > 600) return '读数须为 1 至 600 点之间的正整数。'

        item.readings ??= {}
        const key = String(position)
        const positionState = item.readings[key] ?? { position, value: vector[position], submissions: [] }
        const entry: ReadingEntry = { value, pageId: pageId, pageLabel: pageLabel, at: new Date().toISOString() }
        positionState.submissions.push(entry)
        positionState.value = value
        item.readings[key] = positionState

        // 只改写本字位；向量来自存储最新底稿，另一页在其他字位的改动原样保留。
        vector[position] = value
        item.values.widths = vector.join(',')
        draft.readingRev = (draft.readingRev ?? 0) + 1

        // 同一字位存在另一页面的不同读数 → 建立/刷新并排分歧，留给师傅选。
        const other = [...positionState.submissions].reverse()
          .find(submission => submission.pageId !== pageId && submission.value !== value)
        let conflict = draft.conflicts.find(candidate =>
          candidate.itemId === item.id && candidate.position === position && candidate.status === 'pending')
        if (other) {
          const candidates: ReadingEntry[] = [other, entry]
          if (conflict) {
            conflict.candidates = candidates
            conflict.updatedAt = entry.at
          } else {
            const created: ReadingConflict = {
              id: crypto.randomUUID(),
              itemId: item.id,
              position,
              candidates,
              status: 'pending',
              createdAt: entry.at,
              updatedAt: entry.at,
            }
            draft.conflicts.unshift(created)
            conflict = created
          }
        }
        return ''
      })
    },
    /** 师傅（复核员）在并排读数中选定其一，行随之定值。 */
    resolveConflict(conflictId: string, candidateIndex: number) {
      if (current.role !== 'reviewer') return '请切换到复核员，由师傅并排选定读数。'
      return mutate(draft => {
        if (draft.role !== 'reviewer') return '请切换到复核员，由师傅并排选定读数。'
        const conflict = draft.conflicts.find(candidate => candidate.id === conflictId)
        if (!conflict) return '这条分歧已经不存在，可能已在另一页处理。'
        if (conflict.status !== 'pending') return '这条分歧已经选定。'
        const candidate = conflict.candidates[candidateIndex]
        if (!candidate) return '请选择一个并排读数。'
        const at = new Date().toISOString()
        conflict.status = 'resolved'
        conflict.resolution = { value: candidate.value, pageId: pageId, at }
        conflict.updatedAt = at

        const item = draft.items.find(candidateItem => candidateItem.id === conflict.itemId)
        if (item) {
          const vector = parseWidthVector(item.values.widths)
          if (vector && conflict.position < vector.length) {
            vector[conflict.position] = candidate.value
            item.values.widths = vector.join(',')
          }
          const positionState = item.readings?.[String(conflict.position)]
          if (positionState) positionState.value = candidate.value
        }
        draft.readingRev = (draft.readingRev ?? 0) + 1
        return ''
      })
    },
  }
}

export const workspace = createWorkspace()
