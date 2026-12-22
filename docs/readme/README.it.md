<p align="center">
  <img src="https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/icon.png" alt="Tag Ontology" width="128" height="128">
</p>

# Tag Ontology

[![GitHub stars](https://img.shields.io/github/stars/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/stargazers)
[![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22tag-ontology%22%5D.downloads&label=downloads&logo=obsidian&color=7C3AED)](https://community.obsidian.md/plugins/tag-ontology)
[![Latest release](https://img.shields.io/github/v/release/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest)
[![Build](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml/badge.svg)](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](../../LICENSE)

[English](../../README.md) | [한국어](README.ko.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [Русский](README.ru.md) | **Italiano**

**Collega i tuoi tag come colleghi le note — su desktop e mobile.**

## Perché Tag Ontology?

Invece di suddividere o riscrivere le note, Tag Ontology indicizza solo la **mappa** — tag concettuali, alias, descrizioni e gerarchia `broader` / `related` — in un semplice dizionario JSON (`tow/tag-dictionary.json`), lasciando intatti i tuoi file Markdown. Come l’indice analitico di un libro, **tu** usi questa mappa per organizzare ed esplorare visivamente il tuo vault, mentre gli **agenti IA** possono navigare lo stesso dizionario in modo deterministico. Leggi la [filosofia completa](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) (in inglese).

## Ruolo nell’ecosistema

Questo plugin è il **client Obsidian** dell’ecosistema Tag Ontology e offre modifica visiva del dizionario e sei viste a grafo interattive direttamente nel tuo vault su **desktop e mobile (iOS / Android)**.

| Repository | Ruolo |
| --- | --- |
| [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) | Libreria core condivisa, CLI e motore grafico browser `@tag-ontology/ui` |
| **[`obsidian-tag-ontology`](https://github.com/tag-ontology/obsidian-tag-ontology)** *(questo repo)* | **Plugin Obsidian (desktop e mobile) per gestione dei tag del vault e grafi interattivi** |
| [`vscode-tag-ontology`](https://github.com/tag-ontology/vscode-tag-ontology) | Estensione VS Code / Open VSX per documenti di progetto e vault Obsidian collegati |
| [`tag-ontology-wiki`](https://github.com/tag-ontology/tag-ontology-wiki) | Skill per agenti TOW per Claude Code, Codex e Google Antigravity |

![Demo di Tag Ontology](https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/1.0.0/demo.gif)

## Funzionalità principali

- **Viste indipendenti 2D, Albero, Mappa mentale, 3D ed Esplora:** Sei modalità interattive in un’unica scheda basate su [`@tag-ontology/ui`](https://www.npmjs.com/package/@tag-ontology/ui) — comprimi/espandi i rami dei tag, aggrega il conteggio delle note discendenti, metti a fuoco il tag attivo e fai clic destro su qualsiasi modalità per aprire una scheda di confronto.
- **Desktop e mobile (iOS / Android):** Funziona subito in modo indipendente dal grafo nativo di Obsidian con panoramica touch, pinch-to-zoom, menu contestuali a pressione prolungata e overlay adattivo. Su desktop puoi anche attivare **Integra nel grafo nativo di Obsidian** se preferisci lavorare nel grafo integrato.
- **Barra laterale visiva del dizionario e controllo:** Aggiungi, modifica, rinomina o elimina tag (con genitori, figli, tag correlati, alias e sfaccettature) senza modificare alcun file di nota. Esegui **Controllo dizionario** per individuare tag non registrati, inutilizzati, non canonici o ridondanti.
- **Impostazioni condivise del grafo e colori per profondità:** Un unico pannello con ingranaggio a 3 sezioni (**Filtri**, **Aspetto**, **Forze**, con ripristino `↺` nell’intestazione di ogni sezione) condiviso tra 2D, alberi e 3D, più palette personalizzabili per profondità gerarchica e preset salvati.
- **11 lingue e privacy nativa:** Interfaccia localizzata dal vivo in 11 lingue; zero richieste di rete, zero telemetria e le tue note Markdown non vengono mai modificate.

## Avvio rapido

1. Apri **Impostazioni → Plugin della community → Esplora**, cerca **Tag Ontology**, installalo e abilitalo (oppure installalo dalla [pagina della directory](https://community.obsidian.md/plugins/tag-ontology)).
2. Fai clic sull’icona **Apri Tag Ontology** nella barra laterale (o esegui **Tag Ontology: Apri grafo**) per aprire il grafo indipendente e il dizionario nella barra laterale.
3. Fai clic su **`+`** nella barra laterale per registrare i tuoi primi tag — oppure apri [`examples/sample-vault`](../../examples/sample-vault) per provare un’ontologia pronta con 12 tag.

## Documentazione

| Guida | Contenuto |
| --- | --- |
| [Guida all’uso e funzionalità (in inglese)](../usage.md) | Modifica dalla barra laterale, tutte e 6 le modalità grafo, pannello impostazioni condiviso, comandi, opzioni e dizionario |
| [Installazione e aggiornamento (in inglese)](../installation.md) | Plugin della community, versioni beta BRAT, installazione manuale e risoluzione problemi |
| [Guida allo sviluppo (in inglese)](../development.md) | Compilazione, test, deploy su vault locale, emulazione mobile e architettura |
| [Filosofia (in inglese)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) | Principio chiave «Un unico indice con cui persone e IA trovano il libro giusto, non un frammento» |
| [Specifiche CLI e dizionario (in inglese)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md) | Schema JSON completo, regole di convalida e riferimento CLI `tag-ontology` |

## Supporto e licenza

- **Segnalazioni e idee:** [GitHub Issues](https://github.com/tag-ontology/obsidian-tag-ontology/issues) · [Contribuire](../../CONTRIBUTING.md)
- **Supporto:** Tag Ontology è gratuito e open source. Se ti fa risparmiare tempo, puoi [offrirmi un caffè](https://buymeacoffee.com/namhyunko).
- **Licenza:** [Apache License 2.0](../../LICENSE) — Copyright (c) 2026 NamhyeonKo.
