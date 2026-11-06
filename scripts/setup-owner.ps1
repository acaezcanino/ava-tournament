param(
  [string]$RepoName = "chess-round-robin",
  [string]$TeammateGitHubUsername = "",
  [switch]$PublicRepo
)
$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..'))
Write-Host "=== Chess Round / owner setup ===" -ForegroundColor Green
foreach($bin in @('node','npm','git','gh')) {
  if(-not (Get-Command $bin -ErrorAction SilentlyContinue)) {
    Write-Warning "$bin is missing. Install Node.js LTS, Git and GitHub CLI, reopen PowerShell, then rerun."
    Write-Host "winget install --id OpenJS.NodeJS.LTS --exact"
    Write-Host "winget install --id Git.Git --exact"
    Write-Host "winget install --id GitHub.cli --exact"
    exit 1
  }
}
Write-Host 'Installing project dependencies (creates package-lock.json)...'
npm install --no-audit --no-fund
if($LASTEXITCODE -ne 0){throw 'npm install failed'}
Write-Host 'Checking TypeScript and tournament tests...'
npm run typecheck
if($LASTEXITCODE -ne 0){throw 'TypeScript check failed; fix before deploying'}
npm test
if($LASTEXITCODE -ne 0){throw 'Tests failed; fix before deploying'}
if(-not (Test-Path .git)) { git init -b main }
Write-Host 'Log into GitHub if prompted.' -ForegroundColor Cyan
gh auth status
if($LASTEXITCODE -ne 0){gh auth login}
if($LASTEXITCODE -ne 0){throw 'GitHub authentication failed'}
if(-not (git config user.name)) {git config user.name (gh api user --jq '.login')}
if(-not (git config user.email)) {
  $userId=gh api user --jq '.id'
  $login=gh api user --jq '.login'
  git config user.email "$userId+$login@users.noreply.github.com"
}
git add .
if(git status --porcelain) {
  git commit -m "chore: initial chess round robin app"
  if($LASTEXITCODE -ne 0){throw 'Initial git commit failed'}
}
$visibility = if($PublicRepo) {'--public'} else {'--private'}
$existingRemote = git remote get-url origin 2>$null
if(-not $existingRemote){
  gh repo create $RepoName $visibility --source . --remote origin --push
  if($LASTEXITCODE -ne 0){throw 'GitHub repo creation failed'}
}else{ git push -u origin main }
if($TeammateGitHubUsername){
  $repo = gh repo view --json nameWithOwner --jq '.nameWithOwner'
  gh api -X PUT "repos/$repo/collaborators/$TeammateGitHubUsername" -f permission=push
  Write-Host "Invitation sent to $TeammateGitHubUsername. They must accept it." -ForegroundColor Yellow
}
Write-Host 'DONE. Import the repo at https://vercel.com/new . Set Framework = Next.js and Production Branch = main.' -ForegroundColor Green
Write-Host 'The first deployment will show clearly labeled DEMO data until Supabase + Clerk are configured.'
