<template>
  <section class="canvas-shell">
    <VueFlow
      :id="canvasId"
      :nodes="flowNodes"
      :edges="flowEdges"
      :nodes-draggable="editable"
      :nodes-connectable="editable"
      :delete-key-code="null"
      :min-zoom="0.15"
      :max-zoom="2"
      @nodes-initialized="fit"
      @node-click="({ node }) => selectNode(node.id)"
      @node-drag-stop="moved"
      @connect="connect"
      @edge-click="({ edge }) => selectEdge(edge.id)"
      @pane-click="
        () => {
          selected = ''
          edgeId = ''
        }
      "
    >
      <Background :gap="18" :size="1" pattern-color="#abb9c9" />
      <template #node-studio="{ data }">
        <StudioNodeCard
          :item="data.item"
          :selected="selected === data.item.id"
          :model-name="models.find((m) => m.id === data.item.fields.model)?.name"
        />
      </template>
    </VueFlow>
    <div class="canvas-tools">
      <el-button size="small" aria-label="缩小画布" @click="zoomOut()">−</el-button>
      <el-button size="small" @click="fit">适应画布</el-button>
      <el-button v-if="editable" size="small" @click="arrange">自动排列</el-button>
      <el-button size="small" aria-label="放大画布" @click="zoomIn()">＋</el-button>
    </div>
  </section>
  <aside class="inspector">
    <template v-if="node">
      <div class="inspector-title"
        ><strong>{{ kindName[node.kind] || node.kind }}设置</strong>
        <el-button v-if="editable && node.kind !== 'Begin'" type="danger" link @click="removeNode"
          >移除节点</el-button
        ></div
      >
      <el-form label-position="top" :disabled="!editable">
        <el-form-item label="节点名称"
          ><el-input v-model="node.name" maxlength="90" @input="change"
        /></el-form-item>
        <template v-if="node.kind === 'Agent'">
          <el-form-item label="对话模型"
            ><el-select v-model="node.fields.model" @change="change">
              <el-option label="租户默认模型" value="" /><el-option
                v-for="m in models"
                :key="m.id"
                :label="m.name"
                :value="m.id"
              /> </el-select
          ></el-form-item>
          <el-form-item label="系统提示词"
            ><el-input
              v-model="node.fields.prompt"
              type="textarea"
              :rows="6"
              maxlength="12000"
              @input="change"
          /></el-form-item>
          <el-form-item label="使用本租户知识库"
            ><el-switch v-model="node.fields.knowledge" @change="change"
          /></el-form-item>
        </template>
        <template
          v-if="node.kind === 'Retrieval' || (node.kind === 'Agent' && node.fields.knowledge)"
        >
          <el-form-item label="返回片段数"
            ><el-input-number v-model="node.fields.topN" :min="1" :max="50" @change="change"
          /></el-form-item>
        </template>
        <template v-if="node.kind === 'Retrieval'">
          <el-form-item label="来源">{{
            node.fields.source === 'memory' ? '当前业务用户的记忆' : '当前租户绑定的知识库'
          }}</el-form-item>
          <el-form-item label="相似度阈值"
            ><el-input-number
              v-model="node.fields.threshold"
              :min="0"
              :max="1"
              :step="0.05"
              @change="change"
          /></el-form-item>
        </template>
        <template v-if="node.kind === 'Message'">
          <el-form-item label="回复内容"
            ><el-input
              v-model="node.fields.text"
              type="textarea"
              :rows="5"
              maxlength="16000"
              @input="change"
          /></el-form-item>
          <el-form-item label="插入变量"
            ><el-select model-value="" placeholder="选择节点输出" @change="insertRef">
              <el-option label="用户问题" value="{sys.query}" />
              <el-option
                v-for="v in outputOptions"
                :key="v.value"
                :label="v.label"
                :value="v.value"
              /> </el-select
          ></el-form-item>
          <el-text v-if="node.fields.remember">本节点按登录用户保存回访记忆。</el-text>
        </template>
        <el-form-item v-if="node.kind === 'Switch'" label="用户问题包含"
          ><el-input
            v-model="node.fields.contains"
            placeholder="例如：退款"
            maxlength="160"
            @input="change"
        /></el-form-item>
        <el-form-item v-if="node.kind === 'Invoke'" label="业务接口"
          ><el-select v-model="node.fields.tool" @change="change">
            <el-option
              v-for="t in tools"
              :key="t.code"
              :label="t.name"
              :value="t.code"
            /> </el-select
        ></el-form-item>
        <p v-if="node.kind === 'Begin'" class="hint">提问和当前业务用户由芋道传入。</p>
        <template v-if="node.kind !== 'Message'">
          <el-form-item v-for="port in nodePorts" :key="port" :label="portLabel(port)">
            <el-select
              :model-value="edgeTarget(node.id, port)"
              clearable
              placeholder="选择下一个节点"
              @change="(target: string) => setLink(node!.id, target, port)"
            >
              <el-option
                v-for="n in graph.nodes.filter((x) => x.id !== node!.id && x.kind !== 'Begin')"
                :key="n.id"
                :label="n.name"
                :value="n.id"
              />
            </el-select>
          </el-form-item>
        </template>
      </el-form>
    </template>
    <div v-else-if="edgeId" class="empty-inspector"
      ><strong>已选连线</strong>
      <el-button v-if="editable" link type="danger" @click="removeEdge">移除连线</el-button></div
    >
    <div v-else class="empty-inspector"
      ><strong>节点属性</strong><p>点击节点编辑配置，拖动连接点可调整执行顺序。</p></div
    >
  </aside>
