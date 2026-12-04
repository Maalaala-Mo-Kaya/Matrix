<#
.SYNOPSIS
  One-shot, re-runnable setup for Sched Matrix on Windows (automates SETUP.md).

.DESCRIPTION
  Uses the single PostgreSQL superuser "postgres" (created by the PostgreSQL installer) for
  everything: it creates the database (matrix) if missing, applies the reviewed baseline SQL,
  installs backend and frontend dependencies and creates the .env files. The backend connects
  as postgres too, so the password must be in the pgpass file (outside the repo).
  One superuser is fine for a single local PC; a shared or production server should use a
  separate least-privilege role instead.
  Safe to re-run: finished steps are skipped, and nothing is ever dropped, deleted or
  overwritten (databases, data, existing .env files). No password is written to a repo file,
  a command line or a log, and this script never asks for or stores the postgres password.

.PARAMETER DbName    Database name (default matrix).
.PARAMETER SampleData  DEV ONLY: load backend\sql\B4_sample_seed.sql when courses is empty.
.PARAMETER DevAdmin    DEV ONLY: create the app admin with init-admin --defaults (needs ENV=dev).
#>
param(
    [string]$DbName = 'matrix',
    [switch]$SampleData,
    [switch]$DevAdmin
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Backend = Join-Path $Root 'backend'
$Frontend = Join-Path $Root 'frontend'
$Total = 8
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = $Utf8NoBom
$env:PGCLIENTENCODING = 'UTF8'
$DbHost = '127.0.0.1'
$DbPort = '5432'
$PgUser = 'postgres'

function Write-Step([int]$n, [string]$text) { Write-Host ("[{0}/{1}] {2}" -f $n, $Total, $text) -ForegroundColor Cyan }
function Assert-Ok([string]$what) {
    if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)." }
}
function Test-Identifier([string]$value, [string]$label) {
    if ($value -notmatch '^[A-Za-z_][A-Za-z0-9_]*$') {
        throw "$label '$value' must start with a letter or underscore and contain only letters, digits and underscores."
    }
}

# Runs SQL (sent on STDIN, never on the command line) and returns stdout as one trimmed string.
function Invoke-Sql([string]$User, [string]$Db, [string]$Sql) {
    $out = $Sql | & $script:Psql -X -q -tA -v ON_ERROR_STOP=1 -h $DbHost -p $DbPort -U $User -d $Db
    Assert-Ok "psql ($User on $Db)"
    if ($null -eq $out) { return '' }
    return (($out | ForEach-Object { "$_" }) -join "`n").Trim()
}

function Invoke-SqlFile([string]$User, [string]$Db, [string]$File) {
    & $script:Psql -X -q -v ON_ERROR_STOP=1 -h $DbHost -p $DbPort -U $User -d $Db -f $File
    Assert-Ok "applying $(Split-Path $File -Leaf)"
}

function Get-PgpassUserPattern([string]$User) {
    return '^' + [regex]::Escape($DbHost) + ':' + $DbPort + ':[^:]*:' + [regex]::Escape($User) + ':'
}

function Test-PgpassHasUser([string]$File, [string]$User) {
    $pattern = Get-PgpassUserPattern $User
    foreach ($line in [IO.File]::ReadAllLines($File)) { if ($line -match $pattern) { return $true } }
    return $false
}

function Hide-Secrets([string]$Line) { return ($Line -replace '://([^:@/]+):[^@]*@', '://$1:***@') }

