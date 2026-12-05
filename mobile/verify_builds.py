"""Inspect uni-app build outputs for the Agent-only mobile distribution."""

import argparse
import json
from pathlib import Path


def verify(build):
    assert (build / "h5/index.html").is_file()
    assert (build / "app/app-service.js").stat().st_size > 0
    assert (build / "app/manifest.json").is_file()
    mini = build / "mp-weixin"
    config = json.loads((mini / "app.json").read_text())
    assert config["pages"][0] == "pages/index/index"
    assert {p["pagePath"] for p in config["tabBar"]["list"]} == {
        "pages/index/index",
        "pages/user/index",
    }
    packages = config.get("subPackages", config.get("subpackages", []))
    roots = [p["root"].strip("/") + "/" for p in packages]
    assert roots == ["pages-core/"], roots
    sizes = {"main": 0, **{name: 0 for name in roots}}
    for file in mini.rglob("*"):
        if file.is_file():
            rel = file.relative_to(mini).as_posix()
            group = next((name for name in roots if rel.startswith(name)), "main")
            sizes[group] += file.stat().st_size
    assert max(sizes.values()) <= 2 * 1024**2, sizes
    assert sum(sizes.values()) <= 20 * 1024**2, sizes
    return {
        "h5": "built",
        "app": "runtime resources built",
        "mp-weixin": "built",
        "tabs": config["pages"][:2],
        "raw_package_bytes": sizes,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("build", type=Path)
    args = parser.parse_args()
    print(json.dumps(verify(args.build), ensure_ascii=False, indent=2))
