<template>
  <ContentWrap title="合同审核">
    <el-alert v-if="entryError" type="error" :closable="false" :title="entryError" />
    <el-form label-position="top" @submit.prevent="start">
      <el-form-item label="合同编号"
        ><el-input v-model="subject" maxlength="64" placeholder="输入合同编号"
      /></el-form-item>
      <el-button
        native-type="submit"
        type="primary"
        :loading="busy"
        :disabled="!subject.trim() || !!entryError"
        >查询合同与制度</el-button
      >
    </el-form>
    <el-form-item label="我的审核记录">
      <el-select :model-value="work?.id" placeholder="选择历史记录" @change="select">
        <el-option
          v-for="item in history"
          :key="item.id"
          :value="item.id"
          :label="item.subject + ' · ' + states[item.state] + ' · ' + formatDate(item.createdAt)"
        />
      </el-select>
    </el-form-item>
    <section v-if="work" aria-live="polite">
      <h3>{{ work.subject }} · {{ states[work.state] }}</h3>
      <p>应用版本 {{ work.release.version }}</p>
      <el-button v-if="work.state === 'running'" @click="select(work.id)">重新读取进度</el-button>
      <el-alert
        v-if="evidenceInvalid"
        type="warning"
        :closable="false"
        title="证据格式无效，请重新发起审核"
      />
      <template v-if="facts">
        <h4>合同登记簿</h4><p>{{ facts.contract['当前状态'] }} · {{ facts.contract['流转号'] }}</p>
        <h4>制度依据</h4><p class="policy">{{ facts.policy }}</p
        ><small>文件编号 {{ facts.source }}</small>
      </template>
      <p v-if="work.state === 'failed'">{{ work.evidence }}</p>
      <el-button
        v-if="work.state === 'waiting'"
        v-hasPermi="['ai-platform:review:confirm']"
        type="primary"
        :loading="busy"
        @click="confirm"
        >确认并创建复核工单</el-button
      >
      <p v-if="work.receipt">复核工单 {{ work.receipt }}</p>
      <div v-if="work.state !== 'running'" class="review-usage">
        <el-button :loading="loadingUsage" @click="loadUsage">查看模型用量</el-button>
        <template v-if="usageRows">
          <p v-if="!usageRows.length">本次审核暂无模型用量回执</p>
          <el-table v-else :data="usageRows">
            <el-table-column label="总 Token" min-width="104">
              <template #default="{ row }">{{ row.totalTokens ?? '待核对' }}</template>
            </el-table-column>
            <el-table-column label="测试费用" min-width="140">
              <template #default="{ row }">
                {{
                  row.priceVersion === null
                    ? '未启用试算'
                    : row.testAmount === null
                      ? '待核对'
                      : row.testAmount + ' ' + row.currency
                }}
              </template>
            </el-table-column>
            <el-table-column prop="priceVersion" label="费率版本" min-width="130" />
          </el-table>
        </template>
      </div>
    </section>
  </ContentWrap>
</template>
<script setup lang="ts">
import * as api from '@/api/ai-platform/review'
import { getTenantId } from '@/utils/auth'
import { useUserStore } from '@/store/modules/user'
import { formatDate } from '@/utils/formatTime'
defineOptions({ name: 'ContractReview' })
const states = { running: '查询中', waiting: '待人工确认', done: '已建工单', failed: '查询未完成' }
const entryError = ref('')
const subject = ref('')
const history = ref<api.ReviewSummary[]>([])
const work = ref<api.Review>()
const busy = ref(false)
const loadingUsage = ref(false)
const usageRows = ref<api.ReviewUsage[]>()
const message = useMessage()
// 证据来自引擎工具输出，脏数据不能让整页渲染崩溃。
const parsedEvidence = computed(() => {
  if (!work.value?.evidence || !['waiting', 'done'].includes(work.value.state))
    return { facts: null }
  try {
    const facts = JSON.parse(work.value.evidence)
    return facts && typeof facts === 'object' && facts.contract
      ? { facts }
      : { facts: null, invalid: true }
  } catch {
    return { facts: null, invalid: true }
  }
})
const facts = computed(() => parsedEvidence.value.facts)
const evidenceInvalid = computed(() => Boolean(parsedEvidence.value.invalid))
let timer: ReturnType<typeof setTimeout> | undefined
let revision = 0
const storageKey = 'contract-review:intent:' + getTenantId() + ':' + useUserStore().getUser.id
function detach() {
  work.value = undefined
  clearTimeout(timer)
  usageRows.value = undefined
  loadingUsage.value = false
  return ++revision
}
function display(value: api.Review, n: number) {
  if (n !== revision) return
  work.value = value
  if (value.state === 'running')
    timer = setTimeout(async () => {
      try {
        display(await api.refresh(value.id), n)
      } catch {
        if (n === revision) message.warning('进度读取中断，可重新读取')
      }
    }, 2000)
}
async function select(id: string) {
  const n = detach()
  display(await api.read(id), n)
}
async function start() {
  if (busy.value) return
  busy.value = true
  const n = detach()
  const value = subject.value.trim()
  let pending: { subject: string; key: string } | undefined
  try {
    pending = JSON.parse(sessionStorage.getItem(storageKey) || 'null')
  } catch {
    /* An incomplete local record can be replaced. */
  }
  if (pending?.subject !== value) pending = { subject: value, key: crypto.randomUUID() }
  sessionStorage.setItem(storageKey, JSON.stringify(pending))
  try {
    const result = await api.begin(value, pending.key)
    sessionStorage.removeItem(storageKey)
    display(result, n)
    history.value = await api.recent()
  } finally {
    busy.value = false
  }
}
async function loadUsage() {
  if (!work.value || loadingUsage.value) return
  const n = revision
  loadingUsage.value = true
  try {
    const rows = await api.readUsage(work.value.id)
    if (n === revision) usageRows.value = rows
  } finally {
    if (n === revision) loadingUsage.value = false
  }
}
async function confirm() {
  if (!work.value || busy.value) return
  const id = work.value.id
  const n = revision
  busy.value = true
  try {
    await api.approve(id)
    if (n === revision && work.value?.id === id) {
      display(await api.read(id), n)
    }
  } finally {
    busy.value = false
  }
}
onMounted(async () => {
  try {
    history.value = await api.recent(true)
  } catch (err) {
    entryError.value = err instanceof Error ? err.message : '合同审核服务暂时无法访问，请重新加载'
    return
  }
  if (history.value.length && !work.value && !busy.value) {
    try {
      await select(history.value[0].id)
    } catch {
      message.warning('最近一条审核记录暂时无法读取')
    }
  }
})
onBeforeUnmount(detach)
</script>
<style scoped>
section {
  margin-top: 24px;
}

.el-form,
.el-form-item {
  max-width: 640px;
  margin-bottom: 18px;
}

.review-usage {
  margin-top: 18px;
}

.policy {
  white-space: pre-wrap;
}

small {
  display: block;
  margin-bottom: 18px;
}
</style>