try {
    Test-Identifier $DbName 'DbName'
    $qDb = '"' + $DbName + '"'

    # ---- 1. Tools ---------------------------------------------------------
    Write-Step 1 'Checking tools (PostgreSQL 18+, uv, node, npm)'
    $pgBin = $null
    if ($env:PGBIN -and (Test-Path (Join-Path $env:PGBIN 'psql.exe'))) {
        $pgBin = $env:PGBIN
    } else {
        $base = 'C:\Program Files\PostgreSQL'
        if (Test-Path $base) {
            $candidate = Get-ChildItem $base -Directory |
                Where-Object { $_.Name -match '^\d+$' -and (Test-Path (Join-Path $_.FullName 'bin\psql.exe')) } |
                Sort-Object { [int]$_.Name } -Descending | Select-Object -First 1
            if ($candidate) { $pgBin = Join-Path $candidate.FullName 'bin' }
        }
    }
    if (-not $pgBin) { throw 'PostgreSQL 18 or newer was not found. Install it, or set PGBIN to its bin folder.' }
    $script:Psql = Join-Path $pgBin 'psql.exe'
    $PgIsReady = Join-Path $pgBin 'pg_isready.exe'
    $versionText = (& $script:Psql --version) -join ' '
    Assert-Ok 'psql --version'
    if ($versionText -notmatch '(\d+)(\.\d+)*') { throw "Cannot read the PostgreSQL version from: $versionText" }
    $pgMajor = [int]$Matches[1]
    if ($pgMajor -lt 18) { throw "PostgreSQL $pgMajor found in $pgBin. Version 18 or newer is required (uuidv7())." }
    Write-Host "  PostgreSQL $pgMajor ($pgBin)"

    $uvCmd = Get-Command uv -ErrorAction SilentlyContinue
    if ($uvCmd) { $Uv = $uvCmd.Source } else { $Uv = Join-Path $env:APPDATA 'Python\Python315\Scripts\uv.exe' }
    if (-not (Test-Path $Uv)) {
        Write-Host 'uv was not found. Install it from PowerShell, then open a new terminal and run setup again:' -ForegroundColor Yellow
        Write-Host '  powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"'
        throw 'uv is missing.'
    }
    Write-Host "  uv ($Uv)"
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js 24 is missing. Install it from https://nodejs.org and run setup again.' }
    if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw 'npm is missing (it ships with Node.js).' }
    Write-Host '  node and npm found'

    # ---- 2. pgpass --------------------------------------------------------
    Write-Step 2 'Checking the pgpass password file'
    if ($env:PGPASSFILE) { $pgpass = $env:PGPASSFILE }
    else { $pgpass = Join-Path $env:USERPROFILE '.postgres\pgpass.conf' }
    $pgpassDir = Split-Path $pgpass -Parent
    if (-not (Test-Path $pgpassDir)) { New-Item -ItemType Directory -Path $pgpassDir -Force | Out-Null }
    if (-not (Test-Path $pgpass)) { [IO.File]::WriteAllText($pgpass, '', $Utf8NoBom); Write-Host "  created $pgpass" }
    if (-not [Environment]::GetEnvironmentVariable('PGPASSFILE', 'User')) {
        [Environment]::SetEnvironmentVariable('PGPASSFILE', $pgpass, 'User')
        Write-Host '  set the user-level PGPASSFILE variable (new terminals will see it)'
    }
    $env:PGPASSFILE = $pgpass
    Write-Host "  $pgpass"
    if (-not (Test-PgpassHasUser $pgpass $PgUser)) {
        Write-Host "  Note: add a line ${DbHost}:${DbPort}:*:${PgUser}:<your postgres password> to $pgpass to avoid password prompts; psql will ask for it otherwise."
    }

    # ---- 3. PostgreSQL ready ---------------------------------------------
    Write-Step 3 "Checking PostgreSQL on ${DbHost}:${DbPort}"
    & $PgIsReady -h $DbHost -p $DbPort
    if ($LASTEXITCODE -ne 0) {
        throw "PostgreSQL is not ready. From an administrator shell run: net start postgresql-x64-$pgMajor"
    }

    # ---- 4. Database ------------------------------------------------------
    Write-Step 4 "Checking database $DbName (as $PgUser)"
    $owner = Invoke-Sql $PgUser 'postgres' "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='$DbName'"
    if (-not $owner) {
        [void](Invoke-Sql $PgUser 'postgres' "CREATE DATABASE $qDb;")
        Write-Host "  database $DbName created"
    } else {
        Write-Host "  database $DbName exists (owner $owner): skipped"
    }

    # ---- 5. Schema --------------------------------------------------------
    Write-Step 5 "Applying the schema as $PgUser"
    $sqlDir = Join-Path $Backend 'sql'
    $hasAlembic = (Invoke-Sql $PgUser $DbName "SELECT to_regclass('public.alembic_version') IS NOT NULL") -eq 't'
    $checkMigrations = $false
    if (-not $hasAlembic) {
        Invoke-SqlFile $PgUser $DbName (Join-Path $sqlDir 'B0_0001_baseline.sql')
        Invoke-SqlFile $PgUser $DbName (Join-Path $sqlDir 'B0_0002_reference_seed.sql')
        Write-Host '  baseline and reference data applied'
    } else {
        Write-Host '  schema already present: baseline skipped (migration check runs after step 6)'
        $checkMigrations = $true
    }
    if ($SampleData) {
        $courses = Invoke-Sql $PgUser $DbName 'SELECT count(*) FROM courses'
        if ($courses -eq '0') {
            Invoke-SqlFile $PgUser $DbName (Join-Path $sqlDir 'B4_sample_seed.sql')
            Write-Host '  sample data loaded (development only)'
        } else {
            Write-Host "  sample data skipped: courses already has $courses row(s)"
        }
    }

    # ---- 6. Backend -------------------------------------------------------
    Write-Step 6 'Setting up the backend (Python, dependencies, .env)'
    Push-Location $Backend
    try {
        & $Uv python install 3.14
        Assert-Ok 'uv python install 3.14'
        & $Uv sync --locked
        Assert-Ok 'uv sync --locked'
        # Prospectus photo reader models (about 36 MB, once). Optional: CSV/Excel work without them.
        & $Uv run python -m app.ocr.reader
        if ($LASTEXITCODE -ne 0) { Write-Host '  photo reader models not downloaded; run scripts\ocr_models.bat later' -ForegroundColor Yellow }

        $envFile = Join-Path $Backend '.env'
        if (-not (Test-Path $envFile)) {
            $text = [IO.File]::ReadAllText((Join-Path $Backend '.env.sample'))
            $url = "DATABASE_URL=postgresql+asyncpg://$PgUser@${DbHost}:${DbPort}/$DbName"
            $text = [regex]::Replace($text, '(?m)^DATABASE_URL=[^\r\n]*', $url.Replace('$', '$$'))
            [IO.File]::WriteAllText($envFile, $text, $Utf8NoBom)
            Write-Host '  created backend\.env from .env.sample'
        } else {
            $current = Select-String -Path $envFile -Pattern '^DATABASE_URL=' | Select-Object -First 1
            Write-Host '  backend\.env exists: left unchanged'
            if ($current) { Write-Host ('  ' + (Hide-Secrets $current.Line)) }
        }

        if ($checkMigrations) {
            $current = ((& $Uv run alembic current) | ForEach-Object { "$_" }) -join ' '
            Assert-Ok 'alembic current'
            $heads = ((& $Uv run alembic heads) | ForEach-Object { "$_" }) -join ' '
            Assert-Ok 'alembic heads'
            $headRev = ($heads.Trim() -split '\s+')[0]
            if (-not $headRev -or -not $current.Contains($headRev)) {
                Write-Host "  Database revision: $current" -ForegroundColor Yellow
                Write-Host "  Head revision:     $heads" -ForegroundColor Yellow
                Write-Host '  A migration is pending. Review and apply backend\sql\*.sql by hand (never automatic).' -ForegroundColor Yellow
            } else {
                Write-Host '  database is at the latest migration'
            }
        }

        # ---- 7. App admin account ----------------------------------------
        Write-Step 7 'Checking the app users'
        $hasUsers = Invoke-Sql $PgUser $DbName "SELECT to_regclass('public.users') IS NOT NULL"
        if ($hasUsers -ne 't') {
            Write-Host '  the users table is missing: apply migration 0003 (backend\sql\B5_0003_users_roles.sql) by hand, then run setup again.' -ForegroundColor Yellow
        } else {
            $admins = Invoke-Sql $PgUser $DbName 'SELECT count(*) FROM users WHERE NOT is_hidden AND archived_at IS NULL'
            if ($admins -eq '0') {
                if ($DevAdmin) {
                    & $Uv run python -m app.cli init-admin --defaults
                } else {
                    Write-Host '  Answer the prompts: a password and 1 to 5 security questions (username: admin).'
                    & $Uv run python -m app.cli init-admin
                }
                Assert-Ok 'init-admin'
            } else {
                Write-Host '  admin user exists: skipped'
            }
            $supers = Invoke-Sql $PgUser $DbName 'SELECT count(*) FROM users WHERE is_hidden AND archived_at IS NULL'
            if ($supers -eq '0') {
                & $Uv run python -m app.cli init-superadmin
                Assert-Ok 'init-superadmin'
            }
        }
    } finally {
        Pop-Location
    }

    # ---- 8. Frontend ------------------------------------------------------
    Write-Step 8 'Setting up the frontend (npm ci, .env)'
    Push-Location $Frontend
    try {
        if (-not (Test-Path (Join-Path $Frontend 'node_modules'))) {
            & npm ci
            Assert-Ok 'npm ci'
        } else {
            Write-Host '  node_modules exists: npm ci skipped'
        }
        $feEnv = Join-Path $Frontend '.env'
        if (-not (Test-Path $feEnv)) {
            Copy-Item (Join-Path $Frontend '.env.sample') $feEnv
            Write-Host '  created frontend\.env from .env.sample'
        } else {
            Write-Host '  frontend\.env exists: left unchanged'
        }
    } finally {
        Pop-Location
    }

    Write-Host ''
    if (-not (Test-PgpassHasUser $pgpass $PgUser)) {
        Write-Host "WARNING: pgpass has no line for user $PgUser. The backend cannot connect to the database until you add" -ForegroundColor Yellow
        Write-Host "  ${DbHost}:${DbPort}:*:${PgUser}:<your postgres password>" -ForegroundColor Yellow
        Write-Host "  to $pgpass" -ForegroundColor Yellow
    }
    Write-Host 'Setup complete. Start the app with run.bat.' -ForegroundColor Green
    exit 0
} catch {
    Write-Host ''
    Write-Host "Setup stopped: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host 'Fix the problem and run setup.bat again: finished steps are skipped.'
    exit 1
}
