<p align="center">
  <img src="https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/icon.png" alt="Tag Ontology" width="128" height="128">
</p>

# Tag Ontology

[![GitHub stars](https://img.shields.io/github/stars/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/stargazers)
[![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22tag-ontology%22%5D.downloads&label=downloads&logo=obsidian&color=7C3AED)](https://community.obsidian.md/plugins/tag-ontology)
[![Latest release](https://img.shields.io/github/v/release/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest)
[![Build](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml/badge.svg)](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](../../LICENSE)

[English](../../README.md) | [한국어](README.ko.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | **Deutsch** | [Português (Brasil)](README.pt-BR.md) | [Русский](README.ru.md) | [Italiano](README.it.md)

**Verknüpfe deine Tags genauso wie deine Notizen — auf Desktop und Mobilgeräten.**

## Warum Tag Ontology?

Anstatt Notizen zu zerlegen oder umzuschreiben, indexiert Tag Ontology nur die **Karte** — Konzept-Tags, Aliase, Beschreibungen und ihre `broader`- / `related`-Hierarchie — in einem einfachen JSON-Wörterbuch (`tow/tag-dictionary.json`), während deine Markdown-Dateien völlig unangetastet bleiben. Wie beim Stichwortverzeichnis eines Fachbuchs nutzt **du** diese Karte, um deinen Vault visuell zu ordnen und zu erkunden, und **KI-Agenten** navigieren deterministisch über exakt dasselbe Wörterbuch. Lies die vollständige [Philosophie](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) (Englisch).

## Rolle im Ökosystem

Dieses Plugin ist der **Obsidian-Client** im Tag-Ontology-Ökosystem und bietet dir visuelle Wörterbuchbearbeitung sowie sechs interaktive Graph-Ansichten direkt in deinem Vault — auf **Desktop und Mobilgeräten (iOS / Android)**.

| Repository | Rolle |
| --- | --- |
| [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) | Gemeinsame Kernbibliothek, CLI und `@tag-ontology/ui`-Browser-Graph-Engine |
| **[`obsidian-tag-ontology`](https://github.com/tag-ontology/obsidian-tag-ontology)** *(dieses Repo)* | **Obsidian-Plugin (Desktop & Mobil) für Tag-Verwaltung und interaktive Graphen** |
| [`vscode-tag-ontology`](https://github.com/tag-ontology/vscode-tag-ontology) | VS-Code- / Open-VSX-Erweiterung für Projektdokumentation und verknüpfte Obsidian-Vaults |
| [`tag-ontology-wiki`](https://github.com/tag-ontology/tag-ontology-wiki) | TOW-Agenten-Skills für Claude Code, Codex und Google Antigravity |

![Tag Ontology Demo](https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/1.0.0/demo.gif)

## Kernfunktionen

- **Eigenständige 2D-, Baum-, Mindmap-, 3D- & Explorer-Ansichten:** Sechs interaktive Modi in einem Tab auf Basis von [`@tag-ontology/ui`](https://www.npmjs.com/package/@tag-ontology/ui) — Tag-Zweige ein- und ausklappen, untergeordnete Notizzahlen aufsummieren, den aktiven Tag fokussieren und per Rechtsklick auf einen Modus einen Vergleichs-Tab öffnen.
- **Desktop & Mobil (iOS / Android):** Läuft sofort unabhängig von Obsidians Kern-Graph-Ansicht mit Touch-Verschiebung, Pinch-Zoom, Kontextmenüs per langem Drücken und responsivem Overlay. Auf dem Desktop kannst du optional **In den Obsidian-Kern-Graphen integrieren** aktivieren.
- **Visuelle Wörterbuch-Seitenleiste & Prüfung:** Tags (samt Eltern-, Kind-, verwandten Tags, Aliasen und Facetten) hinzufügen, bearbeiten, umbenennen oder löschen, ohne eine einzige Notizdatei anzufassen. Mit **Wörterbuch prüfen** findest du nicht registrierte, ungenutzte, nicht-kanonische oder redundante Tags.
- **Gemeinsame Graph-Einstellungen & Tiefenfarben:** Ein gemeinsames Zahnrad-Panel mit drei Bereichen (**Filter**, **Anzeige**, **Kräfte** samt `↺`-Zurücksetzen je Bereich) für 2D, Bäume und 3D sowie anpassbare Hierarchie-Farbpaletten und gespeicherte Presets.
- **11 Sprachen & Datenschutz ab Werk:** Live-Lokalisierung in 11 Sprachen; keine Netzwerkaufrufe, keine Telemetrie, und deine Markdown-Notizen werden niemals verändert.

## Schnellstart

1. Öffne **Einstellungen → Community-Plugins → Durchsuchen**, suche nach **Tag Ontology**, installiere und aktiviere es (oder installiere es über die [Plugin-Seite](https://community.obsidian.md/plugins/tag-ontology)).
2. Klicke auf das Ribbon-Symbol **Tag Ontology öffnen** (oder führe **Tag Ontology: Graph öffnen** aus), um den eigenständigen Graphen und das Wörterbuch in der Seitenleiste zu öffnen.
3. Klicke in der Seitenleiste auf **`+`**, um deine ersten Tags anzulegen — oder öffne [`examples/sample-vault`](../../examples/sample-vault) für eine fertige Beispiel-Ontologie mit 12 Tags.

## Dokumentation

| Anleitung | Inhalt |
| --- | --- |
| [Nutzungs- & Funktionshandbuch (Englisch)](../usage.md) | Seitenleisten-Bearbeitung, alle 6 Graph-Modi, gemeinsames Einstellungs-Panel, Befehle, Plugin-Optionen & Wörterbuch |
| [Installation & Updates (Englisch)](../installation.md) | Community-Plugins, BRAT-Beta-Versionen, manuelle Installation und Fehlerbehebung |
| [Entwicklerhandbuch (Englisch)](../development.md) | Build, Tests, lokales Vault-Deployment, Mobile-Emulation und Architektur |
| [Philosophie (Englisch)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) | Grundprinzip „Ein Index, mit dem Menschen und KI das richtige Buch finden, nicht nur einen Textschnipsel“ |
| [CLI- & Wörterbuch-Spezifikation (Englisch)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md) | Vollständiges JSON-Schema, Validierungsregeln und `tag-ontology`-CLI-Referenz |

## Support & Lizenz

- **Fehler & Ideen:** [GitHub Issues](https://github.com/tag-ontology/obsidian-tag-ontology/issues) · [Mitwirken](../../CONTRIBUTING.md)
- **Unterstützung:** Tag Ontology ist kostenlos und Open Source. Wenn es dir Zeit spart, kannst du mir gerne [einen Kaffee ausgeben](https://buymeacoffee.com/namhyunko).
- **Lizenz:** [Apache License 2.0](../../LICENSE) — Copyright (c) 2026 NamhyeonKo.
