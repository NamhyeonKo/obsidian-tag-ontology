<p align="center">
  <img src="https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/icon.png" alt="Tag Ontology" width="128" height="128">
</p>

# Tag Ontology

[![GitHub stars](https://img.shields.io/github/stars/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/stargazers)
[![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22tag-ontology%22%5D.downloads&label=downloads&logo=obsidian&color=7C3AED)](https://community.obsidian.md/plugins/tag-ontology)
[![Latest release](https://img.shields.io/github/v/release/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest)
[![Build](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml/badge.svg)](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](../../LICENSE)

[English](../../README.md) | [한국어](README.ko.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | **Português (Brasil)** | [Русский](README.ru.md) | [Italiano](README.it.md)

**Conecte suas tags do mesmo jeito que você conecta notas — no desktop e no celular.**

## Por que usar o Tag Ontology?

Em vez de fatiar ou reescrever suas notas, o Tag Ontology indexa apenas o **mapa** — tags conceituais, aliases, descrições e sua hierarquia `broader` / `related` — em um dicionário JSON simples (`tow/tag-dictionary.json`), mantendo seus arquivos Markdown intactos. Como o índice remissivo de um livro, **você** usa esse mapa para organizar e explorar visualmente seu cofre, e **agentes de IA** navegam pelo mesmo dicionário de forma determinística. Leia a [filosofia completa](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) (em inglês).

## Papel no ecossistema

Este plugin é o **cliente Obsidian** do ecossistema Tag Ontology, trazendo edição visual do dicionário e seis visualizações interativas de grafo diretamente para dentro do seu cofre no **desktop e no celular (iOS / Android)**.

| Repositório | Papel |
| --- | --- |
| [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) | Biblioteca principal compartilhada, CLI e motor de grafo web `@tag-ontology/ui` |
| **[`obsidian-tag-ontology`](https://github.com/tag-ontology/obsidian-tag-ontology)** *(este repo)* | **Plugin do Obsidian (desktop e celular) para gestão de tags do cofre e grafos interativos** |
| [`vscode-tag-ontology`](https://github.com/tag-ontology/vscode-tag-ontology) | Extensão para VS Code / Open VSX para documentos de projeto e cofres Obsidian conectados |
| [`tag-ontology-wiki`](https://github.com/tag-ontology/tag-ontology-wiki) | Skills de agente TOW para Claude Code, Codex e Google Antigravity |

![Demonstração do Tag Ontology](https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/1.0.0/demo.gif)

## Recursos principais

- **Visualizações independentes em 2D, Árvore, Mapa mental, 3D e Explorador:** Seis modos interativos em uma única aba com [`@tag-ontology/ui`](https://www.npmjs.com/package/@tag-ontology/ui) — recolha ou expanda ramos de tags, some a contagem de notas descendentes, foque na tag ativa e clique com o botão direito em qualquer modo para abrir uma aba de comparação.
- **Desktop e celular (iOS / Android):** Funciona de imediato de forma independente da visualização de grafo nativa do Obsidian, com arraste por toque, zoom por pinça, menus de contexto por toque longo e sobreposição responsiva. No desktop, você também pode ativar **Integrar ao grafo nativo do Obsidian** se preferir o grafo integrado.
- **Barra lateral visual do dicionário e verificação:** Adicione, edite, renomeie ou exclua tags (com tags pai, filhas, relacionadas, aliases e facetas) sem editar nenhum arquivo de nota. Execute **Verificar dicionário** para identificar tags não registradas, sem uso, não canônicas ou redundantes.
- **Configurações compartilhadas de grafo e cores por profundidade:** Um painel único de engrenagem com 3 seções (**Filtros**, **Tela**, **Forças**, com botões `↺` para redefinir cada seção) compartilhado entre 2D, árvores e 3D, além de paletas personalizáveis por profundidade da hierarquia e predefinições salvas.
- **11 idiomas e privacidade por padrão:** Interface localizada ao vivo em 11 idiomas; zero chamadas de rede, zero telemetria, e suas notas Markdown nunca são modificadas.

## Início rápido

1. Abra **Configurações → Plugins da comunidade → Navegar**, pesquise por **Tag Ontology**, instale e ative-o (ou instale pela [página do diretório](https://community.obsidian.md/plugins/tag-ontology)).
2. Clique no ícone **Abrir Tag Ontology** na faixa lateral (ou execute **Tag Ontology: Abrir grafo**) para abrir o grafo independente e o dicionário na barra lateral.
3. Clique em **`+`** na barra lateral para registrar suas primeiras tags — ou abra [`examples/sample-vault`](../../examples/sample-vault) para testar uma ontologia pronta com 12 tags.

## Documentação

| Guia | Conteúdo |
| --- | --- |
| [Guia de uso e recursos (em inglês)](../usage.md) | Edição na barra lateral, todos os 6 modos de grafo, painel de ajustes compartilhado, comandos, opções e dicionário |
| [Instalação e atualização (em inglês)](../installation.md) | Plugins da comunidade, versões beta via BRAT, instalação manual e solução de problemas |
| [Guia de desenvolvimento (em inglês)](../development.md) | Compilação, testes, implantação em cofre local, emulação móvel e arquitetura |
| [Filosofia (em inglês)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) | Princípio central: "Um mesmo índice para pessoas e IA encontrarem o livro certo, não um trecho" |
| [Contrato da CLI e do dicionário (em inglês)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md) | Esquema JSON completo, regras de validação e referência da CLI `tag-ontology` |

## Suporte e licença

- **Problemas e sugestões:** [GitHub Issues](https://github.com/tag-ontology/obsidian-tag-ontology/issues) · [Como contribuir](../../CONTRIBUTING.md)
- **Apoio:** O Tag Ontology é gratuito e de código aberto. Se ele economiza o seu tempo, você pode [me pagar um café](https://buymeacoffee.com/namhyunko).
- **Licença:** [Apache License 2.0](../../LICENSE) — Copyright (c) 2026 NamhyeonKo.
