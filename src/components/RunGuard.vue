<script setup lang="ts">
import { computed } from 'vue'
import { checkRun } from '../domain/collation'
import { useWorkspace } from '../store'
import type { Snapshot } from '../core/types'

const props = defineProps<{ run: Snapshot; signed?: boolean }>()
const app = useWorkspace()
const check = computed(() => checkRun(app.state, props.run))

const stateKey = computed(() => {
  if (props.signed) return 'signed'
  if (check.value.ready) return 'ready'
  return 'blocked'
})
const title = computed(() => {
  if (props.signed) return '本试排已签发'
  if (check.value.pending.length) return '含待定字位行 · 暂缓签发'
  if (check.value.stale.length || check.value.missing.length) return '试排已过期 · 请重算'
  return '逐字位读数一致 · 可以签发'
})
const tone = computed<'good' | 'warn' | 'neutral'>(() => (props.signed || check.value.ready) ? 'good' : 'warn')
</script>

<template>
  <section class="run-guard" :data-state="stateKey" data-testid="run-guard" aria-live="polite">
    <div class="run-guard-head">
      <StatusPill :tone="tone" :data-testid="'run-guard-pill'">{{ title }}</StatusPill>
      <small>按试排保存的逐字位字宽与共享存储中的最新读数核对（含另一页刚保存的读数）</small>
    </div>
    <ul v-if="!signed && !check.ready" class="guard-lines">
      <li v-for="message in check.messages" :key="message">{{ message }}</li>
    </ul>
    <ul v-else-if="!signed && check.pending.length === 0 && check.stale.length === 0" class="guard-ok">
      <li>只改备注或调整未入选的行不会使本试排失效；如另一页又提交新读数，这里会即时更新。</li>
    </ul>
  </section>
</template>
