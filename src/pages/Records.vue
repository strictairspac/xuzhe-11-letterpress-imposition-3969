<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta } from '../core/workspace'
import { groupNames, matchingRecords } from '../core/records'
import { emptyRecord } from '../core/validation'
import type { Item } from '../core/types'
import { fields } from '../domain/records'
import { useWorkspace, workspace } from '../store'
import SectionHead from '../components/SectionHead.vue'
import RecordTable from '../components/RecordTable.vue'
import RecordEditor from '../components/RecordEditor.vue'
import ConflictBoard from '../components/ConflictBoard.vue'
import CollationSheet from '../components/CollationSheet.vue'

const app = useWorkspace()
const query = ref('')
const group = ref('')
const edited = ref<Item>()
const collating = ref<Item>()
const editable = computed(() => app.state.role === 'operator')
const visible = computed(() => matchingRecords(app.state.items, query.value, group.value))
const pendingIds = computed(() => [...new Set(
  app.state.conflicts.filter(conflict => conflict.status === 'pending').map(conflict => conflict.itemId),
)])
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[1]" hint="筛选本批资料；在「校字」里按字位提交读数，两个校字页的分歧会并排留给师傅选定。">
      <AppButton v-if="editable" primary @click="edited = emptyRecord(fields)">新增记录</AppButton>
    </SectionHead>
    <ConflictBoard id="conflict-board" />
    <section class="panel">
      <div class="filters">
        <label class="field"><span>搜索记录</span><input v-model="query" type="search" placeholder="名称、分组、备注或字段值" /></label>
        <label class="field"><span>分组</span><select v-model="group"><option value="">全部分组</option>
          <option v-for="name in groupNames(app.state.items)" :key="name">{{ name }}</option></select>
        </label>
        <small>{{ visible.length }} / {{ app.state.items.length }} 条</small>
      </div>
      <RecordTable :items="visible" :fields="fields" :editable="editable" :pending-ids="pendingIds"
        @edit="edited = $event" @collate="collating = $event" />
    </section>
    <RecordEditor v-if="edited && editable" :source="edited" :on-save="workspace.save" :on-remove="workspace.remove" @close="edited = undefined" />
    <CollationSheet v-if="collating" :source="collating" @close="collating = undefined" />
  </main>
</template>
