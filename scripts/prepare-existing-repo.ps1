<#
.SYNOPSIS
  Prepare an existing Git repository for a safe, Claude-assisted integration of the chess starter.
.DESCRIPTION
  Never overwrites existing app files, package.json, or git history. Creates a new feature branch,
  writes a project inventory, and gives Claude Code a task brief with the starter source location.
.EXAMPLE
  .\scripts\prepare-existing-repo.ps1 -RepoPath 'C:\Users\Student\Projects\chess-tournament'
#>
param(
  [Parameter(Mandatory=$true)][string]$RepoPath
)
$ErrorActionPreference = 'Stop'
$starter = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if(-not (Get-Command git -ErrorAction SilentlyContinue)) { throw 'Git is required. Install Git for Windows first.' }
if(-not (Test-Path -LiteralPath $RepoPath -PathType Container)) { throw "Repo folder not found: $RepoPath" }
$target = (Resolve-Path -LiteralPath $RepoPath).Path
$root = (& git -C $target rev-parse --show-toplevel 2>$null)
if($LASTEXITCODE -ne 0 -or -not $root) { throw 'The target folder is not a Git repository. Clone it from GitHub before running this script.' }
$root = $root.Trim()
if($root -eq $starter) { throw 'This script must target YOUR FRIENDS existing repository, not the extracted starter folder.' }
$pending = (& git -C $root status --porcelain)
if($LASTEXITCODE -ne 0) { throw 'Unable to check repository status.' }
if($pending) { throw 'Repository has uncommitted changes. Commit or stash those changes before running this safe integration setup.' }
$branch = 'feat/chess-round-robin-' + (Get-Date -Format 'yyyyMMdd-HHmmss')
& git -C $root switch -c $branch
if($LASTEXITCODE -ne 0) { throw 'Could not create a feature branch; repository files were not changed.' }
$folder = Join-Path $root 'docs\chess-integration'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$checks = @('package.json','package-lock.json','src\app','app','pages','src\lib','CLAUDE.md','.github\workflows','supabase','README.md')
$found = @()
foreach($item in $checks) {
  $present = Test-Path -LiteralPath (Join-Path $root $item)
  $found += "- ``$item`` : " + $(if($present){'present'}else{'missing'})
}
$inventory = @(
  '# Existing repository integration report',
  '',
  'This is a local snapshot prepared for Claude Code. Nothing was copied over existing application code.',
  '',
  "- Existing repository: ``$root``",
  "- Starter/reference source: ``$starter``",
  "- New work branch: ``$branch``",
  '',
  '## Existing files / folders',
  ''
) + $found + @(
  '',
  '## Guardrails',
  '- Treat existing code and Git history as authoritative; do not wipe or replace the repository.',
  '- Use the starter as REFERENCE, copying/adapting modules only after examining existing code.',
  '- Protect secrets and .env files. Do not overwrite env files or commit secrets.',
  '- Install dependencies only after reviewing existing package.json and lockfile.',
  '- Do not push, merge, deploy, or make destructive changes without approval.',
  '- Round-robin only; pairings are fixed before play, never based on points.',
  ''
)
Set-Content -LiteralPath (Join-Path $folder 'INTEGRATION_REPORT.md') -Value ($inventory -join "`n") -Encoding UTF8
$template = Get-Content -LiteralPath (Join-Path $starter 'docs\EXISTING_REPO_CLAUDE_PROMPT.md') -Raw
$template = $template.Replace('{{EXISTING_REPO}}',$root).Replace('{{STARTER_REPO}}',$starter)
Set-Content -LiteralPath (Join-Path $folder 'CLAUDE_TASK.md') -Value $template -Encoding UTF8
Write-Host ''
Write-Host 'SAFE INTEGRATION PREPARED' -ForegroundColor Green
Write-Host "Existing repository: $root"
Write-Host "New branch: $branch"
Write-Host "Instructions: $(Join-Path $folder 'CLAUDE_TASK.md')"
Write-Host 'Next: open PowerShell in the EXISTING repository, run claude, and ask it to follow docs/chess-integration/CLAUDE_TASK.md.' -ForegroundColor Cyan
Write-Host 'No existing code was overwritten; nothing was pushed or deployed.' -ForegroundColor Yellow
