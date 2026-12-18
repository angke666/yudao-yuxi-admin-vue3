<template>
  <ContentWrap>
    <div class="workspace" v-loading="initial">
      <aside class="library">
        <div class="shelf-head"
          ><h2>工作流管理</h2
          ><el-button v-if="mayEdit" type="primary" size="small" @click="openCreate"
            >新建</el-button
          ></div
        >
        <el-input v-model="filter" clearable placeholder="查找工作流" aria-label="查找工作流" />
        <div class="shelf-list">
          <button
            v-for="w in filtered"
            :key="w.code"
            type="button"
            :aria-current="w.code === detail?.workflow.code ? 'true' : undefined"
            :disabled="busy"
            :class="{ active: w.code === detail?.workflow.code }"
            @click="choose(w.code)"
          >
            <strong>{{ w.name }}</strong
            ><small>{{ w.code }}</small>
          </button>
          <el-empty v-if="!filtered.length" :image-size="48" description="暂无匹配的工作流" />
        </div>
      </aside>
      <main class="editor" v-if="detail">
        <header class="bar">
          <div class="heading"
            ><h2>{{ detail.workflow.name }}</h2
            ><span>{{ status }}</span></div
          >
          <div class="buttons">
            <el-button size="small" :disabled="busy || dirty" @click="officialOpen = true"
              >官方编排器</el-button
            >
            <el-button
              v-if="mayEdit && !locked"
              size="small"
              :disabled="busy"
              @click="settings = true"
              >流程信息</el-button
            >
            <el-button
              v-if="mayEdit && !locked"
              size="small"
              :disabled="busy || !dirty"
              @click="save"
              >保存草稿</el-button
            >
            <el-button v-if="mayEdit && !locked" size="small" :disabled="busy" @click="openTest"
              >试运行</el-button
            >
            <el-button
              v-if="mayPublish && !locked"
              size="small"
              type="primary"
              :disabled="
                busy || (!dirty && detail.workflow.revision === detail.workflow.publishedRevision)
              "
              @click="publish"
              >发布</el-button
            >
          </div>
        </header>
        <el-alert
          v-if="locked"
          :title="'简版画布 · ' + detail.graph.readOnlyReason"
          :closable="false"
          type="warning"
        />
        <nav class="palette" v-if="mayEdit && !locked">
          <span>添加节点</span>
          <el-button
            v-for="kind in palette"
            :key="kind"
            size="small"
            :disabled="busy || (kind === 'Invoke' && !detail.tools.length)"
            @click="canvas?.add(kind)"
            ><Icon :icon="kindIcon[kind]" :size="15" /> {{ kindName[kind] }}</el-button
          >
        </nav>
        <div class="canvas-grid">
          <WorkflowCanvas
            :key="detail.workflow.code + '-' + generation"
            ref="canvas"
            :canvas-id="'ragflow-' + detail.workflow.code"
            :graph="detail.graph"
            :models="detail.models"
            :tools="detail.tools"
            :editable="mayEdit && !locked && !busy"
            @changed="dirty = true"
          />
        </div>
      </main>
      <el-empty v-else-if="!initial" description="选择或新建一个工作流" />
    </div>
  </ContentWrap>
  <el-dialog v-model="creating" title="新建工作流" width="min(480px, 92vw)">
    <el-form label-position="top" @submit.prevent>
      <el-form-item label="流程名称" required
        ><el-input v-model="form.name" aria-label="新流程名称" maxlength="100"
      /></el-form-item>
      <el-form-item label="流程标识" required
        ><el-input
          v-model="form.code"
          aria-label="新流程标识"
          maxlength="64"
          placeholder="例如 support-guide"
      /></el-form-item>
      <el-form-item label="起始模板"
        ><el-radio-group v-model="form.template"
          ><el-radio-button value="knowledge">知识问答</el-radio-button
          ><el-radio-button value="reply">基础回复</el-radio-button></el-radio-group
        ></el-form-item
      >
      <el-form-item label="说明"
        ><el-input v-model="form.description" maxlength="500" type="textarea"
      /></el-form-item>
    </el-form>
    <template #footer
      ><el-button @click="creating = false">取消</el-button
      ><el-button type="primary" :loading="busy" @click="create">创建草稿</el-button></template
    >
  </el-dialog>
  <el-dialog v-model="settings" title="流程信息" width="min(470px, 92vw)">
    <el-form v-if="detail" label-position="top">
      <el-form-item label="名称"
        ><el-input v-model="detail.workflow.name" maxlength="100" @input="dirty = true"
      /></el-form-item>
      <el-form-item label="说明"
        ><el-input
          v-model="detail.workflow.description"
          type="textarea"
          maxlength="500"
          @input="dirty = true"
      /></el-form-item>
      <el-form-item label="流程标识">{{ detail.workflow.code }}</el-form-item> </el-form
    ><template #footer
      ><el-button
        v-if="mayPublish && detail?.workflow.publishedRevision"
        :disabled="busy"
        @click="fromEngine"
        >从引擎重新导入</el-button
      >
      <el-button type="primary" @click="settings = false">完成</el-button></template
    >
  </el-dialog>
  <el-drawer v-model="testing" title="工作流试运行" size="min(480px, 94vw)">
    <el-form label-position="top" @submit.prevent="runTest">
      <el-form-item label="测试输入"
        ><el-input
          v-model="testQuestion"
          type="textarea"
          :rows="3"
          maxlength="8000"
          aria-label="测试输入"
      /></el-form-item>
      <el-button
        type="primary"
        :loading="busy"
        :disabled="!testQuestion.trim()"
        native-type="submit"
        >执行草稿</el-button
      >
    </el-form>
    <div v-if="trial" class="trial">
      <h3>运行结果</h3><p class="trial-output">{{ trial.answer }}</p>
      <h3>执行节点</h3>
      <div v-for="(step, i) in trial.steps" :key="i" class="step"
        ><span>{{ labelFor(step.node) }}</span
        ><span
          >{{ step.success ? '完成' : '异常' }} · {{ Math.round(step.seconds * 1000) }} ms</span
        ></div
      >
      <template v-if="trial.sources.length"
        ><h3>知识来源</h3
        ><p v-for="(s, i) in trial.sources" :key="i"
          >{{ s.name }}{{ s.page ? ' · 第 ' + s.page + ' 页' : '' }}</p
        ></template
      >
    </div>
  </el-drawer>
  <OfficialEditor
    v-if="officialOpen && detail"
    :code="detail.workflow.code"
    :title="detail.workflow.name"
    @changed="officialChanged = true"
    @close="closeOfficial"
  />
