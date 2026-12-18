# Yuxi 管理端（Vue3）开发约定

本仓是 `yudaocode/yudao-ui-admin-vue3` 的 fork（origin=angke666/yudao-yuxi-admin-vue3），与 `../yudao-yuxi-cloud`、`../yudao-yuxi-agent-python` 平级放在普通父目录中，不另设资料总仓。配套版本锁与跨仓部署说明直接维护在后端的 `integration/`。菜单、权限、租户的业务事实由 Java 管理面持有；前端构建复用 Python 仓的工作台资源，运行时通过 Java 接口访问引擎能力。

## 按任务范围加载

- 改文案、单页 bug、补类型导入：只读本文件与该页的 `src/views/<域>` + `src/api/<域>` 源码。
- 改菜单、权限、登录态、租户切换：加读 `src/permission.ts`、`src/store/modules/{user,permission}.ts`、`src/utils/routerHelper.ts`、`src/api/ai-platform/access/`。
- 改构建链路：加读 `scripts/build-ai-studio.mjs`、`integrations/ragflow-editor/`。
- 移动端约定在 `mobile/README.md`，别复制回本文件。
- 用户当前任务的明确要求优先于本文件。

## 环境与命令

- Node 钉在 `.nvmrc` / `.node-version` = 22.22.1，engines 为 `^22.22.1 || >=24.11.0`。包管理器由 `packageManager` 固定 pnpm@10.28.0：一律 `corepack pnpm <script>`，不要 npm/yarn。`vue`、`element-plus`、`typescript`、`rimraf` 走 `pnpm-workspace.yaml` 的 catalog，升它们要同时改 catalog。
- 装依赖：`corepack pnpm install`。无依赖变更不要重装。
- 起本地：`corepack pnpm dev`（打本机后端）；`corepack pnpm dev-server`（打 `.env.dev` 的远端开发后端）。预览构建产物用 `serve:dev` / `serve:prod`（`vite preview` 带对应 mode），`preview` = build:local 后 preview。
- 类型检查：`corepack pnpm ts:check`。它先跑 `scripts/prepare-types.mjs`，用 Vite 现场生成被 gitignore 的 `src/types/auto-*.d.ts`，所以干净检出可直接跑。
- 静态检查：`corepack pnpm lint` 一次跑 eslint:check + stylelint:check + prettier:check；修复对应 `lint:eslint` / `lint:style` / `lint:format`。
- 没有 git 钩子：仓库不装 husky，`.commitlintrc.json` 与 `lint-staged.config.mjs` 都不会自动执行。提交前自己跑 lint，提交信息用中文 + commitlint type 前缀（feat/fix/docs/style/refactor/perf/test/ci/chore/revert/workflow/mod/wip/types/release）。
- CI：`.github/workflows/ci.yml` 在 push/PR 上跑 `lint`、`ts:check`、`test`；构建与真实登录验收仍需本地完成。
- 测试：`corepack pnpm test`（`node --test 'tests/**/*.test.mjs'`，Node 22.18+ 直接加载被 import 的 `.ts`；被测模块不能依赖 `@/` 别名或 Vue SFC，需要时把可测逻辑抽成无别名的纯模块并注入依赖，参考 `src/api/ai-platform/stream.ts`）。移动产物校验用 `python3 mobile/verify_builds.py`。
- 可选容器：`docker compose -f docker-compose.dev.yaml up --build`（镜像只装依赖，源码挂载，宿主 127.0.0.1:5173）。
- `clean` 会整个删掉 `node_modules`，`clean:cache` 只删缓存；重装代价大，非必要不跑。
- 这是 1.5G 含 node_modules 的仓：约定验证靠读源码，不要为验证约定去跑 install / build / dev server。

## mode 与 .env

Vite 的 mode 名不能取 `local`（会抛错），所以本地脚本写 `--mode env.local`：实际加载 `.env` + `.env.local`，`.env.env.local` 并不存在。`.env` 全模式共用且已跟踪，别往里加真实密钥。`.env.local` 被 `.gitignore` 显式反忽略、随仓库提交，个人地址与凭据同样不要写它。所有 mode 的 `VITE_API_URL=/admin-api` 相同，差异只在后端地址与产物。

