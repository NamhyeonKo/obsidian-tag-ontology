<p align="center">
  <img src="https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/icon.png" alt="Tag Ontology" width="128" height="128">
</p>

# Tag Ontology

[![GitHub stars](https://img.shields.io/github/stars/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/stargazers)
[![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22tag-ontology%22%5D.downloads&label=downloads&logo=obsidian&color=7C3AED)](https://community.obsidian.md/plugins/tag-ontology)
[![Latest release](https://img.shields.io/github/v/release/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest)
[![Build](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml/badge.svg)](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](../../LICENSE)

[English](../../README.md) | [한국어](README.ko.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | **日本語** | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [Русский](README.ru.md) | [Italiano](README.it.md)

**ノートをつなぐように、タグもつなごう — デスクトップでもモバイルでも。**

## なぜ Tag Ontology なのか？

Tag Ontology はノートをチャンク分割したり書き換えたりせず、**地図（コンセプトタグ、エイリアス、説明、`broader` / `related` 階層）**だけをプレーンな JSON 辞書（`tow/tag-dictionary.json`）にインデックスし、Markdown ファイルには一切手を加えません。本の巻末索引のように、**あなた**はこの地図で保管庫を視覚的に整理・探索でき、**AI エージェント**も同じ辞書を決定論的にたどることができます。詳しくは[設計哲学](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md)（英語）をご覧ください。

## エコシステムにおける役割

このプラグインは Tag Ontology エコシステムの **Obsidian クライアント**であり、**デスクトップおよびモバイル（iOS / Android）**の保管庫内で視覚的な辞書編集と 6 種類のインタラクティブグラフビューを提供します。

| リポジトリ | 役割 |
| --- | --- |
| [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) | 共有コアライブラリ、CLI、`@tag-ontology/ui` ブラウザグラフエンジン |
| **[`obsidian-tag-ontology`](https://github.com/tag-ontology/obsidian-tag-ontology)** *（本リポジトリ）* | **Obsidian プラグイン（デスクトップ・モバイル）— 保管庫のタグ管理とインタラクティブグラフ** |
| [`vscode-tag-ontology`](https://github.com/tag-ontology/vscode-tag-ontology) | VS Code / Open VSX 拡張機能 — プロジェクト文書と連携した Obsidian 保管庫向け |
| [`tag-ontology-wiki`](https://github.com/tag-ontology/tag-ontology-wiki) | Claude Code・Codex・Google Antigravity 向け TOW エージェントスキル |

![Tag Ontology デモ](https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/1.0.0/demo.gif)

## 主な機能

- **独立した 2D・ツリー・マインドマップ・3D・エクスプローラービュー：** [`@tag-ontology/ui`](https://www.npmjs.com/package/@tag-ontology/ui) を搭載した 6 つのインタラクティブモードを 1 つのタブで切り替え可能。タグ枝の折りたたみ／展開、下位タグを含むノート数の集計、選択中タグへのフォーカス、右クリックでの比較タブ表示に対応しています。
- **デスクトップ＆モバイル（iOS / Android）対応：** Obsidian コアのグラフビューに依存せずそのまま動作し、タッチパン、ピンチズーム、長押しコンテキストメニュー、レスポンシブオーバーレイを備えています。デスクトップでは必要に応じて **Obsidianコアグラフと連携** も有効にできます。
- **視覚的な辞書サイドバー＆辞書チェック：** ノートファイルを一切編集せずに、サイドバーからタグ（親・子・関連タグ・エイリアス・ファセット）を追加・編集・名前変更・削除できます。**辞書チェック**を実行すると、未登録・未使用・非正規エイリアス・重複タグを検出します。
- **共有グラフ設定パネル＆階層深度カラー：** 2D・ツリー・3D で共通の 3 セクション歯車パネル（**フィルタ**・**表示**・**力の強さ**、各セクション見出しに `↺` リセット付き）を備え、階層の深さに応じたカラーパレットやプリセット保存にも対応します。
- **11 言語対応＆プライバシー重視のローカル設計：** 11 言語のリアルタイム切り替えに対応。外部通信やテレメトリーは一切なく、Markdown ノートも変更されません。

## クイックスタート

1. **設定 → コミュニティプラグイン → 閲覧** から **Tag Ontology** を検索してインストール・有効化します（[プラグインページ](https://community.obsidian.md/plugins/tag-ontology)からも確認できます）。
2. リボンの **Tag Ontology を開く** アイコンをクリックするか、**Tag Ontology: グラフを開く** コマンドを実行して、独立グラフとサイドバー辞書を開きます。
3. サイドバーの **`+`** から最初のタグを登録するか、[`examples/sample-vault`](../../examples/sample-vault) を開いて 12 個のタグで構成されたサンプルをお試しください。

## ドキュメント

| ガイド | 内容 |
| --- | --- |
| [使い方・機能ガイド（英語）](../usage.md) | サイドバー編集、全 6 種類のグラフモード、共有設定パネル、コマンド、プラグイン設定、辞書概要 |
| [インストールと更新（英語）](../installation.md) | コミュニティプラグイン、BRAT ベータ版、手動インストール、トラブルシューティング |
| [開発ガイド（英語）](../development.md) | ビルド、テスト、ローカル保管庫へのデプロイ、モバイルエミュレーション、アーキテクチャ |
| [設計哲学（英語）](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) | コア哲学：「人と AI が同じ索引を使い、答えの断片ではなく読むべき本を見つける」 |
| [CLI・辞書仕様（英語）](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md) | 完全な JSON スキーマ、検証ルール、`tag-ontology` CLI リファレンス |

## サポートとライセンス

- **バグ報告・アイデア：** [GitHub Issues](https://github.com/tag-ontology/obsidian-tag-ontology/issues) · [コントリビュートガイド](../../CONTRIBUTING.md)
- **支援：** Tag Ontology は無料のオープンソースソフトウェアです。日々の作業に役立ったら、[コーヒーを一杯おごる](https://buymeacoffee.com/namhyunko)ことで応援できます。
- **ライセンス：** [Apache License 2.0](../../LICENSE) — Copyright (c) 2026 NamhyeonKo.