</template>
<script setup lang="ts">
import {
  VueFlow,
  useVueFlow,
  MarkerType,
  type Connection,
  type NodeDragEvent
} from '@vue-flow/core'
import { Background } from '@vue-flow/background'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import { ElMessage } from 'element-plus'
import {
  kindName,
  type Graph,
  type Model,
  type Kind,
  type Port,
  type StudioNode,
  type Fields
} from '@/api/ragflow/studio'
import StudioNodeCard from './StudioNode.vue'
const props = defineProps<{
  graph: Graph
  editable: boolean
  models: Model[]
  tools: { name: string; code: string }[]
  canvasId: string
}>()
const emit = defineEmits<{ changed: [] }>()
const selected = ref(''),
  edgeId = ref('')
const { fitView, zoomIn, zoomOut } = useVueFlow(props.canvasId)
const node = computed(() => props.graph.nodes.find((n) => n.id === selected.value))
const nodePorts = computed<Port[]>(() => (node.value?.kind === 'Switch' ? ['yes', 'no'] : ['next']))
const portLabel = (p: Port) =>
  p === 'yes' ? '匹配时执行' : p === 'no' ? '不匹配时执行' : '下一节点'
const flowNodes = computed(() =>
  props.graph.nodes.map((n) => ({
    id: n.id,
    type: 'studio',
    position: { x: n.x, y: n.y },
    data: { item: n },
    selectable: true
  }))
)
const edgeKey = (e: { source: string; target: string; port: Port }) =>
  e.source + '/' + e.port + '/' + e.target
