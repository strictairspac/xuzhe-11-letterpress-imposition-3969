<script setup lang="ts">
import { computed, ref } from 'vue'
import { rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import type { ReadingConflict } from '../core/types'

const app = useWorkspace()
const error = ref('')
const pending = computed(() => app.state.conflicts.filter(conflict => conflict.status === 'pending'))
const resolved = computed(() => app.state.conflicts.filter(conflict => conflict.status === 'resolved').slice(0, 6))
const reviewer = computed(() => app.state.role === 'reviewer')

function itemName(itemId: string) {
  return app.state.items.find(item => item.id === itemId)?.name ?? itemId
}
function choose(conflict: ReadingConflict, index: number) {
  error.value = workspace.resolveConflict(conflict.id, index)
}
</script>

<template>
  <section class="panel conflict-board" data-testid="conflict-board" aria-labelledby="conflict-board-title">
    <div class="conflict-head">
      <div>
        <h2 id="conflict-board-title">校字分歧 · 并排待选</h2>
        <p>两个校字页同时提交：不同字位的改动会叠加保留；同一字位出现两个不同读数时，两张读数并排留在这里，由师傅（复核员）选定一个定值。</p>
      </div>
      <StatusPill :tone="pending.length ? 'warn' : 'neutral'" data-testid="conflict-pending-count">{{ pending.length }} 处待定</StatusPill>
    </div>
    <p v-if="error" class="feedback" role="alert">{{ error }}</p>

    <div v-if="!pending.length && !resolved.length" class="empty">暂无同一字位的分歧读数。在下方行清单点「校字」，按字位提交实测宽度即可。</div>

    <article v-for="conflict in pending" :key="conflict.id" class="conflict-card" data-testid="conflict-card"
      :data-conflict-id="conflict.id" :data-item-id="conflict.itemId" :data-position="conflict.position">
      <header class="conflict-card-head">
        <h3>{{ itemName(conflict.itemId) }}<span class="position-tag">字位 {{ conflict.position + 1 }}</span></h3>
        <StatusPill tone="warn">待定 · 行仍可试排</StatusPill>
      </header>
      <div class="candidate-row">
        <div v-for="(candidate, index) in conflict.candidates" :key="candidate.pageId + candidate.at"
          class="candidate" :data-testid="'conflict-candidate'" :data-index="index" :data-value="candidate.value">
          <div class="candidate-reading"><strong>{{ candidate.value }}</strong><span>点</span></div>
          <p class="candidate-meta">{{ candidate.pageLabel }} 提交<br /><small>{{ rowTime(candidate.at) }}</small></p>
          <button type="button" class="app-button primary candidate-choose" :disabled="!reviewer"
            :data-testid="'choose-reading'" :data-index="index" :data-value="candidate.value"
            @click="choose(conflict, index)">采用 {{ candidate.value }} 点读数</button>
        </div>
      </div>
      <p v-if="!reviewer" class="role-hint">请在右上角切换到「复核员」身份，由师傅并排选定读数。</p>
    </article>

    <details v-if="resolved.length" class="resolved-list">
      <summary>已选定的读数（{{ resolved.length }}）</summary>
      <ul>
        <li v-for="conflict in resolved" :key="conflict.id" data-testid="resolved-conflict">
          「{{ itemName(conflict.itemId) }}」字位 {{ conflict.position + 1 }} 定值为
          <strong>{{ conflict.resolution?.value }}</strong> 点
          <small v-if="conflict.resolution">· {{ rowTime(conflict.resolution.at) }}</small>
        </li>
      </ul>
    </details>
  </section>
</template>
