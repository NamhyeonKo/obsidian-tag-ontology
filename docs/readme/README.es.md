<p align="center">
  <img src="https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/icon.png" alt="Tag Ontology" width="128" height="128">
</p>

# Tag Ontology

[![GitHub stars](https://img.shields.io/github/stars/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/stargazers)
[![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%22tag-ontology%22%5D.downloads&label=downloads&logo=obsidian&color=7C3AED)](https://community.obsidian.md/plugins/tag-ontology)
[![Latest release](https://img.shields.io/github/v/release/tag-ontology/obsidian-tag-ontology?logo=github)](https://github.com/tag-ontology/obsidian-tag-ontology/releases/latest)
[![Build](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml/badge.svg)](https://github.com/tag-ontology/obsidian-tag-ontology/actions/workflows/release.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](../../LICENSE)

[English](../../README.md) | [한국어](README.ko.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md) | **Español** | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português (Brasil)](README.pt-BR.md) | [Русский](README.ru.md) | [Italiano](README.it.md)

**Conecta tus etiquetas igual que conectas tus notas — en escritorio y móvil.**

## ¿Por qué Tag Ontology?

En lugar de fragmentar o reescribir tus notas, Tag Ontology indexa únicamente el **mapa** —etiquetas conceptuales, alias, descripciones y su jerarquía `broader` / `related`— en un diccionario JSON plano (`tow/tag-dictionary.json`), dejando intactos tus archivos Markdown. Al igual que el índice de un libro, **tú** usas este mapa para organizar y explorar visualmente tu bóveda, y los **agentes de IA** pueden navegar exactamente el mismo diccionario de forma determinista. Lee la [filosofía completa](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) (en inglés).

## Rol en el ecosistema

Este complemento es el **cliente de Obsidian** para el ecosistema Tag Ontology: te ofrece edición visual del diccionario y seis vistas de grafo interactivas directamente dentro de tu bóveda, tanto en **escritorio como en móvil (iOS / Android)**.

| Repositorio | Rol |
| --- | --- |
| [`tag-ontology`](https://github.com/tag-ontology/tag-ontology) | Biblioteca principal compartida, CLI y motor de grafos web `@tag-ontology/ui` |
| **[`obsidian-tag-ontology`](https://github.com/tag-ontology/obsidian-tag-ontology)** *(este repo)* | **Complemento de Obsidian (escritorio y móvil) para gestión de etiquetas y grafos interactivos** |
| [`vscode-tag-ontology`](https://github.com/tag-ontology/vscode-tag-ontology) | Extensión de VS Code / Open VSX para documentación de proyectos y bóvedas conectadas de Obsidian |
| [`tag-ontology-wiki`](https://github.com/tag-ontology/tag-ontology-wiki) | Habilidades de agente TOW para Claude Code, Codex y Google Antigravity |

![Demostración de Tag Ontology](https://raw.githubusercontent.com/tag-ontology/obsidian-tag-ontology/main/assets/1.0.0/demo.gif)

## Características principales

- **Vistas independientes 2D, Árbol, Mapa mental, 3D y Explorador:** Seis modos interactivos en una sola pestaña impulsados por [`@tag-ontology/ui`](https://www.npmjs.com/package/@tag-ontology/ui): contrae o expande ramas de etiquetas, acumula el recuento de notas descendientes, enfoca la etiqueta activa y haz clic derecho en cualquier modo para abrir una pestaña de comparación.
- **Escritorio y móvil (iOS / Android):** Funciona de inmediato de forma independiente a la vista de grafo nativa de Obsidian, con desplazamiento táctil, zoom con pellizco, menús contextuales por pulsación larga y una capa superpuesta adaptable. En escritorio también puedes activar **Integrar con el grafo principal de Obsidian** si prefieres trabajar en el grafo integrado.
- **Barra lateral visual del diccionario y comprobación:** Añade, edita, renombra o elimina etiquetas (con padres, hijos, etiquetas relacionadas, alias y facetas) sin modificar ningún archivo de nota. Ejecuta **Revisar diccionario** para detectar etiquetas no registradas, sin usar, no canónicas o redundantes.
- **Configuración compartida del grafo y colores por profundidad:** Un único panel de engranaje en 3 secciones (**Filtros**, **Mostrar**, **Fuerzas**, con botones `↺` de restablecimiento por sección) compartido entre 2D, árboles y 3D, además de paletas personalizables por nivel de jerarquía y preajustes guardados.
- **11 idiomas y privacidad por diseño:** Interfaz localizada en vivo en 11 idiomas; cero peticiones de red, cero telemetría y tus notas Markdown nunca se modifican.

## Inicio rápido

1. Abre **Ajustes → Complementos de la comunidad → Explorar**, busca **Tag Ontology**, instálalo y actívalo (o instálalo desde la [página del directorio](https://community.obsidian.md/plugins/tag-ontology)).
2. Haz clic en el icono **Abrir Tag Ontology** de la cinta lateral (o ejecuta **Tag Ontology: Abrir gráfico**) para abrir el grafo independiente y el diccionario en la barra lateral.
3. Pulsa **`+`** en la barra lateral para registrar tus primeras etiquetas, o abre [`examples/sample-vault`](../../examples/sample-vault) para probar una ontología lista de 12 etiquetas.

## Documentación

| Guía | Contenido |
| --- | --- |
| [Guía de uso y funciones (en inglés)](../usage.md) | Edición en la barra lateral, los 6 modos de grafo, panel de ajustes compartido, comandos, opciones y diccionario |
| [Instalación y actualización (en inglés)](../installation.md) | Complementos de la comunidad, versiones beta con BRAT, instalación manual y solución de problemas |
| [Guía de desarrollo (en inglés)](../development.md) | Compilación, pruebas, despliegue en bóveda local, emulación móvil y arquitectura |
| [Filosofía (en inglés)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/philosophy.md) | Principio central: «Un mismo índice para que personas e IA encuentren el libro adecuado, no un fragmento» |
| [Contrato de CLI y diccionario (en inglés)](https://github.com/tag-ontology/tag-ontology/blob/main/docs/cli.md) | Esquema JSON completo, reglas de validación y referencia de la CLI `tag-ontology` |

## Soporte y licencia

- **Problemas e ideas:** [GitHub Issues](https://github.com/tag-ontology/obsidian-tag-ontology/issues) · [Cómo contribuir](../../CONTRIBUTING.md)
- **Apoyo:** Tag Ontology es gratuito y de código abierto. Si te ahorra tiempo, puedes [invitarme a un café](https://buymeacoffee.com/namhyunko).
- **Licencia:** [Apache License 2.0](../../LICENSE) — Copyright (c) 2026 NamhyeonKo.