const flowEdges = computed(() =>
  props.graph.edges.map((e) => ({
    id: edgeKey(e),
    source: e.source,
    target: e.target,
    sourceHandle: e.port,
    targetHandle: 'in',
    label: e.port === 'yes' ? '匹配' : e.port === 'no' ? '其他' : '',
    style: { stroke: edgeId.value === edgeKey(e) ? '#347bee' : '#8194ad', strokeWidth: 1.7 },
    markerEnd: MarkerType.ArrowClosed,
    interactionWidth: 18
  }))
)
const outputOptions = computed(() =>
  props.graph.nodes
    .filter((n) => ['Agent', 'Invoke', 'Retrieval'].includes(n.kind))
    .map((n) => ({
      label: n.name,
      value:
        '{' +
        n.id +
        '@' +
        (n.kind === 'Agent' ? 'content' : n.kind === 'Invoke' ? 'result' : 'formalized_content') +
        '}'
    }))
)
function fit() {
  void fitView({ padding: 0.08, maxZoom: 1.12 })
}
function arrange() {
  if (!props.editable) return
  const levels = new Map<string, number>([['begin', 0]])
  let pending = ['begin']
  for (let pass = 0; pending.length && pass < props.graph.nodes.length; pass++) {
    const next = new Set<string>()
    for (const id of pending)
      for (const e of props.graph.edges.filter((e) => e.source === id)) {
        const depth = (levels.get(id) || 0) + 1
        if (depth > (levels.get(e.target) ?? -1)) {
          levels.set(e.target, depth)
          next.add(e.target)
        }
      }
    pending = [...next]
  }
  const loose = Math.max(0, ...levels.values()) + 1
  const columns = new Map<number, StudioNode[]>()
  for (const n of props.graph.nodes) {
    const level = levels.get(n.id) ?? loose
    const list = columns.get(level) || []
    list.push(n)
    columns.set(level, list)
  }
  for (const [level, column] of columns)
    column.forEach((n, index) => {
      n.x = 24 + level * 235
      n.y = 180 + (index - (column.length - 1) / 2) * 145
    })
  change()
  nextTick(fit)
}
function change() {
  emit('changed')
}
function selectNode(id: string) {
  selected.value = id
  edgeId.value = ''
}
function selectEdge(id: string) {
  selected.value = ''
  edgeId.value = id
}
function moved(event: NodeDragEvent) {
  if (!props.editable) return
  let changed = false
  for (const visual of event.nodes) {
    const n = props.graph.nodes.find((x) => x.id === visual.id)
    if (n && (n.x !== visual.position.x || n.y !== visual.position.y)) {
      n.x = Math.round(visual.position.x)
      n.y = Math.round(visual.position.y)
      changed = true
    }
  }
  if (changed) change()
}
function edgeTarget(source: string, port: Port) {
  return props.graph.edges.find((e) => e.source === source && e.port === port)?.target || ''
}
function setLink(source: string, target: string, port: Port) {
  if (!props.editable) return
  if (source === target || target === 'begin') {
    ElMessage.warning('请选择另一个后续节点')
    return
  }
  const edges = props.graph.edges.filter((e) => !(e.source === source && e.port === port))
  if (target) {
    const pending = [target],
      seen = new Set<string>()
    while (pending.length) {
      const id = pending.pop()!
      if (id === source) {
        ElMessage.warning('这条连线会形成循环')
        return
      }
      if (!seen.has(id)) {
        seen.add(id)
        pending.push(...edges.filter((e) => e.source === id).map((e) => e.target))
      }
    }
    edges.push({ source, target, port })
  }
  props.graph.edges.splice(0, props.graph.edges.length, ...edges)
  change()
}
function connect(c: Connection) {
  if (c.source && c.target) setLink(c.source, c.target, (c.sourceHandle || 'next') as Port)
}
function removeEdge() {
  if (!props.editable) return
  const i = props.graph.edges.findIndex((e) => edgeKey(e) === edgeId.value)
  if (i >= 0) {
    props.graph.edges.splice(i, 1)
    change()
  }
  edgeId.value = ''
}
function removeNode() {
  if (!props.editable || !node.value || node.value.kind === 'Begin') return
  const id = node.value.id
  props.graph.nodes.splice(
    props.graph.nodes.findIndex((n) => n.id === id),
    1
  )
  props.graph.edges.splice(
    0,
    props.graph.edges.length,
    ...props.graph.edges.filter((e) => e.source !== id && e.target !== id)
  )
  selected.value = ''
  change()
}
function insertRef(v: string) {
  if (node.value && props.editable) {
    node.value.fields.text = (node.value.fields.text || '') + v
    change()
  }
}
function add(kind: Kind) {
  if (!props.editable || kind === 'Begin') return
  if (kind === 'Invoke' && !props.tools.length) {
    ElMessage.warning('此租户尚未登记业务接口')
    return
  }
  const fields: Fields =
    kind === 'Agent'
      ? { prompt: '请根据获准的资料用中文回答。', model: '', knowledge: true, topN: 5 }
      : kind === 'Retrieval'
        ? { source: 'dataset', topN: 5, threshold: 0.15 }
        : kind === 'Switch'
          ? { contains: '' }
          : kind === 'Invoke'
            ? { tool: props.tools[0]?.code }
            : { text: '' }
  const anchor = node.value || props.graph.nodes.at(-1)
  const n: StudioNode = {
    id: kind + ':' + crypto.randomUUID().replaceAll('-', '').slice(0, 12),
    kind,
    name: kindName[kind],
    x: (anchor?.x || 0) + 90,
    y: (anchor?.y || 70) + 160,
    fields
  }
  props.graph.nodes.push(n)
  selectNode(n.id)
  change()
  nextTick(fit)
}
defineExpose({ add, fit })
</script>
<style scoped>
.canvas-shell {
  position: relative;
  height: 100%;
  min-width: 0;
  min-height: 480px;
  background: var(--el-fill-color-extra-light);
}

.canvas-tools {
  position: absolute;
  bottom: 12px;
  left: 12px;
  z-index: 5;
  display: flex;
  gap: 3px;
}

.canvas-tools .el-button {
  margin: 0;
}

.inspector {
  padding: 16px;
  overflow: auto;
  background: var(--el-bg-color);
  border-left: 1px solid var(--el-border-color);
}

.inspector-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.inspector :deep(.el-form-item) {
  margin-bottom: 13px;
}

.empty-inspector p,
.hint {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.empty-inspector {
  display: grid;
  gap: 8px;
}
</style>
