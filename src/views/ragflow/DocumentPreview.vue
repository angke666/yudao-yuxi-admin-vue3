<template>
  <el-dialog
    v-model="visible"
    :title="name"
    width="min(960px, 90vw)"
    destroy-on-close
    @closed="clear"
  >
    <iframe v-if="url" :src="url" :title="name" class="pdf-preview"></iframe>
  </el-dialog>
</template>

<script setup lang="ts">
import { getFile } from '@/api/ragflow'
const visible = ref(false)
const url = ref('')
const name = ref('')
let objectUrl = ''
let revision = 0
function clear() {
  revision++
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = ''
  url.value = ''
}
async function open(id: string, fileName: string, page?: number | null) {
  clear()
  const current = revision
  const bytes = await getFile(id)
  if (current !== revision) return
  if (/\.pdf$/i.test(fileName)) {
    objectUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
    name.value = fileName
    url.value = objectUrl + (page && page > 0 ? '#page=' + page : '')
    visible.value = true
  } else {
    const fileUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
    const a = document.createElement('a')
    a.href = fileUrl
    a.download = fileName
    a.click()
    setTimeout(() => URL.revokeObjectURL(fileUrl), 1000)
  }
}
onBeforeUnmount(clear)
defineExpose({ open })
</script>
<style scoped>
.pdf-preview {
  width: 100%;
  height: 69vh;
  border: 0;
}
</style>
