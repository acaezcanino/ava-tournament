param(
  [Parameter(Mandatory=$true)][string]$RepoUrl,
  [string]$Folder = 'chess-round-robin',
  [switch]$InstallClaude
)
$ErrorActionPreference = 'Stop'
Write-Host '=== Chess Round / teammate setup ===' -ForegroundColor Green
foreach($bin in @('git','node','npm')) {
  if(-not (Get-Command $bin -ErrorAction SilentlyContinue)) {
    Write-Host "Missing: $bin" -ForegroundColor Red
    Write-Host 'Run these commands once, reopen PowerShell, then rerun this script:'
    Write-Host 'winget install --id Git.Git --exact --accept-source-agreements --accept-package-agreements'
    Write-Host 'winget install --id OpenJS.NodeJS.LTS --exact --accept-source-agreements --accept-package-agreements'
    exit 1
  }
}
if($InstallClaude -and -not (Get-Command claude -ErrorAction SilentlyContinue)) {
  Write-Host 'Installing Claude Code with the official WinGet package...'
  winget install --id Anthropic.ClaudeCode --exact --accept-source-agreements --accept-package-agreements
  Write-Host 'Reopen PowerShell if Claude Code is not found immediately.' -ForegroundColor Yellow
}
$existingProject = Join-Path (Resolve-Path (Join-Path $PSScriptRoot '..')) '.git'
if(Test-Path $existingProject) {
  Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..'))
  Write-Host 'Using the existing cloned repository.'
}else{
  if(-not (Test-Path $Folder)) {
    git clone $RepoUrl $Folder
    if($LASTEXITCODE -ne 0){throw 'Clone failed. Confirm the GitHub invitation is accepted.'}
  }
  Set-Location $Folder
}
Write-Host 'Installing npm packages...'
if(Test-Path 'package-lock.json') { npm ci --no-audit --no-fund } else { npm install --no-audit --no-fund }
if($LASTEXITCODE -ne 0){throw 'npm packages failed to install'}
if(-not (Test-Path .env.local) -and (Test-Path .env.example)) {
  Copy-Item .env.example .env.local
  Write-Host 'Created .env.local with blank placeholders. Ask the project owner for authorized credentials via a secure channel.' -ForegroundColor Yellow
}
Write-Host 'Repository ready. Starting local app at http://localhost:3000...' -ForegroundColor Green
npm run dev
