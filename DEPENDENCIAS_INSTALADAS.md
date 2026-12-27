# Dependências Instaladas — GameHub

Este documento registra **tudo** o que foi instalado neste computador para desenvolver e empacotar o **GameHub** (Tauri v2 + Rust).  
Quando você quiser limpar as ferramentas de desenvolvimento do computador, basta executar os comandos da seção **Como Desinstalar Tudo Depois**.

> **Observações importantes:**
> - O **Microsoft Edge WebView2 Runtime** já estava instalado nativamente no Windows, portanto **não** foi instalado por nós e deve permanecer no sistema para que o GameHub funcione.
> - **Node.js / npm NÃO foi instalado:** a interface do GameHub usa HTML5 + CSS3 + ES Modules puros integrados diretamente ao Tauri v2.
> - **Visual Studio Build Tools NÃO foi instalado:** usamos o **LLVM-MinGW (UCRT)** portátil em escopo de usuário junto com o target oficial `stable-x86_64-pc-windows-gnullvm` do Rust.

---

## Registro Exato das Instalações

| # | Ferramenta | ID / Origem | Versão Instalada | Escopo / Pastas Criadas |
|---|---|---|---|---|
| 1 | **Rustup + Rustc + Cargo** | `Rustlang.Rustup` (`winget`) | `rustup 1.29.3` / `rustc 1.101.0` (`stable-x86_64-pc-windows-gnullvm`) | Usuário: `%USERPROFILE%\.rustup` e `%USERPROFILE%\.cargo` |
| 2 | **LLVM MinGW (UCRT runtime)** | `MartinStorsjo.LLVM-MinGW.UCRT` (`winget`) | `23.1.8-20261215` | Usuário: `%LOCALAPPDATA%\Microsoft\WinGet\Packages\MartinStorsjo.LLVM-MinGW.UCRT_*` |
| 3 | **Tauri CLI v2** | `cargo install tauri-cli --version ^2` | `tauri-cli 2.x` | Usuário: `%USERPROFILE%\.cargo\bin\cargo-tauri.exe` |
| 4 | **Ferramentas NSIS / WiX do Tauri** | Baixadas automaticamente pelo `cargo tauri build` | Portátil | Usuário: `%LOCALAPPDATA%\tauri\` |

### Arquivos do próprio GameHub (mantenha estes!)
- **Instaladores oficiais gerados:**
  - `c:\Users\ferna\OneDrive\Codes\GameHub\release\` (cópia de `GameHub_0.1.0_x64-setup.exe` NSIS e `GameHub_0.1.0_x64_pt-BR.msi` MSI)
- **Configurações, favoritos, capas baixadas, horas jogadas e jogos manuais:**
  - `%APPDATA%\GameHub\gamehub_state.json` e `%APPDATA%\GameHub\Covers\`
- **Arquivos de compilação temporários dentro do projeto (podem ser apagados):**
  - `c:\Users\ferna\OneDrive\Codes\GameHub\src-tauri\target\`

---

## Como Desinstalar Tudo Depois (Limpeza Completa)

Quando você já tiver instalado o GameHub e guardado o instalador oficial, abra o PowerShell e execute para remover **todas** as dependências de desenvolvimento:

```powershell
# 1. Remover toolchains, cargo-tauri e arquivos do Rustup/Cargo
rustup self uninstall -y

# 2. Desinstalar os dois pacotes instalados via winget
winget uninstall --id Rustlang.Rustup --exact
winget uninstall --id MartinStorsjo.LLVM-MinGW.UCRT --exact

# 3. Remover cache portátil do Tauri bundler (NSIS/WiX) e pastas residuais
Remove-Item -Recurse -Force "$env:USERPROFILE\.cargo" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "$env:USERPROFILE\.rustup" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\tauri" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\MartinStorsjo.LLVM-MinGW.UCRT*" -ErrorAction SilentlyContinue
```

Depois disso, reinicie o terminal (ou o PC) e todas as ferramentas de desenvolvimento terão sido removidas, enquanto o **GameHub** instalado continua funcionando normalmente!