| 文件 | 关键点 |
|---|---|
| `.env.local` | `VITE_BASE_URL=http://localhost:48080`、关验证码、`NODE_ENV=development` |
| `.env.dev` | 远端开发后端、`VITE_SOURCEMAP=true`、`VITE_OUT_DIR=dist` |
| `.env.test` | 本机后端、`VITE_BASE_PATH=/admin-ui-vue3/`、`dist-test` |
| `.env.stage` | `VITE_BASE_PATH` 指向 CDN 静态域、`dist-stage` |
| `.env.prod` | `VITE_BASE_URL=''`，走门户同域网关；丢 console/debugger；`dist-prod` |

新增环境变量要补 `types/env.d.ts` 的 `ImportMetaEnv`：漏了不会让 ts:check 报错（Vite 的声明带 `string` 兜底索引），只会在运行期拿到 `undefined`。引用静态资源路径用 `import.meta.env.BASE_URL` 拼，不要写死 `/`（stage 的 base 是 CDN 域）。

## 分层与新增一个业务页面

- `src/api/<域>/<子域>/index.ts` 与 `src/views/<域>/<子域>/index.vue` 一一对应，目录名取后端菜单的域段。视图里 `import * as api from '@/api/...'` 或 `import * as XxxApi from ...`。
- HTTP 封装在 `src/config/axios`（默认导出 `request`，`get/post/postOriginal/put/delete/download/upload`，另有 `cancelRequest/cancelAllRequest` 与 `requestKey`）。baseURL = `VITE_BASE_URL + VITE_API_URL`，所以 api 里的 url 从 `/system/...`、`/ai-platform/...`、`/ragflow/...` 起写，不要再带 `/admin-api`。请求选项 `silent: true` 表示业务错误不弹全局提示、由调用方处理（见 `src/api/ai-platform/access/index.ts`）。
- 新增页面要动四处：① `src/views/<域>/<页>/index.vue`；② `src/api/<域>/<页>/index.ts`；③ 页面里用到的权限点字符串；④ Java System 的菜单记录（本仓外）。菜单的 `component` 值按 `src/views` 相对路径解析（`import.meta.glob`），对不上只会在控制台报「未找到菜单的视图组件」并跳过该路由，不会构建失败——必须真实登录验收。
- 页面组件写 `defineOptions({ name: 'Xxx' })`，且需与路由名对应：KeepAlive 按路由名 include（`src/layout/components/AppView.vue`），名字对不上缓存就失效。
- 目录职责边界：`src/{api,views}/ai-platform` 走员工网关前缀 `/ai-platform/**`，`src/{api,views}/ragflow` 走 `/ragflow`，`src/{api,views}/ai1` 是上游 AI 模块改名后的目录。三套权限点字符串不同，新页面先确定挂哪个后端再选目录；跨目录复用只出现在按 props 切引擎的那类页面里。

## 权限与菜单（本产品重点）

- 菜单是后端下发的，不是前端路由表。登录时 `/system/auth/get-permission-info` → `userStore.setUserInfoAction()` 把 `permissions` 存成 Set、把菜单投影存进 `wsCache` 的 `ROLE_ROUTERS`；`src/permission.ts` 首次导航时调 `permissionStore.generateRoutes()` 生成动态路由并 `addRoute`。`src/router/modules/remaining.ts` 才是静态路由（登录、SSO、分享页、报表设计器等）。
- 动态路由名不得与静态路由名相同：`validateRoutes()` 会抛错并跳登录页。
- 本仓有一层自有菜单投影：`src/api/ai-platform/access/menus.ts` 的 `applyMenuAccess()` 依据 `/ai-platform/menu-access` 的结果，把 System 已授权的 AI 菜单节点置为 `visible: false`。它只能隐藏、不能授权；provisioning 或前端过滤都不构成安全边界，鉴权仍以 Java 为准。跨租户访问（`TenantVisit`）会再叠一层隐藏并触发 reload。
- `VITE_LEGACY_AI_ROUTES=true` 才保留根路径为 `ai` / `ai1` / `ragflow` 的旧菜单树，默认被过滤。该开关没有出现在任何 `.env*` 也不在 `types/env.d.ts`（未验证是否有部署方在用）。
- 按钮级权限：`v-hasPermi="['a:b:c']"`，命中任一即显示，无权限时直接移除 DOM；传空数组会抛错。通配 `*:*:*` 为超级权限。命令式判断用 `checkPermi` / `checkRole`（`src/utils/permission.ts`）。全局组件 `Permission`（`src/components/Permission`，带 fallback 插槽）已注册，但当前 `src` 内没有页面使用它。
- 同一页面复用给不同引擎时按 props 切权限点，参考 `src/views/ai1/workflow/index.vue`（`ragflow ? 'ragflow:assistant:use' : 'ai1:workflow:test'`）。

