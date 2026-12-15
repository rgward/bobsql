# Standalone SQL performance labs

These are **deliberately unhealthy, disposable lab databases**, adapted from the
database-agent test workloads in `databaseagents\systemagents`. No database agent,
monitoring setup, sqlsim, private server, subscription, or deployment is required.
Scope: **Azure SQL Database** (the original baseline) and **SQL Server 2016 SP1
or later** (tested on SQL Server 2025), on-premises, in a VM, or in a container.
The lab T-SQL is the same on both; see [Platforms](#platforms) for what differs. Azure SQL Managed Instance
should behave like SQL Server but has not been tested.
Use the existing `perf-*` skills for real incidents, not these reproductions.

## Scenarios

| Guide | Exact database name | Concurrent workload sessions | Default scale / signal |
|---|---|---:|---|
| [Missing index](highcpu-missing-index/readme.md) | `perf_lab_missing_index` | 5 | 1M customers; repeated heap scans |
| [Parameter antipattern](highcpu-antipattern/readme.md) | `perf_lab_antipattern` | 5 | 1M customers; column-side conversion |
| [CPU capacity](highcpu-lackofresources/readme.md) | `perf_lab_cpu_capacity` | 64 | 1M customers; efficient indexed seeks |
| [Blocking](waiting-blocking/readme.md) | `perf_lab_blocking` | 1 blocker + 3 writers | Serializable reader holds locks |
| [Deadlocks](waiting-deadlocks/readme.md) | `perf_lab_deadlocks` | 2 | Opposite table access order |
| [Memory grants](waiting-memorygrant/readme.md) | `perf_lab_memorygrant` | 8 | 1M wide rows; concurrent sorts |
| [Physical reads](highio-reads/readme.md) | `perf_lab_read_io` | 48 | **~20 GiB**, 2.6M page-sized rows |
| [Buffer churn](memory-pressure/readme.md) | `perf_lab_memory_pressure` | 1 | **~13.5 GiB**, paced random ranges |
| [Healthy full cache](high-bpool/readme.md) | `perf_lab_healthy_cache` | 1, then idle | **~8.9 GiB**, scan once; no fix |

## Platforms

| | Azure SQL Database | SQL Server (on-premises, VM, container) |
|---|---|---|
| Create the lab database | Azure portal or your approved process, in an isolated logical server | `CREATE DATABASE [perf_lab_missing_index];` (exact lab name) on a dedicated test instance; `SIMPLE` recovery is fine |
| Connect | Microsoft Entra (`-G`) | Windows authentication (`-E`), or Entra if the instance is Entra-enabled |
| [diagnose.sql](diagnose.sql) | `sys.dm_db_resource_stats` CPU/IO and database wait stats | Scheduler-monitor CPU per minute and **instance-wide** wait stats |
| Diagnostic permissions | `VIEW DATABASE STATE` / `VIEW DATABASE PERFORMANCE STATE` | `VIEW SERVER STATE` (2019 and earlier) or `VIEW SERVER PERFORMANCE STATE` (2022+) |
| Clean up | Delete the database to stop billing | `DROP DATABASE` after [cleanup.sql](cleanup.sql) |

The signals some labs depend on come from the **size of the target**, not the
SQL. Azure's baseline is 2 vCores and about 10 GiB of engine memory. A
workstation or production-sized server usually has far more, so:

- **Missing index, query antipattern, blocking, deadlocks:** reproduce on any
  SQL Server instance; size does not matter.
- **CPU capacity:** 64 sessions of efficient seeks only saturate a small
  instance. Use a VM or container with 2-4 cores. Do not change processor
  affinity or Resource Governor on a shared instance to imitate it.
- **Memory grants:** each of the 8 sorts asks for roughly 700 MB, so grants
  queue (`RESOURCE_SEMAPHORE`) only when query workspace memory is a few GB.
  Use a dedicated test instance with `max server memory` around 4096 MB.
- **Physical reads, buffer churn, healthy full cache:** these assume a buffer
  pool of about 10 GiB against 9-20 GiB of data. Use a dedicated test instance
  with `max server memory` near 10240 MB (and the same 32 GiB of free disk),
  or the data fits in memory and the expected signal never appears.

Change `max server memory`, cores, or other instance-wide settings only on a
test instance you own, never on a shared or production server, and record the
original values so you can restore them.

## Safety, provisioning, permissions, and cost

1. Create only the chosen **exact database name**, on an isolated Azure SQL
   logical server or a dedicated SQL Server test instance (see
   [Platforms](#platforms)). Do not rename a production database to bypass the
   guards. No provisioning SQL or automatic scaling is supplied. On Azure, allow
   firewall/network access only as needed.
2. The source baseline is provisioned General Purpose standard-series **2 vCores**
   (`GP_Gen5_2`), historically ~5.19 GiB/vCore (~10.38 GiB engine memory).
   This is an assumption, not a current SKU guarantee or buffer pool entitlement.
   For SQL Server, use the [Platforms](#platforms) sizing notes instead.
   Check current limits, quotas, storage pricing and available memory. For the
   large labs allow **at least 32 GiB data maximum size plus log/headroom**, and
   budget setup time, data/log IO, compute and storage costs. Shared elastic pools,
   serverless autoscaling and larger SKUs can invalidate the intended signals.
   No script changes a service objective. Manual scaling costs money and may
   interrupt connections; obtain separate approval and repeat the same workload.
3. Use SSMS with Microsoft Entra authentication, Windows authentication on SQL
   Server, or an approved SQL login, connected
   **directly to the selected database**, not `master`. A disposable lab owner can
   create/drop objects, alter procedures, Query Store and database settings.
   Diagnostics need database performance visibility (`VIEW DATABASE STATE` and,
   where applicable, `VIEW DATABASE PERFORMANCE STATE`); some Azure SQL DMVs need
   an administrator or `##MS_ServerStateReader##`. Stop on permission errors; do not
   grant broad roles automatically. All session workload users need object access.
4. Every supplied SQL file checks its database and an explicit, per-connection
   approval. In **each** new SSMS query window, deliberately run this first,
   replacing the example value with the matrix's exact database name:

   ```sql
   SELECT DB_NAME() AS confirm_disposable_lab_target;
   EXEC sys.sp_set_session_context
       @key = N'performance_lab', @value = N'perf_lab_missing_index';
   ```

   This is an accident guard, not an authorization boundary. Never paste approval
   into an unverified connection. Run complete files, not selected fragments.
   Files are single batches, without `GO`, including guarded dynamic procedure DDL.
   Errors terminate that batch. **Stop immediately on any error**; do not continue
   to later files or bypass guards. Approval does not approve unrelated changes.
5. `01-setup.sql` is a **destructive reset**, dropping the scenario's lab tables.
   Stop all workloads first. Setup enables Query Store with 1-minute intervals;
   memory-grant setup also sets compatibility **130** and clears **this database's**
   procedure cache. Do not copy these settings into a real application database.
   There are no cache flushes, service deployments, monitoring dependencies or kills.
6. Default loop duration is 10 minutes **per session**, checked between statements.
   A statement, lock wait, IO or deadlock detection can overrun that deadline.
   Use a 900-second client timeout for workloads; setup can take considerably
   longer (SSMS unlimited / sqlcmd `-t 0`, attended). Cancellation can leave open
   transactions: after cancelling run `IF @@TRANCOUNT > 0 ROLLBACK;` in that same
   approved window and close it. Do not kill unrelated sessions.

## Execution

Read the exact scenario guide before doing anything. Execute setup once, then
start **separate simultaneous connections** in the stated counts. Serial execution
does not reproduce concurrent demand. For SSMS, enable *Discard results after
execution* for repeated customer lookups; use an additional approved observer
window for [diagnose.sql](diagnose.sql). Do not include an actual plan for the
entire 10-minute loop: obtain one representative query plan separately.

For a single file with sqlcmd, prepend the approval to the file contents in
**one batch/connection** (ordinary `-Q` and `-i` are not combined):

```powershell
# Run from the troubleshoot\performance directory after approving this lab target.
$server = 'YOUR-LAB-SERVER.database.windows.net'
$db = 'perf_lab_missing_index'
$approval = "EXEC sys.sp_set_session_context @key=N'performance_lab', @value=N'$db';"
$sql = $approval + "`n" + (Get-Content .\highcpu-missing-index\01-setup.sql -Raw)
& sqlcmd -S "tcp:$server,1433" -d $db -G -b -r 1 -t 0 -Q $sql
if ($LASTEXITCODE) { throw 'Stop: SQL failed' }
```

For SQL Server with Windows authentication, use `-S YOUR-SERVER\INSTANCE -E`
instead of `-S "tcp:$server,1433" ... -G`.
`-G` requires a sqlcmd build supporting your configured Microsoft Entra integrated
authentication. Test authentication with `SELECT DB_NAME()` first. For SSMS
interactive MFA, prefer the SSMS workflow; do not embed passwords or access tokens.
Keep encryption/certificate validation enabled (do not add `-C` to bypass trust),
except for a local SQL Server lab instance that only has a self-signed certificate.

For the six identical-loop scenarios, optional
[run-workload.ps1](run-workload.ps1) starts real parallel sqlcmd connections using
PowerShell 7. It never sets up, fixes, scales or cleans databases.
`-Authentication` is `Entra` (default, sqlcmd `-G`) or `Windows` (`-E`).
A plain host name connects to `tcp:host,1433`; `HOST\INSTANCE` or `host,port`
is used as given. `-TrustServerCertificate` (sqlcmd `-C`) is only for a local
lab instance with a self-signed certificate.
Examples, **only after setup**:

```powershell
# Azure SQL Database
.\run-workload.ps1 -Server $server -Scenario highcpu-missing-index `
    -Database perf_lab_missing_index -Users 5 -ApproveLab
# Local SQL Server default instance
.\run-workload.ps1 -Server localhost -Authentication Windows -TrustServerCertificate `
    -Scenario highcpu-missing-index -Database perf_lab_missing_index -Users 5 -ApproveLab
```

Keep the process attended. It discards workload result output to Windows `NUL`
(no capture files), reports nonzero exits, and uses a 900-second query timeout.
On a child failure it collects the other already-started workers' bounded exits
before throwing; it does not automatically kill those sessions.
Do not cancel the launcher expecting it to clean up transactions; loop scenarios
have no explicit transactions. Blocking/deadlock sessions use SSMS as documented.
Reduce concurrency/duration initially if needed, recording the changed baseline;
lower scale may not reproduce pressure. Never claim saturation from session count.

## Diagnose, remedy, verify, clean up

Collect comparable before/after observations privately: actual plan for one query,
CPU/elapsed time and `STATISTICS IO`, interval waits/resource usage, grant queue and
Query Store history (allow intervals to complete). [diagnose.sql](diagnose.sql)
is a guarded read-only starting point, not an automatic diagnosis or capture.
Its cumulative wait counters require two samples/deltas; Query Store aggregates
can mix baseline/fixed phases, so compare distinct time windows and plan IDs.
Do not upload query text or data.

Apply only the scenario's separately approved fix, then repeat **the same dataset,
duration, concurrency and query shape**, not a smaller workload. Check correctness,
CPU, reads, latency, throughput, blocking/spills and new write/storage costs.
Memory/capacity cases have manual tradeoffs, not guaranteed single-statement fixes.
The healthy-cache control deliberately has **no remediation**.

Stop and close workload connections before running [cleanup.sql](cleanup.sql) in
the approved lab connection. It drops only the known lab objects in an allowlisted
database. It does **not** disable Query Store, restore compatibility, shrink files,
delete the database or stop billing. Record original settings before setup if you
intend to retain a database; the safest end state is manually deleting the entire
disposable database (through your approved Azure process, or `DROP DATABASE` on
SQL Server), after checking its name.
Never delete a shared server. Verify deletion and remove unneeded lab access.

## Adaptation and validation status

Original lookup predicates, wide-row sort, opposing lock order, random point reads,
paced range reads and scan/idle control are retained. Data generators now guarantee
the requested count without depending on catalog row counts. Placeholder scale
tokens are replaced with editable defaults. Random arithmetic uses `bigint` before
`ABS` to avoid the rare `int` minimum-value overflow. Original runners' temporary
SKU increases, private identifiers and monitoring prerequisites are not included.

**SQL Server 2025 (December 2026):** run on a 32-core, 32 GB Developer edition
instance with the loops shortened to 1 minute and the launcher using
`-Authentication Windows`. Setup, workload, diagnose.sql, fix, repeat, cleanup
and `DROP DATABASE` all completed:

- Missing index: 5,521 calls at ~119 ms CPU and 5,793 reads each, then 3.37
  million calls at 18 µs and 4 reads after the index.
- Query antipattern: 4,467 calls at ~200 ms CPU and 5,793 reads, then 3.36
  million calls at 13 µs and 4 reads after the fix.
- Blocking: three writers waited on the serializable reader (`LCK_M_RIn_NL`,
  `LCK_M_X`); after the fix they finished without waiting.
- Deadlocks: session two was the victim 5 times; 0 after the fix.
- CPU capacity and memory grants ran, but this instance was too large to
  saturate CPU or queue grants (8 grants of ~697 MB fit in ~6 GB of workspace),
  which is why the [Platforms](#platforms) sizing notes exist.
- Physical reads, buffer churn and healthy cache were not run (they need a test
  instance with `max server memory` lowered).

**Azure SQL Database, offline only:** SQL was syntax parsed with the locally installed Microsoft
ScriptDom parser; embedded procedure bodies were parsed separately. Structural
checks cover guards, scenario mappings, links and unresolved tokens. No SQL was
executed against Azure, no Azure resource was contacted or provisioned, and no
Azure reproduction, plan choice, load duration or fix effectiveness has been
runtime validated.
Launcher orchestration was tested with a harmless local executable mock: seven
cases, all six scenario mappings, 22 child processes, exact argument forwarding,
requested peak concurrency (1/3/4/8), and one-child nonzero-exit propagation.
This did not validate live Azure authentication or Azure execution.
Engine version, optimized locking, plan changes and current service limits can
change results. Treat expected symptoms as hypotheses to verify, not test results.
