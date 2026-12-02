import { evaluate } from '../domain/analysis'
import { parseWidthVector } from '../domain/collation'
import type { Item, Parameters, Snapshot } from './types'

export type SnapshotMeta = {
  itemIds?: string[]
  widthSignatures?: Record<string, number[]>
  readingRev?: number
}

export function createSnapshot(items: Item[], values: Parameters, scenario: string, meta?: SnapshotMeta): Snapshot {
  const inputs = items.map(item => item.name + ' · ' + item.id)
  const parameters = { ...values }
  const widthSignatures: Record<string, number[]> = { ...(meta?.widthSignatures ?? {}) }
  if (!meta?.widthSignatures) {
    for (const item of items) {
      const signature = parseWidthVector(item.values.widths)
      if (signature) widthSignatures[item.id] = signature
    }
  }
  return {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    scenario, parameters, inputs,
    itemIds: meta?.itemIds ?? items.map(item => item.id),
    widthSignatures,
    readingRev: meta?.readingRev,
    result: evaluate(items, parameters),
  }
}