## 组件与规范

- 自动导入：`unplugin-auto-import` 提供 vue / vue-router / `useI18n` / `useMessage` / `useTable` / `required` / `DICT_TYPE`；`unplugin-vue-components` 自动注册 `src/components/**`（排除 `DiyEditor/components/mobile/**`）与 Element Plus。新写页面不要手 import 这些。
- 复用现有封装而不是重造：`ContentWrap`（页面卡片外壳）、`Dialog`（含 `ResizeDialog`）、`Pagination`、`DictTag`、`Icon`、`Table`、`Descriptions`、`UploadFile`、`UserSelectForm`、`DeptSelectForm`、`Echart`、`JsonEditor`。加公共组件前先在这几个目录里找。
- 页面本地覆盖的文案与提示直接写中文：自有 `ai-platform` 视图没有接 `useI18n`，上游页面才用 `t('...')` 加 `src/locales/{zh-CN,en}.ts`。新增自有页面沿用前者，别只翻译一半。
- 路径别名只有 `@/` → `src/`；`tsconfig` 另外把 `element-plus/es` 重映射到 `types/element-plus-compat.ts`，别绕过。
- `src/styles/variables.scss` 由 Vite 以 `@use ... as *` 自动注入每个 SCSS，不要再手写引入，否则 Sass 报重复全局变量。
- Prettier：printWidth 100、无分号、单引号、`trailingComma: none`、`arrowParens: always`。ESLint 关掉了 `no-unused-vars`，但 tsconfig 开着 `noUnusedLocals` / `noUnusedParameters`——未使用变量只有 `ts:check` 会拦。
- 检查范围有边界：ESLint 只看 `src`，且忽略根目录 `*.js` / `*.mjs`；Prettier 只覆盖 `src`、根 `*.config.*`、`build/`、`types/`。`scripts/`、`integrations/`、`public/` 不在任何 lint/格式化范围内。

## 构建期外部产物（产物不入库）

- `scripts/build-ai-studio.mjs` → `public/yuxi-studio/`（gitignore）。默认取兄弟仓 `../yudao-yuxi-agent-python/frontend`，在那个检出里 `corepack pnpm install --frozen-lockfile` + `vite build --mode yudao`；可用 `YUXI_FRONTEND_DIR` 改位置，或 `YUXI_STUDIO_ASSETS_DIR` 直接给预构建目录（会校验 `studio-manifest.json` 的每条引用）。`src/views/ai-platform/studio/index.vue` 以 `/yuxi-studio/` 为 base 挂载。
- `integrations/ragflow-editor/ensure.mjs` → `public/ragflow-editor/`（gitignore，含 `RAGFlow-LICENSE.txt` 与 `build.json` 指纹）。它钉死 RAGFlow 提交 `db1cd5929a7885a3074547791f5ecc4d2f891739`（v1.0.0 的 `web` 目录），缺产物时在 `.cache/ragflow-editor/<rev>` shallow clone infiniflow/ragflow 并在该 checkout 里 `npm ci`，再调 `build.mjs`；可用位置参数或 `RAGFLOW_WEB` 指向已有检出，`RAGFLOW_ROOT` 覆盖 `@parent` 别名。`build.mjs` 会断言该 checkout 的 `package.json` version 必须是 `1.0.0`。消费方是 `src/views/ragflow/studio/OfficialEditor.vue` 的 `BASE_URL + 'ragflow-editor/editor.js'` 动态 import。
- 这两条链路都依赖仓外检出与外部 registry，且没有本仓的依赖锁：`mobile/sources.json` 至少给 uni-app 上游记了 revision，ragflow-editor 的 sha 只写死在 `ensure.mjs` 常量里、`build.json` 只在本地生成。改这两处等于改构建期供应链，要说明来源与验证方式。
- `build:local/dev/test/stage` 会先跑 build-ai-studio 但不跑 ragflow ensure，也不做类型检查；`build:prod` 依次执行 `ts:check` → build-ai-studio（`--require-clean`）→ vite build，不再拉取 RAGFlow。需要旧 RAGFlow 画布的部署改用 `build:prod:legacy`；本地调 ragflow 画布页面前需手动 `corepack pnpm build:ragflow-editor`，否则 `editor.js` 404。
- build-ai-studio 会核对 Yuxi 检出与 `../yudao-yuxi-cloud/integration/workspace/repositories.json`（或 `YUXI_EXPECTED_REVISION`）一致，并写 `public/yuxi-studio/build.json`（revision + `BRIDGE_VERSION`）；宿主页 `src/views/ai-platform/studio/index.vue` 的 `BRIDGE_VERSION` 必须与之相同。本地调试未锁定版本时设 `YUXI_ALLOW_UNLOCKED=1`；`build:prod` 带 `--require-clean`，会忽略该变量。

