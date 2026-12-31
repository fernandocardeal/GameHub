# GameHub

Launcher unificado de jogos para Windows desenvolvido em **Rust + Tauri v2** (sem Node.js), com interface autoral minimalista, alta performance e baixo consumo de memória.

## Novidades da v1.0.0 — Redesign Autoral & Otimização Completa

- **Nova arquitetura visual "Zero-Chrome" em tela cheia:** fim da barra lateral fixa escura genérica. Navegação superior limpa (`Biblioteca`, `Estatísticas`, `Ofertas`, `Desejos`), faixa contextual de filtros apenas na biblioteca (`Lojas` e `Coleções` em popovers limpos) e **Command Palette (`Ctrl+K`)** para buscar jogos e executar ações em segundos.
- **6 temas autorais calibrados em contraste WCAG AA (sem preto absoluto):** novo tema padrão claro **`Atelier Paper`** (papel arquitetônico quente + terracota) ao lado de **`Sage Studio`**, **`Warm Studio`**, **`Retrô 16-Bit`** (com scanlines CRT restritas às artes de capa, preservando a nitidez do texto), **`Nordic Slate`** e **`Copper Dusk`**.
- **Capas como protagonistas:** cartões sem bordas externas ou excesso de badges, destaque editorial *Continuar Jogando* sem blur pesado, painel lateral (**Inspector Sheet**) organizado em 3 abas (`Resumo`, `Saves`, `Inicializador`), tabela comparativa horizontal em **Ofertas** com **Radar Grátis** compacto em 1 linha, e **Estatísticas** com layout editorial assimétrico, barra empilhada real de discos e seletor de métricas por loja (`Horas`, `Jogos`, `Disco`).
- **Otimização profunda (Rust + WebView2):**
  - **Zero-Rescan Delta Engine:** scanners das 9 lojas paralelizados via `std::thread::scope` e cache em memória — editar capa, tags, status ou ocultar jogos responde em `< 1 ms` sem reescanear disco ou Registro.
  - **Cache TTL em memória** para Ofertas, Radar Grátis e busca de capas online (com probes paralelos ~6x mais rápidos) e `post_json` via `stdin` sem arquivos temporários.
  - **Escrita atômica segura para OneDrive** (`tmp + fsync + MoveFileExW + .bak`), watcher de processos otimizado com cache por PID e checkpoint a cada 2 minutos.
  - **Renderização fluida no frontend:** cache LRU limitado de `Blob` URLs (`URL.revokeObjectURL`), carregamento preguiçoso real com `IntersectionObserver` + `img.decode()`, atualização cirúrgica de cards (`patchGameCard`) sem recriar a grade e navegação por teclado + controle com HUD contextual discreto.

## Principais Recursos

- **Catálogo embutido com 50 lojas e launchers:** detecção automática em Rust para **Steam**, **Epic Games (v1 e v2)**, **Xbox / Microsoft Store**, **Ubisoft Connect**, **EA App**, **Rockstar Games**, **GOG Galaxy**, **Riot Games**, **Battle.net**, **Roblox** e mais de 40 outras plataformas.
- **Ofertas nas Lojas + Radar Grátis + Lista de Desejos:** compare preços em BRL simultaneamente na **Steam**, **Epic Games**, **Nuuvem**, **Ubisoft Store**, **GOG** e **Xbox / Microsoft Store**, acompanhe jogos 100% grátis da semana e defina metas de alerta na Lista de Desejos.
- **Backup Automático de Saves, Contador de Sessão Externa & Desinstalador:** backup automático de saves (sincronizado via OneDrive), cronômetro para sessões externas (web, console ou celular) somado ao tempo total com barra de detalhamento por origem e desinstalador oficial integrado.
- **Organização & Descoberta:** ocultar jogos, coleções personalizadas, status (*Jogando*, *Zerado*, *Co-op*, *Pausado*, *Backlog*), scanner de pastas de jogos portáteis, **Roleta "O que jogar?"** e **Command Palette (`Ctrl+K`)**.
- **Controle (Gamepad) & Teclado:** navegação nativa com controles Xbox/PlayStation/XInput, setas do teclado (`Enter`, `Shift+Enter`, `F`, `R`, `/`) e HUD contextual automático.
- **Discord Rich Presence, Tray & OneDrive:** exibição da sessão atual no Discord (inclusive jogos locais), bandeja do sistema com acesso rápido aos 5 recentes, instância única, inicialização com o Windows, sincronização automática em `OneDrive\GameHubData` (com fallback em `%APPDATA%\GameHub`), backup `.zip` em 1 clique e **Auto-Updater com Changelog** via GitHub Releases.

## Instalação (Windows 10/11 64-bit)

Baixe o instalador oficial **`GameHub_*_x64-setup.exe`** na aba **[Releases](https://github.com/fernandocardeal/GameHub/releases/latest)** e execute. Ele instala em escopo de usuário (`%LOCALAPPDATA%\GameHub`), sem exigir permissão de Administrador.

## Desenvolvimento e Build

```powershell
# Rodar testes
cargo test --manifest-path src-tauri/Cargo.toml

# Rodar em modo dev
cargo run --manifest-path src-tauri/Cargo.toml

# Gerar instalador oficial NSIS
cargo tauri build
```

Veja também o registro de dependências locais em [DEPENDENCIAS_INSTALADAS.md](DEPENDENCIAS_INSTALADAS.md).