</template>
<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { hasPermission } from '@/directives/permission/hasPermi'
import * as api from '@/api/ragflow/studio'
import { kindName, kindIcon } from '@/api/ragflow/studio'
import WorkflowCanvas from './WorkflowCanvas.vue'
import OfficialEditor from './OfficialEditor.vue'
defineOptions({ name: 'RagflowNativeWorkflowManager' })
const officialOpen = ref(false)
const officialChanged = ref(false)
async function closeOfficial() {
  officialOpen.value = false
  if (officialChanged.value && detail.value) {
    officialChanged.value = false
    adopt(await api.getWorkflow(detail.value.workflow.code), true)
  }
}
const route = useRoute()
const router = useRouter()
const mayEdit = computed(() => hasPermission(['ragflow:studio:edit']))
const mayPublish = computed(() => hasPermission(['ragflow:studio:publish']))
const initial = ref(true),
  busy = ref(false),
  dirty = ref(false),
  creating = ref(false),
  settings = ref(false),
  testing = ref(false)
const filter = ref(''),
  testQuestion = ref(''),
  generation = ref(0)
const cards = ref<api.Card[]>([]),
  detail = ref<api.Detail>(),
  trial = ref<api.Trial>()
const canvas = ref<InstanceType<typeof WorkflowCanvas>>()
const form = reactive({ code: '', name: '', description: '', template: 'knowledge' })
const palette: api.Kind[] = ['Agent', 'Retrieval', 'Switch', 'Invoke', 'Message']
const filtered = computed(() =>
  cards.value.filter((x) =>
    (x.name + ' ' + x.code).toLowerCase().includes(filter.value.toLowerCase())
  )
)
const locked = computed(() => !!detail.value?.graph.readOnlyReason)
let firstCanvas = true
watch(
  () => detail.value?.workflow.code,
  (code) => {
    if (!code || !firstCanvas) return
    firstCanvas = false
    if (route.query.editor === 'official') officialOpen.value = true
  },
  { flush: 'post' }
)
const status = computed(() => {
  const w = detail.value?.workflow
  if (!w) return ''
  if (dirty.value) return '有未保存的修改'
  if (!w.publishedRevision) return '草稿 v' + w.revision + ' · 未发布'
  return w.revision === w.publishedRevision
    ? '已发布 v' + w.revision
    : '草稿 v' + w.revision + ' · 线上 v' + w.publishedRevision
})
function labelFor(id: string) {
  return detail.value?.graph.nodes.find((n) => n.id === id)?.name || id
}
async function discard() {
  if (!dirty.value) return true
  try {
    await ElMessageBox.confirm('离开会放弃当前未保存的修改。', '离开工作流', {
      confirmButtonText: '放弃修改',
      cancelButtonText: '继续编辑',
      type: 'warning'
    })
    return true
  } catch {
    return false
  }
}
onBeforeRouteLeave(async () => !busy.value && (await discard()))
function adopt(d: api.Detail, reset = false) {
  detail.value = d
  dirty.value = false
  const ix = cards.value.findIndex((w) => w.code === d.workflow.code)
  if (ix < 0) cards.value.unshift(d.workflow)
  else cards.value[ix] = d.workflow
  if (reset) {
    generation.value++
    trial.value = undefined
    testQuestion.value = ''
  }
}
async function choose(code: string) {
  if (busy.value || code === detail.value?.workflow.code || !(await discard())) return
  busy.value = true
  try {
    adopt(await api.getWorkflow(code), true)
    if (route.query.workflow !== code)
      await router.replace({ query: { ...route.query, workflow: code } })
  } finally {
    busy.value = false
  }
}
function openCreate() {
  Object.assign(form, {
    code: 'flow-' + crypto.randomUUID().slice(0, 8),
    name: '',
    description: '',
    template: 'knowledge'
  })
  creating.value = true
}
async function create() {
  if (!form.name.trim() || !/^[a-z][a-z0-9_-]{1,63}$/.test(form.code)) {
    ElMessage.warning('请输入名称和有效标识，标识以小写字母开头')
    return
  }
  if (!(await discard())) return
  busy.value = true
  try {
    adopt(await api.createWorkflow({ ...form }), true)
    await router.replace({ query: { ...route.query, workflow: form.code } })
    creating.value = false
    filter.value = ''
    ElMessage.success('草稿已创建')
  } finally {
    busy.value = false
  }
}
async function persist() {
  const d = detail.value
  if (!d || !dirty.value) return
  if (!d.workflow.name.trim()) throw new Error('请输入流程名称')
  adopt(
    await api.saveWorkflow(d.workflow.code, {
      name: d.workflow.name,
      description: d.workflow.description,
      revision: d.workflow.revision,
      graph: d.graph
    })
  )
}
async function save() {
  busy.value = true
  try {
    await persist()
    ElMessage.success('草稿已保存')
  } finally {
    busy.value = false
  }
}
function openTest() {
  trial.value = undefined
  testing.value = true
}
async function fromEngine() {
  const d = detail.value
  if (!d || busy.value) return
  try {
    await ElMessageBox.confirm(
      '这会用引擎中的工作流替换本地草稿，草稿中的修改将丢失。',
      '重新导入工作流',
      { confirmButtonText: '替换草稿', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  busy.value = true
  try {
    adopt(await api.importEngineVersion(d.workflow.code, d.workflow.revision), true)
    settings.value = false
    ElMessage.success('已重新导入')
  } finally {
    busy.value = false
  }
}
async function runTest() {
  if (!detail.value || !testQuestion.value.trim() || busy.value) return
  busy.value = true
  trial.value = undefined
  try {
    await persist()
    trial.value = await api.testWorkflow(
      detail.value.workflow.code,
      detail.value.workflow.revision,
      testQuestion.value.trim()
    )
    detail.value.workflow.testedRevision = trial.value.revision
  } finally {
    busy.value = false
  }
}
async function publish() {
  if (!detail.value || busy.value) return
  try {
    await ElMessageBox.confirm('发布后，本租户员工将使用此版本。', '发布工作流', {
      confirmButtonText: '确认发布',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  busy.value = true
  try {
    await persist()
    adopt(await api.publishWorkflow(detail.value.workflow.code, detail.value.workflow.revision))
    ElMessage.success('已发布到员工工作流')
  } finally {
    busy.value = false
  }
}
onMounted(async () => {
  try {
    cards.value = await api.listWorkflows()
    const key =
      typeof route.query.workflow === 'string' ? route.query.workflow : cards.value[0]?.code
    if (key) adopt(await api.getWorkflow(key), true)
  } finally {
    initial.value = false
  }
})
</script>
<style scoped>
.workspace {
  display: grid;
  height: clamp(545px, 72vh, 840px);
  min-height: 545px;
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  grid-template-columns: 190px minmax(0, 1fr);
}

.library {
  padding: 14px 10px;
  overflow: auto;
  border-right: 1px solid var(--el-border-color);
}

h2,
h3,
p {
  margin: 0;
}

.shelf-head,
.bar,
.buttons,
.palette,
.step {
  display: flex;
  align-items: center;
}

.shelf-head,
.bar,
.step {
  justify-content: space-between;
}

.shelf-head {
  margin: 0 2px 14px;
}

.shelf-head h2,
.heading h2 {
  font-size: 16px;
  line-height: 1.4;
}

.shelf-list {
  display: grid;
  gap: 5px;
  margin-top: 12px;
}

.shelf-list button {
  padding: 10px;
  overflow: hidden;
  color: var(--el-text-color-primary);
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-radius: 6px;
}

.shelf-list button.active {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.shelf-list strong,
.shelf-list small {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shelf-list small,
.heading span {
  margin-top: 3px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.editor {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
}

.bar {
  padding: 12px 17px;
  gap: 10px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.buttons,
.palette {
  gap: 6px;
  flex-wrap: wrap;
}

.buttons .el-button,
.palette .el-button {
  margin: 0;
}

.palette {
  padding: 8px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.palette > span {
  margin-right: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.canvas-grid {
  display: grid;
  min-height: 0;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) 243px;
}

.trial {
  margin-top: 23px;
}

.trial h3 {
  margin: 18px 0 8px;
  font-size: 14px;
}

.trial-output {
  padding: 10px 12px;
  line-height: 1.7;
  white-space: pre-wrap;
  background: var(--el-fill-color-light);
  border-radius: 5px;
}

.step {
  padding: 8px 0;
  font-size: 13px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  gap: 10px;
}

@media (width <= 1100px) {
  .workspace {
    grid-template-columns: 145px minmax(0, 1fr);
  }

  .canvas-grid {
    grid-template-columns: minmax(0, 1fr) 206px;
  }

  .bar {
    align-items: flex-start;
  }

  .buttons {
    justify-content: flex-end;
  }
}

@media (width <= 780px) {
  .workspace {
    display: flex;
    flex-direction: column;
    height: auto;
  }

  .library {
    max-height: 155px;
    border-right: 0;
    border-bottom: 1px solid var(--el-border-color);
  }

  .shelf-list {
    display: flex;
    overflow: auto;
  }

  .shelf-list button {
    flex: none;
    max-width: 170px;
  }

  .canvas-grid {
    display: flex;
    flex-direction: column;
  }

  .canvas-grid :deep(.canvas-shell) {
    height: 420px;
    min-height: 420px;
  }

  .canvas-grid :deep(.inspector) {
    border-top: 1px solid var(--el-border-color);
    border-left: 0;
  }

  .bar {
    flex-wrap: wrap;
  }
}
</style>