## fork 边界

- 自有代码集中在 `src/api/ai-platform/`、`src/views/ai-platform/`、`src/api/mobile-app/`、`src/views/mobile-app/`、`mobile/`、`tests/`、`scripts/`，加 `.env.prod`、`package.json`、README。新业务页一律放 `ai-platform` 这类自有域目录下。
- 上游目录（`src/views/{system,infra,bpm,crm,erp,mall,mes,wms,iot,im,mp,oa,pay,pms,fms,hrm,ai1,report}` 及其 api、`src/components`、`src/layout`、`src/config`、`build/`）默认不改；必须改时保持可合并的最小 diff——参考既有提交只做类型导入补齐和单点行为修正，不顺手重排格式、不重命名。
- 同一能力上游有实现时优先复用（例如 `ai1` 是上游 AI 模块的改名），别在自有目录里再抄一份。
- 上游是 `https://github.com/yudaocode/yudao-ui-admin-vue3.git` 的 `master`；新检出先 `git remote add upstream ...` 再 `git fetch upstream master`。2026-12-18 实测 `git merge-base HEAD upstream/master` 为 `09932226b`（当时即上游最新）。上游文件改动范围用 `git diff --stat upstream/master -- src/views/ai1` 等命令核对。
- 已被自有逻辑接入的上游文件，改它们要先确认这条链路：`src/store/modules/user.ts`（登录后调 `currentMenus` 做菜单投影）、`src/layout/components/TenantVisit/index.vue`（切租户后按可见 AI 菜单决定是否 reload）、`src/store/modules/permission.ts` 与 `src/utils/routerHelper.ts`（旧 AI 菜单树过滤）、`src/router/modules/remaining.ts`（`/m/workbench`、`/m/agent` 静态路由）。自有页面不得反向依赖 `src/views/ai1`，上游文件也不得 import 自有目录。

## ragflow 前端的现状

- `src/views/ragflow/`、`src/api/ragflow/` 与 `integrations/ragflow-editor/` 是本仓已跟踪的可选历史集成，不是另一个工程；默认 `build:prod` 不再执行其 editor ensure，只有 `build:prod:legacy` 执行。
- 后端 `ragflow-server` 只登记在 `../yudao-yuxi-cloud` 根 pom 的 `legacy-ai` profile 里：用 `mvn -Plegacy-ai -pl yudao-module-ragflow -am package` 构建，默认聚合构建不包含它。没有独立服务或未开启网关旧 AI 路由时，相关页面拿不到接口，这是部署边界。
- CI 见 `.github/workflows/ci.yml`（lint、ts:check、test），不覆盖构建；改动 `package.json` 构建链路后至少本地跑一次 `corepack pnpm build:prod`（旧 RAGFlow 画布用 `build:prod:legacy`）或说明没跑。

## 证据规则

- 命令与路径结论必须来自本仓文件；写不进文件的版本、registry、部署域名一律标注未验证，不要按芋道通用惯例补全。
- 菜单、权限、租户可见性改动没有单测能证明：必须用对应租户的真实账号登录后核对入口与按钮，源码通过不等于用户可见。
- 触碰上述两条构建链路时，记录使用的仓外检出路径与其 revision，以及是否真的跑过构建；没跑就写没跑。
- 可断言的逻辑（菜单投影、会话状态机）跟着现有 `tests/access/menu-access.test.mjs`、`tests/assistant/conversation.test.mjs` 的写法补一份 node:test；纯 UI 文案改动不必。
- 报告结论前重新读取文件与 `git status`，不要沿用会话早期的缓存判断——本仓有未跟踪目录正在变动。
