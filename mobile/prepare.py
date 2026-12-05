"""Prepare a pinned Yudao mobile application in a new directory, preserving upstream licenses."""

import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent


def replace_once(path, old, new):
    text = path.read_text()
    if text.count(old) != 1:
        raise ValueError(f"Upstream integration point changed: {path.name}")
    path.write_text(text.replace(old, new))


def employee(app):
    # The generated app contains only the assistant and account tabs, plus Yudao sign-in and user basics.
    pages = app / "src/pages"
    shutil.rmtree(pages)
    (pages / "index").mkdir(parents=True)
    (pages / "user").mkdir()
    shutil.copy2(HERE / "employee/pages-agent/index.vue", pages / "index/index.vue")
    shutil.copy2(HERE / "employee/profile.vue", pages / "user/index.vue")
    http = app / "src/http"
    shutil.copy2(HERE.parent / "src/api/ai-platform/assistant/conversation.ts", http / "conversation.ts")
    shutil.copy2(HERE / "employee/observe.ts", http / "assistant-stream.ts")
    shutil.copy2(HERE / "employee/mobile-app.ts", http / "mobile-app.ts")
    for kind in ("agreement", "privacy"):
        legal = app / f"src/pages-core/user/settings/{kind}/index.vue"
        replace_once(legal, '<view class="p-32rpx">', """<view v-if="state === 'loading'" class="p-32rpx">正在读取协议…</view>
    <view v-else-if="state === 'error'" class="p-32rpx"><button @click="load">重新读取协议</button></view>
    <text v-else-if="body" selectable class="block p-32rpx" style="white-space:pre-wrap">{{ body }}</text>
    <view v-else class="p-32rpx">""")
        replace_once(legal, "definePage({", f"""const {{ body, state, load }} = usePublishedLegal('{kind}')
definePage({{
  excludeLoginPath: true,""")
        replace_once(legal, '<script lang="ts" setup>', '<script lang="ts" setup>\nimport { usePublishedLegal } from \'@/http/mobile-app\'')
    app_vue = app / "src/App.vue"
    replace_once(app_vue, "onLaunch((options) => {", """// #ifdef MP-WEIXIN
import registerUpdate from '@/utils/updateManager.wx'
// #endif
onLaunch((options) => {
  // #ifdef MP-WEIXIN
  registerUpdate()
  // #endif""")
    sse = http / "sse.ts"
    replace_once(sse, "function createSseParser<T>", "export function createSseParser<T>")
    replace_once(sse, "// #ifdef MP-WEIXIN\nimport { AbortController", "// #ifdef MP-WEIXIN || APP-PLUS\nimport { AbortController")
    replace_once(sse, "// #ifdef MP-WEIXIN\n  controller", "// #ifdef MP-WEIXIN || APP-PLUS\n  controller")
    replace_once(sse, "// #ifndef MP-WEIXIN\n  controller", "// #ifndef MP-WEIXIN || APP-PLUS\n  controller")
    for path in (app / "src").glob("pages-*"):
        if path.name != "pages-core":
            shutil.rmtree(path)
    import re

    vite = app / "vite.config.ts"
    text = vite.read_text()
    text, n = re.subn(
        r"subPackages: \[.*?\n        \],",
        "subPackages: ['src/pages-core'],",
        text,
        flags=re.S,
    )
    if n != 1:
        raise ValueError("Unexpected upstream subpackage configuration")
    anchor = "      if (name.match(/^Yd[A-Z]/)) {"
    if text.count(anchor) != 1:
        raise ValueError("Unexpected component resolver")
    text = text.replace(
        anchor,
        """      if (/^Wd[A-Z]/.test(name)) {
        const component = kebabCase(name)
        return { name: 'default', from: `@wot-ui/ui/components/${component}/${component}.vue` }
      }
"""
        + anchor,
    )
    vite.write_text(text.replace("  console.log('环境变量 env -> ', env)", ""))
    tab = app / "src/tabbar/config.ts"
    text = tab.read_text()
    items = """[
  {text:'助手',pagePath:'pages/index/index',iconType:'unocss',icon:'i-carbon-chat'},
  {text:'我的',pagePath:'pages/user/index',iconType:'unocss',icon:'i-carbon-user-avatar'},
]"""
    text, n = re.subn(
        r"(export const customTabbarList: CustomTabBarItem\[\] = )\[.*?\n\]",
        lambda m: m[1] + items,
        text,
        flags=re.S,
    )
    if n != 1:
        raise ValueError("Unexpected upstream tab configuration")
    tab.write_text(text)
    pkg = app / "package.json"
    spec = json.loads(pkg.read_text())
    spec["name"] = "yudao-yuxi-mobile-agent"
    spec["scripts"]["prepare"] = "node ./scripts/create-base-files.js"
    pkg.write_text(json.dumps(spec, ensure_ascii=False, indent=2) + "\n")
    config = app / "env/.env"
    defaults = {
        "VITE_APP_TITLE": "'企业助手'",
        "VITE_UNI_APPID": "''",
        "VITE_WX_APPID": "''",
        "VITE_SERVER_BASEURL": "'http://127.0.0.1:18940/admin-api'",
        "VITE_UPLOAD_BASEURL": "'http://127.0.0.1:18940/admin-api'",
    }
    config.write_text(
        "\n".join(
            k + " = " + defaults[k] if k in defaults else line
            for line in config.read_text().splitlines()
            for k in [line.split("=", 1)[0].strip()]
        )
        + "\n"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument(
        "--source",
        type=Path,
        help="Optional existing Git object source, still checked against the pinned revision",
    )
    args = parser.parse_args()
    dest = args.destination.resolve()
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists():
        raise SystemExit("Choose a new destination. Existing sources are preserved.")
    pin = json.loads((HERE / "sources.json").read_text())["employee"]
    with TemporaryDirectory(dir=dest.parent) as t:
        app = Path(t) / "application"
        app.mkdir()

        def git(*cmd):
            return subprocess.check_output(
                ["git", "-C", str(app), *cmd], text=True
            ).strip()

        git("init", "--quiet")
        git(
            "fetch",
            "--quiet",
            "--no-tags",
            "--depth=1",
            args.source.resolve().as_uri() if args.source else pin["url"],
            pin["revision"],
        )
        git("checkout", "--quiet", "--detach", "FETCH_HEAD")
        if git("rev-parse", "HEAD") != pin["revision"]:
            raise ValueError("Mobile source revision mismatch")
        shutil.rmtree(app / ".git")
        employee(app)
        (app / "UPSTREAM.json").write_text(json.dumps(pin, indent=2) + "\n")
        os.rename(app, dest)
    print("Agent mobile", pin["revision"], dest)


if __name__ == "__main__":
    main()
