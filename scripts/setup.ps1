<#
.SYNOPSIS
  One-shot, re-runnable setup for Sched Matrix on Windows (automates SETUP.md).

.DESCRIPTION
  Creates the single application role ("Admin") and database (matrix) using the postgres
  superuser, applies the reviewed baseline SQL, installs backend and frontend dependencies and
  creates the .env files. Safe to re-run: finished steps are skipped, and nothing is ever
  dropped, deleted or overwritten (roles, databases, data, existing .env files).
  No password is written to a repo file, a command line or a log. The Admin password is kept
  only in the pgpass file (outside the repo).

.PARAMETER DbName    Database name (default matrix).
.PARAMETER DbUser    Application role, case-sensitive (default Admin).
.PARAMETER SampleData  DEV ONLY: load backend\sql\B4_sample_seed.sql when courses is empty.
.PARAMETER DevAdmin    DEV ONLY: create the app admin with init-admin --defaults (needs ENV=dev).
#>
param(
    [string]$DbName = 'matrix',
    [string]$DbUser = 'Admin',
    [switch]$SampleData,
    [switch]$DevAdmin
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$Backend = Join-Path $Root 'backend'
$Frontend = Join-Path $Root 'frontend'
$Total = 9
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$OutputEncoding = $Utf8NoBom
$env:PGCLIENTENCODING = 'UTF8'
$DbHost = '127.0.0.1'
$DbPort = '5432'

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

function ConvertTo-PlainText([System.Security.SecureString]$Secure) {
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

function Read-NewPassword([string]$User) {
    while ($true) {
        $a = Read-Host -AsSecureString "Choose a password for database role $User"
        $b = Read-Host -AsSecureString 'Repeat the password'
        $pa = ConvertTo-PlainText $a
        $pb = ConvertTo-PlainText $b
        $ok = ($pa.Length -gt 0) -and ($pa -ceq $pb)
        $pb = $null
        if ($ok) { return $pa }
        $pa = $null
        Write-Host 'Passwords are empty or do not match. Try again.' -ForegroundColor Yellow
    }
}

function Get-PgpassUserPattern([string]$User) {
    return '^' + [regex]::Escape($DbHost) + ':' + $DbPort + ':[^:]*:' + [regex]::Escape($User) + ':'
}

function Test-PgpassHasUser([string]$File, [string]$User) {
    $pattern = Get-PgpassUserPattern $User
    foreach ($line in [IO.File]::ReadAllLines($File)) { if ($line -match $pattern) { return $true } }
    return $false
}

# Replaces any existing line for this user with the new one (other users' lines are kept).
function Set-PgpassLine([string]$File, [string]$User, [string]$Password) {
    $escaped = $Password.Replace('\', '\\').Replace(':', '\:')
    $newLine = "${DbHost}:${DbPort}:*:${User}:$escaped"
    $pattern = Get-PgpassUserPattern $User
    $kept = New-Object System.Collections.Generic.List[string]
    foreach ($line in [IO.File]::ReadAllLines($File)) {
        if ($line.Trim().Length -gt 0 -and $line -notmatch $pattern) { $kept.Add($line) }
    }
    $kept.Add($newLine)
    [IO.File]::WriteAllLines($File, $kept.ToArray(), $Utf8NoBom)
}

function Hide-Secrets([string]$Line) { return ($Line -replace '://([^:@/]+):[^@]*@', '://$1:***@') }

try {
    Test-Identifier $DbName 'DbName'
    Test-Identifier $DbUser 'DbUser'
    $qUser = '"' + $DbUser + '"'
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

    # ---- 3. PostgreSQL ready ---------------------------------------------
    Write-Step 3 "Checking PostgreSQL on ${DbHost}:${DbPort}"
    & $PgIsReady -h $DbHost -p $DbPort
    if ($LASTEXITCODE -ne 0) {
        throw "PostgreSQL is not ready. From an administrator shell run: net start postgresql-x64-$pgMajor"
    }

    # ---- 4. Role ----------------------------------------------------------
    Write-Step 4 "Checking database role $DbUser (as postgres)"
    Write-Host '  If psql asks for the postgres password, enter it (add a postgres line to pgpass to avoid this).'
    $roleExists = (Invoke-Sql 'postgres' 'postgres' "SELECT 1 FROM pg_roles WHERE rolname='$DbUser'") -eq '1'
    $hasLine = Test-PgpassHasUser $pgpass $DbUser
    if ($roleExists -and $hasLine) {
        Write-Host "  role $DbUser exists and pgpass has its password: skipped"
    } else {
        $plain = Read-NewPassword $DbUser
        try {
            $literal = "'" + $plain.Replace("'", "''") + "'"
            if ($roleExists) { $sql = "ALTER ROLE $qUser WITH LOGIN PASSWORD $literal;" }
            else { $sql = "CREATE ROLE $qUser LOGIN PASSWORD $literal;" }
            [void](Invoke-Sql 'postgres' 'postgres' $sql)
            Set-PgpassLine $pgpass $DbUser $plain
        } finally {
            $plain = $null
            $literal = $null
            $sql = $null
        }
        if ($roleExists) { Write-Host "  password of role $DbUser updated and saved to pgpass" }
        else { Write-Host "  role $DbUser created and its password saved to pgpass" }
    }

    # ---- 5. Database ------------------------------------------------------
    Write-Step 5 "Checking database $DbName (as postgres)"
    $owner = Invoke-Sql 'postgres' 'postgres' "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname='$DbName'"
    if (-not $owner) {
        [void](Invoke-Sql 'postgres' 'postgres' "CREATE DATABASE $qDb OWNER $qUser;")
        Write-Host "  database $DbName created, owned by $DbUser"
    } elseif ($owner -cne $DbUser) {
        Write-Host "  WARNING: database $DbName exists but is owned by '$owner', not '$DbUser'. Left unchanged." -ForegroundColor Yellow
    } else {
        Write-Host "  database $DbName exists (owner $DbUser): skipped"
    }

    # ---- 6. Schema --------------------------------------------------------
    Write-Step 6 "Applying the schema as $DbUser"
    $sqlDir = Join-Path $Backend 'sql'
    $hasAlembic = (Invoke-Sql $DbUser $DbName "SELECT to_regclass('public.alembic_version') IS NOT NULL") -eq 't'
    $checkMigrations = $false
    if (-not $hasAlembic) {
        Invoke-SqlFile $DbUser $DbName (Join-Path $sqlDir 'B0_0001_baseline.sql')
        Invoke-SqlFile $DbUser $DbName (Join-Path $sqlDir 'B0_0002_reference_seed.sql')
        Write-Host '  baseline and reference data applied'
    } else {
        Write-Host '  schema already present: baseline skipped (migration check runs after step 7)'
        $checkMigrations = $true
    }
    if ($SampleData) {
        $courses = Invoke-Sql $DbUser $DbName 'SELECT count(*) FROM courses'
        if ($courses -eq '0') {
            Invoke-SqlFile $DbUser $DbName (Join-Path $sqlDir 'B4_sample_seed.sql')
            Write-Host '  sample data loaded (development only)'
        } else {
            Write-Host "  sample data skipped: courses already has $courses row(s)"
        }
    }

    # ---- 7. Backend -------------------------------------------------------
    Write-Step 7 'Setting up the backend (Python, dependencies, .env)'
    Push-Location $Backend
    try {
        & $Uv python install 3.14
        Assert-Ok 'uv python install 3.14'
        & $Uv sync --locked
        Assert-Ok 'uv sync --locked'

        $envFile = Join-Path $Backend '.env'
        if (-not (Test-Path $envFile)) {
            $text = [IO.File]::ReadAllText((Join-Path $Backend '.env.sample'))
            $url = "DATABASE_URL=postgresql+asyncpg://$DbUser@${DbHost}:${DbPort}/$DbName"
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

        # ---- 8. App admin account ----------------------------------------
        Write-Step 8 'Checking the app admin account'
        $admins = Invoke-Sql $DbUser $DbName 'SELECT count(*) FROM admin_account'
        if ($admins -eq '0') {
            if ($DevAdmin) {
                & $Uv run python -m app.cli init-admin --defaults
            } else {
                Write-Host '  Answer the prompts: a password and 1 to 5 security questions.'
                & $Uv run python -m app.cli init-admin
            }
            Assert-Ok 'init-admin'
        } else {
            Write-Host '  admin account exists: skipped'
        }
    } finally {
        Pop-Location
    }

    # ---- 9. Frontend ------------------------------------------------------
    Write-Step 9 'Setting up the frontend (npm ci, .env)'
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
    Write-Host 'Setup complete. Start the app with run.bat.' -ForegroundColor Green
    exit 0
} catch {
    Write-Host ''
    Write-Host "Setup stopped: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host 'Fix the problem and run setup.bat again: finished steps are skipped.'
    exit 1
}
