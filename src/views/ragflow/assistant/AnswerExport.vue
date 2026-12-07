<template>
  <el-dropdown trigger="click" :disabled="working" @command="download">
    <el-button link type="primary" :loading="working">{{
      working ? '正在导出' : '导出回答'
    }}</el-button>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item v-for="format in formats" :key="format.value" :command="format.value">
          {{ format.label }}
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus'
import {
  exportAnswer,
  getAnswerArtifact,
  getAnswerFile,
  type AnswerFileFormat
} from '@/api/ragflow'

const props = defineProps<{ session: string; turn: string }>()
const formats: { value: AnswerFileFormat; label: string }[] = [
  { value: 'docx', label: 'Word (.docx)' },
  { value: 'pdf', label: 'PDF (.pdf)' },
  { value: 'markdown', label: 'Markdown (.md)' },
  { value: 'txt', label: '纯文本 (.txt)' },
  { value: 'html', label: '网页文件 (.html)' }
]
const working = ref(false)
const lifecycle = new AbortController()

async function download(format: AnswerFileFormat) {
  if (working.value || !formats.some((item) => item.value === format)) return
  working.value = true
  const signal = lifecycle.signal
  try {
    let file = await exportAnswer(props.session, props.turn, format, signal)
    const until = Date.now() + 90000
    while (file.status === 'rendering' && !signal.aborted && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 1000))
      if (signal.aborted) return
      file = await getAnswerArtifact(file.id, signal)
    }
    if (signal.aborted) return
    if (file.status !== 'ready') {
      ElMessage.info(
        file.status === 'rendering'
          ? '文档生成中，稍后可从这条回答再次下载'
          : '文档上次未生成完成，可以重新导出'
      )
      return
    }
    const blob = await getAnswerFile(file.id, signal)
    if (signal.aborted) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = file.filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
  } catch (error) {
    if (!signal.aborted)
      ElMessage.error(error instanceof Error ? error.message : '导出失败，请重试')
  } finally {
    working.value = false
  }
}
onBeforeUnmount(() => lifecycle.abort())
</script>
