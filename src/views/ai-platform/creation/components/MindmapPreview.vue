<template>
  <div class="mindmap">
    <div class="mindmap__toolbar">
      <el-tooltip content="PNG 只保证文字节点完整" placement="bottom">
        <Icon icon="ep:info-filled" class="text-[var(--el-text-color-secondary)]" />
      </el-tooltip>
      <el-button
        size="small"
        type="primary"
        :disabled="!ready"
        :loading="exporting"
        @click="download"
      >
        <Icon icon="ep:download" class="mr-5px" />下载 PNG
      </el-button>
    </div>
    <svg v-show="ready" ref="svgRef" class="mindmap__canvas" />
    <div v-if="!ready" class="mindmap__empty">{{ failed ? '导图渲染失败' : '暂无导图' }}</div>
    <div v-show="ready" ref="toolBarRef" class="mindmap__zoom"></div>
  </div>
</template>
<script setup lang="ts">
import { Markmap } from 'markmap-view'
import { Toolbar } from 'markmap-toolbar'
import { textOutline } from '../outline'

const props = defineProps<{ content: string }>()
const message = useMessage()
const svgRef = ref<SVGSVGElement>()
const toolBarRef = ref<HTMLDivElement>()
const ready = ref(false)
const failed = ref(false)
const exporting = ref(false)
let markMap: Markmap | null = null
let title = ''

// 节点文字来自模型输出，只按纯文本大纲渲染，不生成 HTML。
async function render() {
  ready.value = false
  failed.value = false
  if (!markMap || !props.content.trim()) return
  try {
    const root = textOutline(props.content)
    await markMap.setData(root)
    await markMap.fit()
    title = new DOMParser().parseFromString(root.content, 'text/html').body.textContent || ''
    ready.value = true
  } catch {
    failed.value = true
  }
}

function exportScale(width: number, height: number) {
  if (!(width > 0) || !(height > 0)) return 0
  const scale = Math.min(
    4,
    16_384 / width,
    16_384 / height,
    Math.sqrt(16_777_216 / (width * height))
  )
  return scale >= 1 ? scale : 0
}

async function download() {
  if (!ready.value || !markMap || !svgRef.value) return
  exporting.value = true
  try {
    await markMap.fit()
    const { width, height } = svgRef.value.getBoundingClientRect()
    const scale = exportScale(width, height)
    if (!scale) throw new Error('导出尺寸超出预算')
    const clone = svgRef.value.cloneNode(true) as SVGSVGElement
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', String(width))
    clone.setAttribute('height', String(height))
    const image = new Image()
    await new Promise((resolve, reject) => {
      image.onload = resolve
      image.onerror = reject
      image.src =
        'data:image/svg+xml;charset=utf-8,' +
        encodeURIComponent(new XMLSerializer().serializeToString(clone))
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(width * scale)
    canvas.height = Math.floor(height * scale)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器不支持 canvas')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error('导出结果为空')
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download =
      (title
        .replace(/[\\/:*?"<>|\s]+/g, ' ')
        .trim()
        .slice(0, 80) || '思维导图') + '.png'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    message.error('导图过大或浏览器不支持，导出失败')
  } finally {
    exporting.value = false
  }
}

onMounted(() => {
  markMap = Markmap.create(svgRef.value!)
  toolBarRef.value?.append(Toolbar.create(markMap).el)
  void nextTick(render)
})
watch(
  () => props.content,
  () => nextTick(render)
)
onBeforeUnmount(() => {
  markMap?.destroy()
  markMap = null
})
</script>
<style scoped lang="scss">
.mindmap {
  position: relative;
  display: flex;
  height: 100%;
  flex-direction: column;
}

.mindmap__toolbar {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.mindmap__canvas {
  width: 100%;
  min-height: 0;
  flex: 1;
}

.mindmap__empty {
  display: flex;
  flex: 1;
  justify-content: center;
  align-items: center;
  color: var(--el-text-color-placeholder);
}

.mindmap__zoom {
  position: absolute;
  right: 20px;
  bottom: 10px;
}

:deep(.mm-toolbar-brand) {
  display: none;
}

:deep(.mm-toolbar) {
  display: flex;
  flex-direction: row;
}
</style>
