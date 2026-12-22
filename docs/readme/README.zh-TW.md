<p align="center">
  <img src="https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/icon.png" alt="Tag Ontology" width="128" height="128">
</p>

# Tag Ontology

[![GitHub stars](https://img.shields.io/github/stars/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/stargazers)
[![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22tag-ontology%22%5D.downloads&label=downloads&logo=obsidian&color=7C3AED)](https://community.obsidian.md/plugins/tag-ontology)
[![Latest release](https://img.shields.io/github/v/release/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest)
[![Build](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml/badge.svg)](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](../../LICENSE)

[English](../../README.md) | [한국어](README.ko.md) | [简体中文](README.zh-CN.md) | **繁體中文** | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [Русский](README.ru.md) | [Italiano](README.it.md)

**像連結筆記一樣連結你的標籤 — 桌面版與行動版皆可使用。**

## 為什麼選擇 Tag Ontology？

Tag Ontology 不會切分或改寫筆記內容，而是僅將**知識地圖**——概念標籤、別名、說明以及 `broader` / `related` 階層關係——索引至純 JSON 字典（`tow/tag-dictionary.json`），讓你的 Markdown 檔案維持原貌。就像書本後的索引一樣，**你**可以用這張地圖視覺化整理與探索儲存庫，**AI 代理人**也能依循同一份字典進行決定性的導覽與檢索。深入閱讀完整[設計哲學](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md)（英文）。

## 在生態系中的角色

本外掛程式是 Tag Ontology 生態系的 **Obsidian 用戶端**，讓你在**桌面版與行動版（iOS / Android）**的儲存庫中直接進行視覺化字典編輯，並使用六種互動式圖譜檢視。

| 儲存庫 | 角色 |
| --- | --- |
| [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) | 共用核心函式庫、CLI 與 `@tag-ontology/ui` 瀏覽器圖譜引擎 |
| **[`obsidian-tag-ontology`](https://github.com/tag-ontology/obsidian-tag-ontology)** *（本儲存庫）* | **Obsidian 外掛程式（桌面版與行動版）— 儲存庫標籤管理與互動式圖譜** |
| [`vscode-tag-ontology`](https://github.com/tag-ontology/vscode-tag-ontology) | VS Code / Open VSX 擴充功能 — 支援專案文件與連結的 Obsidian 儲存庫 |
| [`tag-ontology-wiki`](https://github.com/tag-ontology/tag-ontology-wiki) | 適用於 Claude Code、Codex 與 Google Antigravity 的 TOW 代理人技能 |

![Tag Ontology 示範](https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/1.0.0/demo.gif)

## 核心功能

- **獨立 2D、樹狀圖、心智圖、3D 與瀏覽器檢視：** 採用 [`@tag-ontology/ui`](https://www.npmjs.com/package/@tag-ontology/ui) 引擎，在單一分頁內切換六種互動模式，支援折疊／展開標籤分支、彙總下層標籤筆記數量、聚焦目前標籤，以及右鍵開啟對照分頁。
- **桌面版與行動版（iOS / Android）：** 不依賴 Obsidian 原生關聯圖即可直接運作，提供觸控平移、雙指縮放、長按選單與響應式浮層。桌面版亦可依需求開啟**與 Obsidian 核心圖譜整合**選項。
- **視覺化字典側邊欄與字典檢查：** 無須編輯任何筆記檔案即可在側邊欄新增、編輯、重新命名或刪除標籤（包含父標籤、子標籤、關聯標籤、別名與面向）。執行**字典檢查**可找出未註冊、未使用、非標準別名或重複標籤。
- **共用圖譜設定面板與階層深度配色：** 2D、樹狀圖與 3D 共用同一組三區段齒輪設定面板（**過濾設定**、**外觀設定**、**強度設定**，各區段標題皆附 `↺` 重設按鈕），並支援自訂階層深度調色盤與已儲存的預設集。
- **11 種語言與完全本機隱私：** 支援 11 種介面語言即時切換；零網路請求、零遙測，絕不改動你的 Markdown 原文筆記。

## 快速開始

1. 開啟**設定 → 第三方外掛程式 → 瀏覽**，搜尋 **Tag Ontology** 並安裝啟用（或從[外掛程式目錄頁面](https://community.obsidian.md/plugins/tag-ontology)安裝）。
2. 點擊功能區的**開啟 Tag Ontology** 圖示（或執行 **Tag Ontology: 開啟關聯圖** 命令），開啟獨立圖譜與側邊欄字典。
3. 點擊側邊欄的 **`+`** 註冊你的第一批標籤，或開啟 [`examples/sample-vault`](../../examples/sample-vault) 立即體驗內建 12 個標籤的範例儲存庫。

## 詳細文件

| 指南 | 內容 |
| --- | --- |
| [使用與功能指南（英文）](../usage.md) | 側邊欄編輯、全部 6 種圖譜模式、共用設定面板、命令、外掛設定與字典概覽 |
| [安裝與更新指南（英文）](../installation.md) | 社群外掛程式、BRAT 測試版、手動安裝與疑難排解 |
| [開發指南（英文）](../development.md) | 本機建置、測試、儲存庫部署、行動裝置模擬與架構說明 |
| [設計哲學（英文）](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) | 核心哲學：「人與 AI 用同一份索引，找到該讀的書，而不是答案的碎片」 |
| [CLI 與字典規格（英文）](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md) | 完整 JSON Schema、驗證規則與 `tag-ontology` CLI 參考 |

## 支援與授權

- **問題回報與建議：** [GitHub Issues](https://github.com/tag-ontology/obsidian-tag-ontology/issues) · [貢獻指南](../../CONTRIBUTING.md)
- **贊助支持：** Tag Ontology 為免費開源軟體。如果它為你節省了寶貴時間，歡迎[請我喝杯咖啡](https://buymeacoffee.com/namhyunko)。
- **授權條款：** [Apache License 2.0](../../LICENSE) — Copyright (c) 2026 NamhyeonKo.
