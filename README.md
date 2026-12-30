# GameHub

Launcher unificado de jogos para Windows desenvolvido em **Rust + Tauri v2** (sem Node.js), focado em performance, baixo consumo de memória e interface moderna.

## Principais Recursos

- **Catálogo embutido com 50 lojas e launchers:** detecção automática em Rust para **Steam**, **Epic Games (v1 e v2)**, **Xbox / Microsoft Store**, **Ubisoft Connect**, **EA App**, **Rockstar Games**, **GOG Galaxy**, **Riot Games**, **Battle.net**, **Roblox** e mais de 40 outras plataformas.
- **Guia "Pesquisar Ofertas" + Radar de Jogos Grátis + Lista de Desejos:** pesquise qualquer jogo simultaneamente na **Steam**, **Epic Games**, **Nuuvem**, **Ubisoft Store**, **GOG** e **Xbox / Microsoft Store** com preços em BRL, acompanhe **jogos 100% grátis da semana** (Epic Games e Steam) e monitore sua **Lista de Desejos** com alertas de meta de preço.
- **Backup Automático de Saves (Nuvem/Local), Contador de Sessão Externa & Desinstalador:** vincule a pasta de saves de jogos externos/portáteis para fazer snapshot automático (sincronizado via OneDrive) ao fechar o jogo, inicie um **contador para sessão externa** (para partidas na web, console ou celular somadas ao tempo total com detalhamento separado por plataforma) e acione o desinstalador oficial direto pelo GameHub.
- **Organização completa da biblioteca:**
  - **Ocultar jogos:** esconda ferramentas da Steam, betas ou jogos indesejados e restaure quando quiser pela aba **Ocultos**.
  - **Coleções personalizadas e Status (Backlog):** crie tags próprias e marque jogos como *Jogando*, *Zerado*, *Co-op*, *Pausado* ou *Backlog*.
  - **Sidebar dinâmica:** exibe apenas lojas, status e coleções relevantes.
- **Jogos externos & Scanner de Pastas Portáteis:** adicione jogos manualmente (badge de **bandeira pirata** ou vinculados a qualquer um dos 50 launchers) ou cadastre pastas (ex.: `D:\Jogos`) para encontrar e importar jogos portáteis em lote.
- **Roleta "O que jogar?":** sorteio animado filtrável por biblioteca inteira, filtro atual, favoritos ou backlog/não jogados.
- **Navegação por Controle (Gamepad):** suporte nativo para controles de Xbox, PlayStation e XInput (D-Pad/Analógico, `A`, `X`, `Y`, `B`, `LB/RB`, `Start`).
- **Painel de Estatísticas:** total de horas jogadas, Top 5 mais jogados, histórico semanal de sessões, distribuição por loja e espaço ocupado por disco (`C:\`, `D:\`, etc.).
- **Discord Rich Presence:** exibe no perfil do Discord o jogo em execução (inclusive jogos externos) com o tempo da sessão.
- **Bandeja do Sistema (Tray) com Acesso Rápido:** clique direito no ícone da bandeja para abrir os **5 jogos mais recentes** ou parar um jogo rodando sem precisar abrir a janela principal; instância única estilo Discord e inicialização com o Windows (`--minimized` opcional).
- **Backup em 1 clique (.zip) & Sincronização OneDrive:** detecta automaticamente o **OneDrive** do usuário (`OneDrive\GameHubData`) — mantendo fallback automático em `%APPDATA%\GameHub` caso não exista — além de exportar/importar todo o estado + capas em um único `.zip`.
- **Editor universal e Gestor de Capas Online:** personalize nome, executável/argumentos, notas e baixe capas da Steam, GOG, Xbox Store e Multi-Store.
- **Visual refinado e 7 temas (incluindo Retrô 16-Bit):** destaque *Continuar Jogando* no topo da biblioteca, cartões focados nas capas sem poluição visual ou emojis misturados, Grade responsiva (`Auto`, `4`, `5`, `6` colunas), Lista e 7 temas artesanais (`Graphite`, `Retrô 16-Bit`, `Nordic Slate`, `Tactical Green`, `Crimson Ash`, `Midnight Cyan` e `Studio Light`).
- **Auto-Updater com Changelog (GitHub Releases):** verifica novas versões ao abrir, exibe as novidades formatadas da Release e instala a atualização mantendo todos os dados intactos.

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
