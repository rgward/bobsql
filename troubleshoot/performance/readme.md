# Performance troubleshooting

Evidence-first starting points for SQL Server and Azure SQL incidents. These
guides do not call database agents, deploy resources, generate load, or apply
fixes. They are an initial framework to extend with Bob's troubleshooting
experience, not a claim that every possible cause is covered.

## Learn with Fix SQL with Bob

The [standalone performance labs](reproduce.md) for Azure SQL Database and SQL
Server 2025 let you reproduce these nine scenarios in disposable databases, diagnose the cause, evaluate a suggested
solution, compare the same workload, and clean up. They are adapted from
database-agent testing scenarios but require no database agent or monitoring
preview. The [fix-sql-labs skill](../../.github/skills/fix-sql-labs/SKILL.md)
guides lab execution separately from the incident-diagnosis skills below.

Lab setup can destroy lab objects; workloads deliberately create resource
pressure, blocking, or deadlocks. Large memory/IO labs need substantial space,
Azure provisioning/scaling is billable, and on SQL Server some labs need a
small or memory-capped test instance. Read the lab prerequisites and
approve the target and operations first. **Never run reproduction scripts in a
production database.** The incident procedure below remains read-only unless a
specific change is separately approved.

## Choose a symptom

| Incident guide | Diagnostic skill | Separate disposable lab |
| --- | --- | --- |
| [High CPU: missing index](#high-cpu-missing-index) | `perf-cpu-missing-index` | [Missing index](highcpu-missing-index/readme.md) |
| [High CPU: query antipattern](#high-cpu-query-antipattern) | `perf-cpu-antipattern` | [Parameter type mismatch](highcpu-antipattern/readme.md) |
| [High CPU: compute capacity](#high-cpu-compute-capacity) | `perf-cpu-capacity` | [Compute capacity](highcpu-lackofresources/readme.md) |
| [Blocking](#blocking) | `perf-blocking` | [Lead blocker](waiting-blocking/readme.md) |
| [Deadlocks](#deadlocks) | `perf-deadlocks` | [Transaction access order](waiting-deadlocks/readme.md) |
| [Memory grants](#memory-grants) | `perf-memory-grants` | [Concurrent sorts](waiting-memorygrant/readme.md) |
| [Physical read IO](#physical-read-io) | `perf-read-io` | [Random reads](highio-reads/readme.md) |
| [Buffer pool churn](#buffer-pool-churn) | `perf-buffer-churn` | [Working-set pressure](memory-pressure/readme.md) |
| [Full but healthy cache](#full-but-healthy-cache) | `perf-healthy-cache` | [Healthy-cache control](high-bpool/readme.md) |

## Common procedure and safety

1. Establish the approved target, product/build, database, service tier, incident
   window and time zone, affected operation, recent changes, and expected versus
   observed latency/throughput. Confirm the symptom is happening now or use
   retained evidence from the incident. Do not invent connections or results.
2. Obtain approval for read-only collection. Monitoring has overhead. Prefer
   existing monitoring and short, bounded captures; no automatic polling loop.
   Never start a reproduction workload merely because a skill was selected.
3. Use the platform-specific collection below. Capture two comparable samples
   roughly 30-60 seconds apart when appropriate. For cumulative counters, compute
   deltas over actual elapsed time, discard negative/reset deltas, and reject
   comparisons spanning restarts. Session IDs alone are not stable identities:
   correlate login time and request start time. A completed request can disappear
   between samples. Capture absence is not evidence that an incident never happened.
4. Separate observation, hypothesis, and confirmed cause. A wait type, warning,
   high memory percentage, or index suggestion alone does not establish cause.
5. Request explicit approval before changing indexes, code, compatibility level,
   configuration, compute size, sessions, transactions, or workload concurrency.
   No cache clearing, restart, shrinking, or session termination as a first step.
   Consider rollback duration, write overhead, storage, and billing.
6. Verify one change at a time under comparable workload, parameters, concurrency,
   data, and cache conditions. Check correctness, latency, throughput, CPU, reads,
   waits, and relevant side effects. Do not promise numerical improvements.

### SQL Server 2019+ and Azure SQL Managed Instance

Run [snapshot.sql](snapshot.sql) from the affected **user database** using an
approved SSMS/sqlcmd connection. It is read-only and has no SQL-text, input-buffer,
or plan capture. It collects instance-wide requests, open-transaction sessions,
memory grants, raw performance counters, and file IO for the current database.
Instance-wide visibility is needed to follow blockers across databases.

It requires `VIEW SERVER STATE` and, on SQL Server 2022+, additionally
`VIEW SERVER PERFORMANCE STATE`. Managed Instance requires `VIEW SERVER STATE`.
The guard deliberately rejects narrower permissions rather than reporting
incomplete observations as healthy. Stop on permission or platform errors and
report them; do not remove guards to force execution.

The script does **not** support Azure SQL Database, Fabric, Synapse, or SQL Server
before 2019. It does not collect deadlock graphs, historical plans, query text,
actual plans, OS CPU, or Query Store history. Do not infer their contents from
the snapshot. No live database execution is implied by shipping this kit.

### Azure SQL Database

Do not run snapshot.sql here. Use an approved connection to the affected user
database and product-supported database-scoped diagnostics:

- Azure Monitor and `sys.dm_db_resource_stats` for timestamped CPU, data IO,
  log-write and memory percentages relative to that database's limits.
- Query Store, **if already enabled and collecting**, for incident-interval
  runtime statistics and retained plans; check capture gaps and read-only state.
- Supported views such as `sys.dm_exec_query_memory_grants` and
  `sys.dm_io_virtual_file_stats(DB_ID(), NULL)` where permissions permit.
  Request/session visibility can be restricted; do not assume instance-wide
  visibility or treat an empty result as no activity.
- Existing database-scoped Extended Events deadlock captures, if available.

Check each view's documented tier-specific permissions, including server or
Microsoft Entra administrator / `##MS_ServerStateReader##` requirements on tiers
where database permissions alone do not suffice. Ask the administrator for an
approved collection rather than granting permissions yourself. Do not enable
Query Store, Extended Events, or performance-monitoring previews automatically.
Do not apply these Azure SQL Database assumptions to Fabric or Synapse.

### Private plans, SQL text, and deadlock evidence

When metadata alone cannot identify the cause, request a separately approved,
private capture of the relevant query, parameter types, plan, Query Store
interval, or deadlock graph. These can contain literals, business data, host
names, identities, or secrets. Do not write raw captures into this repository.
Use existing telemetry before proposing new instrumentation; new Extended
Events sessions or actual-plan collection need scope, overhead, retention, and
cleanup approval. Never execute a production query solely to obtain its plan.

## High CPU: missing index

**Observe:** Establish that database-engine CPU, rather than only host CPU or
elapsed time, is elevated. Identify queries contributing CPU during the incident
using approved Query Store history or private live captures.

**Investigate:** Examine the relevant plan, predicates, row estimates versus
actuals when available, table/index definitions, logical reads, and execution
frequency. Determine whether a large scan is avoidable for that workload.
Use the plan's index suggestion only as a hypothesis; compare existing indexes,
key order, included columns, selectivity, and update cost.

**Wrong turns:** Every scan needs an index; implement all missing-index hints;
rank CPU by a single request's lifetime total without an interval.

**Next action and verification:** Propose a specific index only after evidence
supports it and approval is obtained. Under comparable conditions compare CPU,
reads, duration, result correctness, write performance, storage, and maintenance
cost. Online/resumable support depends on version, edition, and operation.

## High CPU: query antipattern

**Observe:** A repeatable CPU-heavy query performs excessive reads or processing
even though a potentially useful index exists.

**Investigate:** Compare application and procedure parameter types with column
types, lengths, and collations. Inspect the plan for implicit conversions on
the column, non-sargable expressions, and estimate errors. Determine whether
the conversion actually prevents efficient access; a warning alone is not proof.
Consider parameter sensitivity and changed data distributions as alternatives.

**Wrong turns:** Add another index before inspecting the predicate; assume every
conversion warning explains CPU; alter types without checking application behavior.

**Next action and verification:** Propose a compatible type/predicate correction.
Verify result semantics, application bindings, representative parameter values,
plan access, CPU, reads, and latency. Do not automatically recompile or clear cache.

## High CPU: compute capacity

**Observe:** CPU saturation and degraded latency coincide with concurrent demand,
including efficient indexed requests rather than one obvious expensive scan.

**Investigate:** Compare interval CPU, execution frequency, throughput, runnable
work, concurrency, and service limits. Check expensive queries, plan regressions,
background work and host contention before concluding there is insufficient
capacity. Efficient individual plans do not prove an optimal application workload.

**Wrong turns:** Scale on one CPU spike; assume more vCores fix blocking;
compare before/after runs with different concurrency or cache conditions.

**Next action and verification:** Consider demand reduction, workload scheduling,
or an explicitly approved capacity change. Record cost and platform disruption
risks. Compare throughput and percentile latency as well as CPU percentage;
percentages across service tiers have different denominators.

## Blocking

**Observe:** Slow requests wait on locks, often with low CPU. Record requests,
blocking_session_id, waits, request age, and open-transaction sessions.

**Investigate:** Follow the chain to its head; the head can be sleeping with an
open transaction and absent from active requests. Correlate transaction age,
application behavior, isolation, and approved lock evidence. Negative blocker IDs
are special engine states, not killable session IDs. Cross-database blockers or
limited visibility can leave a chain incomplete.

**Wrong turns:** Kill every waiter; assume the longest running request is the
head blocker; claim a sleeping session is harmless.

**Next action and verification:** Coordinate with the application owner to
complete or roll back the transaction safely. Termination needs explicit approval.
Recheck chain clearance, rollback, transaction age, and application latency.
For long-term transaction design or isolation changes, test correctness and
version-store impact. See [versioning labs](../../examples/sqlversioning/README.md).

## Deadlocks

**Observe:** Application error 1205 or a recorded deadlock event. Current waits
alone cannot reconstruct a deadlock that has already been resolved.

**Investigate:** Obtain a private graph from existing Extended Events or retained
telemetry. Identify victim, participants, resources, lock modes, transaction
boundaries, isolation and access order. Opposite table order is one cause, not
the only one; key, exchange, and other resource dependencies need their own evidence.

**Wrong turns:** Diagnose from one blocked-request snapshot; treat retry as a
root-cause fix; assume all deadlocks involve two tables.

**Next action and verification:** Propose evidence-supported access-order,
transaction-scope, indexing, or isolation changes. Confirm transaction correctness
and compare deadlock rate and latency under representative concurrency. A short
deadlock-free interval is not proof of elimination; use an agreed observation window.

## Memory grants

**Observe:** RESOURCE_SEMAPHORE waits, queued grants, or sort/hash spill evidence.
These are distinct: a spill is not proof of a pending grant, and buffer pool
occupancy is not query-grant pressure.

**Investigate:** Compare requested, required, granted, used and maximum-used grant
KB by session/request. Inspect concurrency, estimates, row width, sorts, hashes,
and approved plan spill warnings. Used memory on an in-flight query is not its
final peak. Check pool/tier limits and distinguish compilation memory waits.

**Wrong turns:** Increase all grants; assume more memory always fixes an estimate
error; promise feedback at every compatibility level.

**Next action and verification:** Evaluate estimate/predicate fixes, indexing that
avoids a sort, or concurrency changes. Memory grant feedback eligibility varies
by version, execution mode, compatibility level and configuration; check support
before proposing it. Compatibility changes need regression testing. Compare
grant waits, spills, CPU, throughput and latency, including repeated executions.
For tempdb impact use the [tempdb guide](../tempdb/readme.md).

## Physical read IO

**Observe:** Sustained physical reads, elevated interval read latency, and
PAGEIOLATCH waits occur together during a slow workload.

**Investigate:** For each file compute delta(io_stall_read_ms) /
delta(num_of_reads) only when reads increased. Also compare read bytes/second,
IOPS, file type and platform limits. Correlate working-set changes, cache misses,
read-ahead, and query read volume. File counters are cumulative; lifetime averages
hide incidents. Separate PAGEIOLATCH (IO) from PAGELATCH (in-memory contention).

**Wrong turns:** Blame storage on a wait name alone; interpret read stalls with no
reads as latency; add per-file averages without weighting by read counts.

**Next action and verification:** Reduce unnecessary reads or evaluate storage,
memory, or tier capacity with the responsible owner. Compare physical/logical
reads, interval latency, throughput and query duration. A cold-cache comparison
must not be presented as an equivalent warm-cache test.

## Buffer pool churn

**Observe:** Repeated rereads and cache turnover accompany a working set that
does not stay resident; high occupancy is only context.

**Investigate:** Correlate page life expectancy trends, page reads, lazy writes,
free-list stalls, active workloads, physical IO, and available memory. SQL Server
counter rates need interval deltas for cumulative rate counters; PLE is a gauge,
not a per-second delta. Consider NUMA nodes and external/OS memory pressure.
Azure service memory percentages are not equivalent to host memory usage.

**Wrong turns:** Use a universal PLE threshold; equate occupancy with pressure;
confuse grant queues with data-cache turnover.

**Next action and verification:** Reduce unnecessary working-set demand or assess
memory capacity with approval. Compare rereads, turnover, IO, and latency under
the same active workload. Do not clear the cache to make memory percentage fall.

## Full but healthy cache

**Observe:** Memory remains occupied after activity, but there is no corresponding
churn, sustained reread load, grant queue, or user-facing performance degradation.

**Investigate:** Correlate occupancy with workload, turnover and IO over a useful
window. Check OS/platform pressure separately; an idle database alone cannot
prove that the whole host is healthy. Do not manufacture activity to test it.

**Wrong turns:** Diagnose from memory percentage alone; restart or clear cache;
recommend scaling simply to lower utilization.

**Next action and verification:** If evidence supports healthy caching, no
corrective change is needed. State what was observed and what was not measured.
Recheck during representative activity if the reported incident occurred elsewhere
in time. Incomplete permissions or missing telemetry mean unknown, not healthy.

## Report format

Return product/build/tier, target and visibility scope, sample times and resets;
observed symptom and impact; measurements supporting/rejecting each hypothesis;
missing evidence; one proposed action with approval and rollback requirements;
and comparable verification measurements. Mark statements as observed,
hypothesized, or verified. Never claim a fix from a lab description.

## References

- [High CPU troubleshooting](https://learn.microsoft.com/troubleshoot/sql/database-engine/performance/troubleshoot-high-cpu-usage-issues)
- [Blocking troubleshooting](https://learn.microsoft.com/troubleshoot/sql/database-engine/performance/understand-resolve-blocking)
- [Deadlocks guide](https://learn.microsoft.com/sql/relational-databases/sql-server-deadlocks-guide)
- [Memory grant troubleshooting](https://learn.microsoft.com/troubleshoot/sql/database-engine/performance/troubleshoot-memory-grant-issues)
- [IO troubleshooting](https://learn.microsoft.com/troubleshoot/sql/database-engine/performance/troubleshoot-sql-io-performance)
- [Azure SQL monitoring with DMVs](https://learn.microsoft.com/azure/azure-sql/database/monitoring-with-dmvs)
- [Secret handling](../../SECRET-SCANNING.md)
