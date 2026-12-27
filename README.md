# GameHub

Launcher unificado de jogos para Windows desenvolvido em **Rust + Tauri v2** (sem Node.js), focado em performance, baixo consumo de memória e interface moderna.

## Principais Recursos

- **Catálogo embutido com 50 lojas e launchers:** detecção automática em Rust para **Steam**, **Epic Games (v1 e v2)**, **Xbox / Microsoft Store**, **Ubisoft Connect**, **EA App**, **Rockstar Games**, **GOG Galaxy**, **Riot Games**, **Battle.net**, **Roblox** e mais de 40 outras plataformas.
- **Sidebar dinâmica:** exibe apenas as lojas que realmente possuem jogos instalados ou cadastrados.
- **Jogos externos e vínculo manual:** adicione qualquer executável com badge de **bandeira pirata** ou vincule manualmente a qualquer um dos 50 launchers.
- **Editor de inicializador universal:** personalize nome, executável/argumentos, notas e capas em qualquer jogo.
- **Gestor de capas (Padrão, Local e Busca Online):** busca ao vivo na Steam, GOG, Xbox Store e Multi-Store, salvando as imagens offline em `%APPDATA%\GameHub\Covers\`.
- **Horas jogadas + monitor contínuo em `hh:mm:ss`:** lê horas nativas da **Steam** e **Epic Games v2**, monitora sessões em tempo real (inclusive de jogos externos ou abertos por fora do GameHub) e permite encerrar a execução direto pelo app.
- **Bandeja do Sistema (Tray) e inicialização com o Windows:** modo Tray estilo Discord como padrão (com instância única), minimização automática ao iniciar um jogo e opção de iniciar com o Windows (janela aberta ou direto no Tray via `--minimized`).
- **Abrir no launcher oficial:** botão no painel e no menu de contexto para abrir o jogo diretamente no cliente nativo da loja.
- **Visualização e temas:** Grade responsiva (`Auto`, `4`, `5`, `6` colunas), Lista, 6 temas integrados e menu de contexto nativo personalizado.
- **Atualizações automáticas via GitHub Releases:** verifica novas versões ao abrir e baixa/executa o instalador oficial mantendo todas as configurações, capas e histórico de horas intactos.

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
