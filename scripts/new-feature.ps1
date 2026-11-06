param([Parameter(Mandatory=$true)][string]$Name)
$ErrorActionPreference='Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..'))
if(git status --porcelain){throw 'Commit or stash changes before creating a feature branch.'}
git checkout main
if($LASTEXITCODE -ne 0){throw 'Cannot checkout main'}
git pull --ff-only origin main
if($LASTEXITCODE -ne 0){throw 'Cannot update main'}
$slug=$Name.ToLowerInvariant() -replace '[^a-z0-9-]','-'
git switch -c "feat/$slug"
Write-Host "Feature branch created. Launch Claude with: claude" -ForegroundColor Green
Write-Host "After testing: git add . ; git commit -m 'feat: $slug' ; git push -u origin HEAD" -ForegroundColor Cyan
Write-Host 'Then open a pull request on GitHub. Never push directly to main.'
