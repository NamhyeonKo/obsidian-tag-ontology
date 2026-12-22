<p align="center">
  <img src="https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/icon.png" alt="Tag Ontology" width="128" height="128">
</p>

# Tag Ontology

[![GitHub stars](https://img.shields.io/github/stars/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/stargazers)
[![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22tag-ontology%22%5D.downloads&label=downloads&logo=obsidian&color=7C3AED)](https://community.obsidian.md/plugins/tag-ontology)
[![Latest release](https://img.shields.io/github/v/release/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest)
[![Build](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml/badge.svg)](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](../../LICENSE)

[English](../../README.md) | [한국어](README.ko.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [Español](README.es.md) | **Français** | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [Русский](README.ru.md) | [Italiano](README.it.md)

**Reliez vos étiquettes comme vous reliez vos notes — sur ordinateur et mobile.**

## Pourquoi Tag Ontology ?

Au lieu de découper ou de réécrire vos notes, Tag Ontology n’indexe que la **carte** — étiquettes conceptuelles, alias, descriptions et hiérarchie `broader` / `related` — dans un simple dictionnaire JSON (`tow/tag-dictionary.json`), tout en laissant vos fichiers Markdown intacts. Comme l’index d’un livre, **vous** utilisez cette carte pour organiser et explorer visuellement votre coffre, et les **agents d’IA** peuvent parcourir exactement le même dictionnaire de manière déterministe. Lisez la [philosophie complète](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) (en anglais).

## Rôle dans l’écosystème

Ce module est le **client Obsidian** de l’écosystème Tag Ontology : il vous offre l’édition visuelle du dictionnaire et six vues graphiques interactives directement dans votre coffre sur **ordinateur et mobile (iOS / Android)**.

| Dépôt | Rôle |
| --- | --- |
| [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) | Bibliothèque cœur partagée, CLI et moteur graphique navigateur `@tag-ontology/ui` |
| **[`obsidian-tag-ontology`](https://github.com/tag-ontology/obsidian-tag-ontology)** *(ce dépôt)* | **Module Obsidian (ordinateur et mobile) pour la gestion des étiquettes et les graphes interactifs** |
| [`vscode-tag-ontology`](https://github.com/tag-ontology/vscode-tag-ontology) | Extension VS Code / Open VSX pour la documentation projet et les coffres Obsidian liés |
| [`tag-ontology-wiki`](https://github.com/tag-ontology/tag-ontology-wiki) | Compétences d’agent TOW pour Claude Code, Codex et Google Antigravity |

![Démonstration de Tag Ontology](https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/1.0.0/demo.gif)

## Fonctionnalités clés

- **Vues autonomes 2D, Arbre, Carte mentale, 3D et Explorateur :** Six modes interactifs dans un seul onglet grâce à [`@tag-ontology/ui`](https://www.npmjs.com/package/@tag-ontology/ui) — repliez/dépliez les branches d’étiquettes, cumulez le nombre de notes descendantes, mettez en avant l’étiquette active et faites un clic droit sur un mode pour ouvrir un onglet comparatif.
- **Ordinateur et mobile (iOS / Android) :** Fonctionne immédiatement indépendamment de la vue graphique native d’Obsidian, avec panoramique tactile, zoom par pincement, menus contextuels par appui long et superposition adaptative. Sur ordinateur, vous pouvez activer **Intégrer au graphe natif d’Obsidian** si vous préférez travailler dans le graphe intégré.
- **Barre latérale visuelle et vérification :** Ajoutez, modifiez, renommez ou supprimez des étiquettes (avec parents, enfants, liens associés, alias et facettes) sans éditer aucune note. Lancez **Vérifier le dictionnaire** pour repérer les étiquettes non enregistrées, inutilisées, non canoniques ou redondantes.
- **Réglages partagés et couleurs par profondeur :** Un seul panneau à 3 sections (**Filtres**, **Afficher**, **Forces**, avec réinitialisation `↺` par en-tête de section) partagé entre la 2D, les arbres et la 3D, ainsi que des palettes de profondeur personnalisables et des préréglages enregistrés.
- **11 langues et confidentialité native :** Interface traduite en direct dans 11 langues ; aucun appel réseau, aucune télémétrie, et vos notes Markdown ne sont jamais modifiées.

## Démarrage rapide

1. Ouvrez **Paramètres → Modules complémentaires → Parcourir**, recherchez **Tag Ontology**, installez-le et activez-le (ou installez-le depuis la [page du répertoire](https://community.obsidian.md/plugins/tag-ontology)).
2. Cliquez sur l’icône **Ouvrir Tag Ontology** dans le ruban (ou lancez **Tag Ontology: Ouvrir le graphique**) pour ouvrir le graphe autonome et le dictionnaire latéral.
3. Cliquez sur **`+`** dans la barre latérale pour enregistrer vos premières étiquettes, ou ouvrez [`examples/sample-vault`](../../examples/sample-vault) pour tester une ontologie prête à l’emploi de 12 étiquettes.

## Documentation

| Guide | Contenu |
| --- | --- |
| [Guide d’utilisation et fonctionnalités (en anglais)](../usage.md) | Édition latérale, les 6 modes graphiques, panneau de réglages partagé, commandes, options et dictionnaire |
| [Installation et mise à jour (en anglais)](../installation.md) | Modules complémentaires, versions bêta BRAT, installation manuelle et dépannage |
| [Guide de développement (en anglais)](../development.md) | Compilation, tests, déploiement local, émulation mobile et architecture |
| [Philosophie (en anglais)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) | Philosophie fondamentale « Un même index pour que les humains et l’IA trouvent le bon livre, pas un extrait » |
| [Contrat CLI et dictionnaire (en anglais)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md) | Schéma JSON complet, règles de validation et référence CLI `tag-ontology` |

## Support et licence

- **Bugs et idées :** [GitHub Issues](https://github.com/tag-ontology/obsidian-tag-ontology/issues) · [Contribuer](../../CONTRIBUTING.md)
- **Soutien :** Tag Ontology est gratuit et open source. S’il vous fait gagner du temps, vous pouvez [m’offrir un café](https://buymeacoffee.com/namhyunko).
- **Licence :** [Apache License 2.0](../../LICENSE) — Copyright (c) 2026 NamhyeonKo.
