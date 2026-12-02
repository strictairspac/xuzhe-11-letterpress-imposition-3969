<script setup lang="ts">
import { computed, ref } from 'vue'
import { parseWidthVector } from '../domain/collation'
import { pageId, pageLabel } from '../core/page'
import { rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import type { Item } from '../core/types'

const props = defineProps<{ source: Item }>()
const emit = defineEmits<{ close: [] }>()

const app = useWorkspace()
// 始终取存储同步后的最新行：另一页刚提交的读数与分歧会立刻反映进来。
const item = computed<Item>(() => app.state.items.find(candidate => candidate.id === props.source.id) ?? props.source)
// 校字提交对录入员与复核员开放；访客只读。角色在同一站点的页面间共享。
const canCollate = computed(() => app.state.role !== 'reader')

const vector = computed(() => parseWidthVector(item.value.values.widths) ?? [])
const drafts = ref<string[]>(vector.value.map(width => String(width)))
const error = ref('')
const notice = ref('')
const dialog = ref<HTMLElement>()

function submissions(position: number) {
  return item.value.readings?.[String(position)]?.submissions ?? []
}
function pendingConflict(position: number) {
  return app.state.conflicts.find(conflict =>
    conflict.status === 'pending' && conflict.itemId === item.value.id && conflict.position === position)
}
function submit(position: number) {
  error.value = ''
  notice.value = ''
  const raw = Number(drafts.value[position])
  const message = workspace.submitReading({ itemId: item.value.id, position, value: raw })
  if (message) {
    error.value = message
    return
  }
  const latest = parseWidthVector(item.value.values.widths)
  if (latest) drafts.value = latest.map(width => String(width))
  const conflict = pendingConflict(position)
  notice.value = conflict
    ? `本页读数已保存。同一字位存在两个不同读数，已并排送到「校字分歧」，请师傅选定。`
    : `字位 ${position + 1} 的读数 ${raw} 点已由本页（${pageLabel}）保存；其他字位不受影响。`
}
</script>

<template>
  <div class="edit-layer collation-layer" @keydown.esc="emit('close')">
    <section ref="dialog" class="edit-sheet collation-sheet" role="dialog" aria-modal="true" aria-labelledby="collation-heading"
      data-testid="collation-sheet">
      <div class="editor-title">
        <div>
          <h2 id="collation-heading">校字 · {{ item.name }}</h2>
          <p class="sheet-sub">按字位录入实测字粒宽度（点）。两个校字页可同时提交：不同字位都保留，同一字位的不同读数并排待师傅选。本页身份：<code>{{ pageLabel }}</code></p>
        </div>
        <AppButton @click="emit('close')">关闭</AppButton>
      </div>

      <p v-if="error" class="feedback" role="alert">{{ error }}</p>
      <p v-if="notice" class="collation-notice" role="status">{{ notice }}</p>
      <p v-if="!canCollate" class="role-hint">当前身份为访客，只能查看读数；请在右上角切换到「录入员」或「复核员」提交校字。</p>

      <div class="position-list">
        <div v-for="(width, position) in vector" :key="position" class="position-row" :data-position="position">
          <label class="position-field" :for="'reading-input-' + item.id + '-' + position">
            <span class="position-label">字位 {{ position + 1 }}<small>现用 {{ width }} 点</small></span>
            <input :id="'reading-input-' + item.id + '-' + position" type="number" min="1" max="600" step="1"
              :value="drafts[position]" :disabled="!canCollate" data-testid="reading-input" :data-position="position"
              @input="drafts[position] = ($event.target as HTMLInputElement).value" />
          </label>
          <button type="button" class="app-button primary position-submit" :disabled="!canCollate"
            data-testid="submit-reading" :data-position="position" @click="submit(position)">提交读数</button>
          <div class="position-meta">
            <span v-if="pendingConflict(position)" class="position-conflict" data-testid="position-conflict">
              ⚠ 与另一页读数 {{ pendingConflict(position)!.candidates.find(candidate => candidate.pageId !== pageId)?.value ?? '?' }} 点分歧，待师傅选定
            </span>
            <ul v-if="submissions(position).length" class="submission-log">
              <li v-for="entry in submissions(position)" :key="entry.at + entry.pageId">
                <code>{{ entry.value }}</code> 点 · {{ entry.pageLabel }} · {{ rowTime(entry.at) }}
              </li>
            </ul>
          </div>
        </div>
        <p v-if="!vector.length" class="empty">该行宽度串无法解析为字位，请先在「编辑记录」中填写逗号分隔的正整数宽度。</p>
      </div>

      <div class="actions action-row">
        <AppButton @click="emit('close')">完成校字</AppButton>
        <RouterLink class="app-link" to="/records#conflict-board" @click="emit('close')">查看并排分歧 →</RouterLink>
      </div>
      <p class="sheet-foot">备注与「必须留白处数」等字段仍在记录编辑中修改；只改备注不会使已有试排过期。</p>
    </section>
  </div>
</template>
