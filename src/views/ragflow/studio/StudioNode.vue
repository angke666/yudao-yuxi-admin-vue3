<template>
  <div class="rf-node" :class="[{ selected }, 'kind-' + item.kind]" :data-studio-node="item.id">
    <Handle v-if="item.kind !== 'Begin'" type="target" :position="Position.Left" id="in" />
    <div class="node-heading">
      <span class="node-icon"><Icon :icon="kindIcon[item.kind] || 'ep:box'" :size="18" /></span>
      <span
        ><small>{{ kindName[item.kind] || item.kind }}</small
        ><strong>{{ item.name }}</strong></span
      >
    </div>
    <p>{{ summary }}</p>
    <template v-if="item.kind === 'Switch'">
      <Handle type="source" :position="Position.Right" id="yes" :style="{ top: '49%' }" />
      <Handle type="source" :position="Position.Right" id="no" :style="{ top: '80%' }" />
    </template>
    <Handle
      v-else-if="item.kind !== 'Message'"
      type="source"
      :position="Position.Right"
      id="next"
    />
  </div>
</template>
<script setup lang="ts">
import { Handle, Position } from '@vue-flow/core'
import { kindIcon, kindName, type StudioNode } from '@/api/ragflow/studio'
const props = defineProps<{ item: StudioNode; selected: boolean; modelName?: string }>()
const summary = computed(() => {
  const n = props.item
  if (n.kind === 'Begin') return '用户提问 · 登录身份'
  if (n.kind === 'Agent')
    return [props.modelName || '默认对话模型', n.fields.knowledge ? '知识检索' : '']
      .filter(Boolean)
      .join(' · ')
  if (n.kind === 'Message')
    return n.fields.remember ? '回复并保存个人记忆' : n.fields.text || '填写回复内容'
  if (n.kind === 'Retrieval')
    return (
      (n.fields.source === 'memory' ? '当前用户记忆' : '本租户知识库') +
      ' · ' +
      (n.fields.topN || 5) +
      ' 条'
    )
  if (n.kind === 'Switch')
    return n.fields.contains ? '包含「' + n.fields.contains + '」' : '设置匹配关键词'
  if (n.kind === 'Invoke') return n.fields.tool || '选择业务接口'
  return n.kind
})
</script>
<style scoped>
.rf-node {
  --node-color: #396fbc;
  width: 182px;
  border: 1px solid var(--el-border-color);
  border-radius: 9px;
  background: var(--el-bg-color);
  box-shadow: 0 3px 9px #182b4510;
  color: var(--el-text-color-primary);
}
.rf-node.selected {
  border-color: var(--node-color);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--node-color) 18%, transparent);
}
.kind-Begin {
  --node-color: #167867;
}
.kind-Agent {
  --node-color: #4e66bd;
}
.kind-Message {
  --node-color: #7955a5;
}
.kind-Switch {
  --node-color: #af731f;
}
.kind-Invoke {
  --node-color: #177295;
}
.node-heading {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 13px 9px;
}
.node-icon {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex: none;
  border-radius: 7px;
  color: var(--node-color);
  background: color-mix(in srgb, var(--node-color) 11%, var(--el-bg-color));
}
small,
strong {
  display: block;
}
small {
  font-size: 10px;
  color: var(--el-text-color-secondary);
}
strong {
  font-size: 14px;
  max-width: 116px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
p {
  margin: 0;
  border-top: 1px solid var(--el-border-color-lighter);
  padding: 8px 12px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
:deep(.vue-flow__handle) {
  background: var(--el-bg-color);
  border: 1.5px solid var(--node-color);
  width: 9px;
  height: 9px;
}
</style>
