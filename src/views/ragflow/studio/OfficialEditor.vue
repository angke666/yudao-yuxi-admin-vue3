<template>
  <el-dialog
    :model-value="true"
    title="RAGFlow 编排器"
    fullscreen
    destroy-on-close
    :before-close="close"
    :close-on-click-modal="false"
  >
    <section class="official-workspace">
      <header>
        <div
          ><strong>{{ document?.workflow.name || title }}</strong
          ><span v-if="document"
            >草稿 v{{ document.workflow.revision }} · 已发布 v{{
              document.workflow.publishedRevision
            }}</span
          ></div
        >
        <div>
          <el-button v-if="mayEdit" :disabled="!instance || busy" @click="save">保存草稿</el-button>
          <el-button v-if="mayEdit" :disabled="!instance || busy" @click="testOpen = true"
            >试运行</el-button
          >
          <el-button v-if="mayPublish" type="primary" :disabled="!instance || busy" @click="publish"
            >发布</el-button
          >
        </div>
      </header>
      <el-alert v-if="error" type="error" :title="error" :closable="false" />
      <div ref="surface" class="official-surface" v-loading="loading"></div>
    </section>
    <el-dialog v-model="testOpen" title="工作流试运行" width="560" append-to-body>
      <el-input
        v-model="question"
        type="textarea"
        :rows="3"
        aria-label="测试问题"
        placeholder="输入测试问题"
      />
      <el-button
        class="execute"
        type="primary"
        :loading="busy"
        :disabled="!question.trim()"
        @click="run"
        >执行草稿</el-button
      >
      <div v-if="trial" class="result"
        ><p>{{ trial.answer }}</p
        ><div v-for="(step, index) in trial.steps" :key="index"
          >{{ step.kind }} · {{ step.node }}</div
        ></div
      >
    </el-dialog>
  </el-dialog>
</template>
<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { onBeforeRouteLeave } from 'vue-router'
import { hasPermission } from '@/directives/permission/hasPermi'
import * as studio from '@/api/ragflow/studio'

const props = defineProps<{ code: string; title: string }>()
const emit = defineEmits<{ close: []; changed: [] }>()
const mayEdit = computed(() => hasPermission(['ragflow:studio:edit']))
const mayPublish = computed(() => hasPermission(['ragflow:studio:publish']))
const surface = ref<HTMLElement>()
const document = shallowRef<studio.OfficialCanvasDocument>()
type Instance = { getDraft: () => Record<string, unknown>; destroy: () => void }
const instance = shallowRef<Instance>()
const busy = ref(false),
  loading = ref(true),
  error = ref(''),
  testOpen = ref(false),
  question = ref('')
const trial = ref<studio.Trial>()
const lifetime = new AbortController()
let disposed = false
let lastGraph = ''
let opening = false
function stableGraph() {
  return instance.value ? JSON.stringify(instance.value.getDraft()) : ''
}
async function open(el: HTMLElement) {
  if (opening) return
  opening = true
  let mounted: Instance | undefined
  try {
    const asset = new URL(
      import.meta.env.BASE_URL + 'ragflow-editor/editor.js',
      window.location.origin
    )
    const [mod, data] = await Promise.all([
      import(/* @vite-ignore */ asset.href),
      studio.getOfficialCanvas(props.code)
    ])
    if (disposed) return
    document.value = data
    mounted = await mod.mount(el, {
      code: props.code,
      title: data.workflow.name,
      dsl: data.dsl,
      resources: data.resources,
      preview: (node: string, formOnly: boolean, args: Record<string, unknown>) => {
        if (!document.value) throw new Error('草稿已关闭')
        return studio.previewOfficialNode(
          props.code,
          document.value.workflow.revision,
          instance.value?.getDraft() || data.dsl,
          node,
          formOnly,
          args
        )
      },
      signal: lifetime.signal,
      styleUrl: new URL('style.css', asset.href).href,
      readOnly: !mayEdit.value
    })
    if (disposed) {
      mounted?.destroy()
      return
    }
    instance.value = mounted
    lastGraph = stableGraph()
  } catch (e) {
    if (!disposed) error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
}
watch(
  surface,
  (el) => {
    if (el) void open(el)
  },
  { flush: 'post' }
)
async function persist() {
  if (!instance.value || !document.value) throw new Error('画布尚未载入')
  const draft = instance.value.getDraft()
  const serialized = JSON.stringify(draft)
  if (serialized !== lastGraph) {
    document.value = await studio.saveOfficialCanvas(
      props.code,
      document.value.workflow.revision,
      draft
    )
    lastGraph = serialized
    emit('changed')
  }
  return document.value.workflow.revision
}
async function command(fn: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  try {
    await fn()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    busy.value = false
  }
}
const save = () =>
  command(async () => {
    await persist()
    ElMessage.success('草稿已保存')
  })
const run = () =>
  command(async () => {
    trial.value = undefined
    trial.value = await studio.testWorkflow(props.code, await persist(), question.value.trim())
  })
const publish = () =>
  command(async () => {
    const revision = await persist()
    const result = await studio.publishWorkflow(props.code, revision)
    if (document.value) document.value = { ...document.value, workflow: result.workflow }
    emit('changed')
    ElMessage.success('工作流已发布')
  })
async function confirmLeave() {
  if (busy.value) return false
  if (instance.value && stableGraph() !== lastGraph) {
    try {
      await ElMessageBox.confirm('当前草稿有未保存的修改，确认离开？', '离开画布', {
        type: 'warning'
      })
    } catch {
      return false
    }
  }
  return true
}
onBeforeRouteLeave(confirmLeave)
async function close() {
  if (await confirmLeave()) emit('close')
}
onBeforeUnmount(() => {
  disposed = true
  lifetime.abort()
  instance.value?.destroy()
})
</script>
<style scoped>
.official-workspace {
  display: flex;
  flex-direction: column;
  height: calc(100dvh - 100px);
  min-height: 360px;
}

.official-workspace header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 4px 4px 12px;
}

.official-workspace header span {
  margin-left: 12px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.official-surface {
  min-height: 300px;
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  flex: 1;
}

.execute {
  margin: 12px 0;
}

.result {
  max-height: 50vh;
  overflow: auto;
  white-space: pre-wrap;
}
</style>
