<p align="center">
  <img src="https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/icon.png" alt="Tag Ontology" width="128" height="128">
</p>

# Tag Ontology

[![GitHub stars](https://img.shields.io/github/stars/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/stargazers)
[![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22tag-ontology%22%5D.downloads&label=downloads&logo=obsidian&color=7C3AED)](https://community.obsidian.md/plugins/tag-ontology)
[![Latest release](https://img.shields.io/github/v/release/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest)
[![Build](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml/badge.svg)](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](../../LICENSE)

[English](../../README.md) | [한국어](README.ko.md) | **简体中文** | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [Русский](README.ru.md) | [Italiano](README.it.md)

**像链接笔记一样链接你的标签 — 桌面端与移动端皆可使用。**

## 为什么选择 Tag Ontology？

Tag Ontology 不对笔记进行分块或重写，而是仅将**知识地图**——概念标签、别名、描述以及 `broader` / `related` 层级关系——索引到一个纯 JSON 字典（`tow/tag-dictionary.json`）中，同时完全保留原始 Markdown 文件不动。就像书本后的索引目录一样，**你**可以用这张地图直观地整理和探索仓库，**AI 智能体**也能以确定性的方式沿同一份字典进行检索。阅读完整[设计哲学](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md)（英文）。

## 在生态系统中的定位

本插件是 Tag Ontology 生态的 **Obsidian 客户端**，让你在**桌面端与移动端（iOS / Android）**的仓库内直接完成可视化字典编辑，并使用六种交互式图谱视图。

| 仓库 | 定位 |
| --- | --- |
| [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) | 共享核心库、CLI 与 `@tag-ontology/ui` 浏览器图谱引擎 |
| **[`obsidian-tag-ontology`](https://github.com/tag-ontology/obsidian-tag-ontology)** *（本仓库）* | **Obsidian 插件（桌面端与移动端）— 仓库标签管理与交互式图谱** |
| [`vscode-tag-ontology`](https://github.com/tag-ontology/vscode-tag-ontology) | VS Code / Open VSX 扩展 — 支持项目文档与关联的 Obsidian 仓库 |
| [`tag-ontology-wiki`](https://github.com/tag-ontology/tag-ontology-wiki) | 面向 Claude Code、Codex 与 Google Antigravity 的 TOW 智能体技能 |

![Tag Ontology 演示](https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/1.0.0/demo.gif)

## 核心功能

- **独立 2D、树状图、思维导图、3D 与浏览器视图：** 基于 [`@tag-ontology/ui`](https://www.npmjs.com/package/@tag-ontology/ui) 的六种交互模式可在同一标签页内切换，支持折叠/展开标签分支、汇总下级标签笔记数量、高亮聚焦当前标签，以及右键打开对比标签页。
- **桌面端与移动端（iOS / Android）：** 无需依赖 Obsidian 原生关系图谱即可开箱即用，支持触摸平移、双指缩放、长按上下文菜单与响应式浮层。桌面端如需使用原生视图，也可启用**与 Obsidian 核心图谱集成**选项。
- **可视化字典侧边栏与字典检查：** 无需修改任何笔记文件即可在侧边栏添加、编辑、重命名或删除标签（包含父级、子级、关联标签、别名和分面）。运行**字典检查**可快速发现未注册、未使用、非规范别名或冗余标签。
- **统一图谱设置与层级深度配色：** 2D、树状图与 3D 共享一个包含三部分的齿轮设置面板（**筛选**、**外观**、**力度**，每节标题均带 `↺` 重置按钮），并支持自定义层级深度调色板与已保存预设。
- **11 种语言与本地隐私保护：** 支持 11 种语言实时切换；零网络请求、零遥测，永不修改你的 Markdown 原文笔记。

## 快速上手

1. 打开**设置 → 第三方插件 → 浏览**，搜索 **Tag Ontology** 并安装启用（或前往[插件目录页](https://community.obsidian.md/plugins/tag-ontology)安装）。
2. 点击功能区中的**打开 Tag Ontology** 图标（或运行 **Tag Ontology: 打开图谱** 命令），打开独立图谱与侧边栏字典。
3. 点击侧边栏中的 **`+`** 注册你的首批标签，或打开 [`examples/sample-vault`](../../examples/sample-vault) 立即体验包含 12 个标签的示例库。

## 详细文档

| 指南 | 内容 |
| --- | --- |
| [使用与功能指南（英文）](../usage.md) | 侧边栏编辑、全部 6 种图谱模式、统一设置面板、命令、插件设置与字典概览 |
| [安装与更新指南（英文）](../installation.md) | 社区插件市场、BRAT 测试版、手动安装与常见问题排查 |
| [开发指南（英文）](../development.md) | 本地构建、测试、仓库部署、移动端模拟与架构说明 |
| [设计哲学（英文）](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) | 核心理念：“人与 AI 用同一份索引，找到该读的书，而不是答案的碎片” |
| [CLI 与字典规范（英文）](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md) | 完整 JSON Schema、校验规则与 `tag-ontology` CLI 参考 |

## 支持与许可

- **问题反馈与建议：** [GitHub Issues](https://github.com/tag-ontology/obsidian-tag-ontology/issues) · [贡献指南](../../CONTRIBUTING.md)
- **赞助支持：** Tag Ontology 完全免费且开源。如果它为你节省了时间，欢迎[请我喝杯咖啡](https://buymeacoffee.com/namhyunko)。
- **开源许可：** [Apache License 2.0](../../LICENSE) — Copyright (c) 2026 NamhyeonKo.
