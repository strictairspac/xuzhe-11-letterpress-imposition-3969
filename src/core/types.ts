export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = {
  id: string; name: string; group: string
  values: Record<string, InputValue>; note: string
  /** 按字位下标（字符串键）记录的校字读数过程。 */
  readings?: Record<string, PositionReadings>
}

/** 某个字位上的一次读数提交，pageId 区分同一台电脑上的两个校字页。 */
export type ReadingEntry = {
  value: number
  pageId: string
  pageLabel: string
  at: string
}

/** 单个字位的校字过程：当前生效字宽 + 各页提交过的读数。 */
export type PositionReadings = {
  position: number
  value: number
  submissions: ReadingEntry[]
}

/** 同一字位出现两个不同读数时，并排留给师傅（复核员）选定的分歧单。 */
export type ReadingConflict = {
  id: string
  itemId: string
  position: number
  candidates: ReadingEntry[]
  status: 'pending' | 'resolved'
  createdAt: string
  updatedAt: string
  resolution?: { value: number; pageId: string; at: string }
}

export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = {
  id: string
  at: string
  scenario: string
  parameters: Parameters
  inputs: string[]
  result: Result
  /** 本次试排入选的行 id（按登版演算顺序无关，仅用于核对）。 */
  itemIds?: string[]
  /** 每行试排时实际使用的逐字位字宽签名；过期判定按字位比对，不看整行总宽。 */
  widthSignatures?: Record<string, number[]>
  /** 演算时校字读数修订号。 */
  readingRev?: number
}
export type Handoff = { runId: string; at: string; note: string }
export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  role: Role
  /** 字位读数分歧单（待选在前）。 */
  conflicts: ReadingConflict[]
  /** 校字读数每次提交/定值递增，供跨页核对。 */
  readingRev: number
  /** 整份工作区状态的提交版本，用于两个页面并发写时的重放合并。 */
  revision: number
}
