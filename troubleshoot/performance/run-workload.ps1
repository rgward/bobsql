#requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Server,
    [Parameter(Mandatory)]
    [ValidateSet('highcpu-missing-index', 'highcpu-antipattern', 'highcpu-lackofresources',
                 'highio-reads', 'memory-pressure', 'waiting-memorygrant')]
    [string]$Scenario,
    [Parameter(Mandatory)][string]$Database,
    [Parameter(Mandatory)][ValidateRange(1, 64)][int]$Users,
    # Entra for Azure SQL (and Entra-enabled SQL Server); Windows for on-premises SQL Server.
    [ValidateSet('Entra', 'Windows')][string]$Authentication = 'Entra',
    # Only for a local lab instance with a self-signed certificate; never for shared servers.
    [switch]$TrustServerCertificate,
    [switch]$ApproveLab
)
$ErrorActionPreference = 'Stop'
$targets = @{
    'highcpu-missing-index' = 'perf_lab_missing_index'
    'highcpu-antipattern' = 'perf_lab_antipattern'
    'highcpu-lackofresources' = 'perf_lab_cpu_capacity'
    'highio-reads' = 'perf_lab_read_io'
    'memory-pressure' = 'perf_lab_memory_pressure'
    'waiting-memorygrant' = 'perf_lab_memorygrant'
}
if (-not $ApproveLab -or $Database -cne $targets[$Scenario]) {
    throw 'Explicit -ApproveLab and the exact scenario database name are required.'
}
$sqlcmd = (Get-Command sqlcmd -CommandType Application -ErrorAction Stop |
    Select-Object -First 1).Source
$file = Join-Path (Join-Path $PSScriptRoot $Scenario) '02-workload.sql'
# Host names get tcp:...,1433; keep instance names (host\name) and explicit ports as given.
$target = if ($Server -match '[\\,]') { $Server } else { "tcp:$Server,1433" }
$connection = @('-S', $target, '-d', $Database, $(if ($Authentication -eq 'Windows') { '-E' } else { '-G' }))
if ($TrustServerCertificate) { $connection += '-C' }
$sql = "EXEC sys.sp_set_session_context @key=N'performance_lab', @value=N'$Database';`n" +
    (Get-Content -LiteralPath $file -Raw)
Write-Host "Approved target: $target / $Database ($Authentication); starting $Users concurrent sessions for ~10 minutes."
$exits = 1..$Users | ForEach-Object -ThrottleLimit $Users -Parallel {
    # Forward native errors without aborting collection of the other child exits.
    $ErrorActionPreference = 'Continue'
    $PSNativeCommandUseErrorActionPreference = $false
    $LASTEXITCODE = $null
    $connection = $using:connection
    $messages = & $using:sqlcmd @connection -b -r 1 -t 900 -Q $using:sql -o NUL 2>&1
    $exitCode = if ($null -eq $LASTEXITCODE) { 1 } else { $LASTEXITCODE }
    foreach ($message in $messages) { Write-Host $message -ForegroundColor Red }
    $exitCode
}
if (@($exits | Where-Object { $_ -ne 0 }).Count -or $exits.Count -ne $Users) {
    throw 'At least one workload failed. Stop; inspect the sqlcmd errors before continuing.'
}
Write-Host 'All workload sessions completed.'
