<template>
  <ContentWrap v-loading="busy">
    <div class="toolbar">
      <h2>员工应用配置</h2>
      <span>当前发布版本 {{ revision }}</span>
      <el-button :disabled="busy" @click="load">重新加载</el-button>
      <el-button
        v-hasPermi="['mobile-app:settings:publish']"
        type="primary"
        :disabled="!form || busy"
        @click="save"
        >发布配置</el-button
      >
    </div>
    <el-tabs v-if="form" v-model="tab">
      <el-tab-pane label="品牌与首页" name="home">
        <el-form label-position="top" :disabled="!editable">
          <el-form-item label="应用名称"
            ><el-input v-model="form.name" maxlength="48"
          /></el-form-item>
          <el-form-item label="品牌图标 HTTPS 地址"
            ><el-input v-model.trim="form.logo" maxlength="2048"
          /></el-form-item>
          <el-form-item label="首页说明"
            ><el-input v-model="form.welcome" maxlength="200"
          /></el-form-item>
          <el-form-item label="首页默认助手">
            <el-select v-model="form.homeAssistant"
              ><el-option label="使用客户端默认值" value="" />
              <el-option v-for="code in allowed" :key="code" :label="code" :value="code" />
            </el-select>
          </el-form-item>
          <el-form-item label="首页快捷入口">
            <div v-for="(link, i) in form.shortcuts" :key="i" class="shortcut">
              <el-input v-model="link.label" maxlength="24" placeholder="入口名称" />
              <el-select v-model="link.target" placeholder="打开页面">
                <el-option
                  v-for="target in destinations"
                  :key="target.value"
                  :label="target.label"
                  :value="target.value"
                />
              </el-select>
              <el-button :disabled="i === 0" @click="moveUp(i)">上移</el-button>
              <el-button @click="form.shortcuts.splice(i, 1)">移除</el-button>
            </div>
            <el-button
              :disabled="form.shortcuts.length >= 8"
              @click="form.shortcuts.push({ label: '', target: '' })"
              >添加入口</el-button
            >
          </el-form-item>
        </el-form>
      </el-tab-pane>
      <el-tab-pane label="用户协议与隐私" name="legal">
        <el-form label-position="top" :disabled="!editable">
          <el-form-item label="用户协议"
            ><el-input
              type="textarea"
              :rows="8"
              v-model="form.agreement"
              maxlength="16000"
              show-word-limit
          /></el-form-item>
          <el-form-item label="隐私政策"
            ><el-input
              type="textarea"
              :rows="8"
              v-model="form.privacy"
              maxlength="16000"
              show-word-limit
          /></el-form-item>
          <p>留空时使用客户端内置文本。</p>
        </el-form>
      </el-tab-pane>
      <el-tab-pane label="渠道升级" name="updates">
        <p
          >填写安装包的数字版本号。低于最低版本时必须升级，其他旧版本按灰度比例提示。最新版本填 0
          可停用该渠道策略。</p
        >
        <el-form
          label-position="top"
          :disabled="!editable"
          v-for="platform in platforms"
          :key="platform"
        >
          <h3>{{ platform === 'ios' ? 'iOS' : 'Android' }}</h3>
          <div class="numbers">
            <el-form-item label="最新版本号"
              ><el-input-number v-model="form[platform].latest" :min="0" :precision="0"
            /></el-form-item>
            <el-form-item label="最低版本号"
              ><el-input-number v-model="form[platform].minimum" :min="0" :precision="0"
            /></el-form-item>
            <el-form-item label="灰度比例（%）"
              ><el-input-number v-model="form[platform].rollout" :min="0" :max="100" :precision="0"
            /></el-form-item>
          </div>
          <el-form-item label="应用商店或安装包 HTTPS 地址"
            ><el-input v-model.trim="form[platform].url" maxlength="2048"
          /></el-form-item>
          <el-form-item label="更新说明"
            ><el-input v-model="form[platform].notes" maxlength="1000"
          /></el-form-item>
        </el-form>
      </el-tab-pane>
      <el-tab-pane label="发布历史" name="history">
        <el-button v-if="editable && revision > 0" @click="restore(0)">载入初始配置</el-button>
        <el-table :data="entries"
          ><el-table-column prop="revision" label="配置版本" /><el-table-column
            prop="publishedAt"
            label="发布时间"
          /><el-table-column prop="publisher" label="发布人员 ID" />
          <el-table-column label="操作"
            ><template #default="{ row }">
              <el-button
                v-if="row.revision !== revision && editable"
                link
                type="primary"
                @click="restore(row.revision)"
                >载入此版本</el-button
              >
            </template></el-table-column
          >
        </el-table>
      </el-tab-pane>
    </el-tabs>
  </ContentWrap>
</template>
<script setup lang="ts">
import * as api from '@/api/mobile-app'
import { checkPermi } from '@/utils/permission'
defineOptions({ name: 'MobileAppSettings' })
const message = useMessage()
const editable = computed(() => checkPermi(['mobile-app:settings:publish']))
const tab = ref('home'),
  revision = ref(0),
  busy = ref(false)
const form = ref<api.Settings>(),
  allowed = ref<string[]>([]),
  entries = ref<api.Entry[]>([])
const platforms = ['android', 'ios'] as const
const destinations = computed(() => [
  { label: '我的', value: 'profile' },
  { label: '用户协议', value: 'agreement' },
  { label: '隐私政策', value: 'privacy' },
  ...allowed.value.map((code) => ({ label: code, value: 'assistant:' + code }))
])
function moveUp(i: number) {
  const links = form.value?.shortcuts
  if (links && i > 0) links.splice(i - 1, 0, ...links.splice(i, 1))
}
async function load() {
  busy.value = true
  try {
    const [current, options, rows] = await Promise.all([
      api.read(),
      api.assistants(),
      api.history()
    ])
    form.value = current.settings
    revision.value = current.revision
    allowed.value = options
    entries.value = rows
  } finally {
    busy.value = false
  }
}
async function restore(version: number) {
  busy.value = true
  try {
    form.value = (await api.read(version)).settings
    tab.value = 'home'
    message.success('已载入历史配置，发布后生效')
  } finally {
    busy.value = false
  }
}
async function save() {
  if (!form.value || busy.value || !editable.value) return
  busy.value = true
  try {
    const saved = await api.publish(revision.value, form.value)
    revision.value = saved.revision
    form.value = saved.settings
    message.success('配置已发布')
    entries.value = await api.history()
  } finally {
    busy.value = false
  }
}
onMounted(load)
</script>
<style scoped>
.toolbar,
.numbers {
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}

.toolbar h2 {
  margin-right: auto;
}

.el-form {
  max-width: 760px;
}

.shortcut {
  display: grid;
  grid-template-columns: 1fr 1fr auto auto;
  gap: 8px;
  width: 100%;
  margin-bottom: 8px;
}
</style>
