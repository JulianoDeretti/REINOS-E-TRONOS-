@echo off
rem Kings or Thrones - iniciar (Windows). Basta dar dois cliques neste arquivo.
cd /d "%~dp0backend"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale a versao LTS em https://nodejs.org e de dois cliques neste arquivo de novo.
  pause
  exit /b 1
)
for /f "tokens=1 delims=." %%v in ('node -v') do set NODEV=%%v
set OKV=0
if "%NODEV%"=="v20" set OKV=1
if "%NODEV%"=="v22" set OKV=1
if "%NODEV%"=="v24" set OKV=1
if "%OKV%"=="0" (
  echo Seu Node.js e a versao %NODEV%. O jogo precisa da versao 20, 22 ou 24 - instale a LTS em https://nodejs.org. As versoes impares, como 21, 23 e 25, nao funcionam.
  node "%~dp0diagnostico.js"
  pause
  exit /b 1
)
if not exist node_modules (
  echo Instalando o jogo - so na primeira vez, cerca de 1 minuto...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 (
    echo A instalacao falhou. Veja o relatorio abaixo e mande esta tela para quem te enviou o jogo.
    node "%~dp0diagnostico.js"
    pause
    exit /b 1
  )
)
rem (o pacote de teste insere aqui: set KOT_ENABLE_ADMIN=0 e set KOT_TEST_SHORTCUTS=1)
echo.
echo O jogo vai abrir em http://localhost:3000
echo Para PARAR o jogo, feche esta janela.
echo.
start "" cmd /c "timeout /t 3 >nul & start http://localhost:3000"
node server.js
pause
