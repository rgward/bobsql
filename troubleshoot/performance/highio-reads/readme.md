# High physical read IO: oversized random working set

Read [common safety/cost/approval](../reproduce.md) first. Use
**`perf_lab_read_io`**, provisioned GP 2-vCore baseline, **at least 32 GiB data
limit plus log/headroom**. This is a large allocation: 2,600,000 rows of `char(7000)`,
roughly one row per 8-KiB leaf page, **~19.84 GiB (~20 GiB)** before overhead.
It intentionally exceeds the historical ~10.38-GiB engine memory. Actual buffer
pool capacity is lower and variable; verify your service's current limits.

1. Approve this target and run [01-setup.sql](01-setup.sql) once, attended, with
   an unlimited setup timeout. It drops the table and enables Query Store. Log
   rate limits may make loading slow; no temporary compute upgrade is performed.
   To scale down, edit `@target_rows`; table GiB is approximately
   `target_rows * 8 / 1024 / 1024`. Batch size must stay in `1..100000`.
   A table that fits in memory no longer represents this IO experiment.
2. Start [02-workload.sql](02-workload.sql) in **48 simultaneous sessions**, ten
   minutes each. Prefer the common runner with `-Scenario highio-reads -Database
   perf_lab_read_io -Users 48 -ApproveLab`. Point reads assign the payload to a
   variable (no 7-KiB result per loop). This preserves random clustered lookups;
   checksum arithmetic is overflow-safe. Do not substitute sequential scans.
3. Use a separate approved observer and [diagnose.sql](../diagnose.sql). Correlate
   physical reads, `PAGEIOLATCH_*`, data-IO utilization and CPU. For interval read
   latency, sample `sys.dm_io_virtual_file_stats(DB_ID(), NULL)` twice and compute
   delta `io_stall_read_ms / num_of_reads` (guard zero delta); lifetime averages do
   not prove current latency. Inspect one point-lookup actual plan and
   `STATISTICS IO/TIME`. Expect a clustered seek, not a missing-index scan.
4. **No automatic remedy SQL.** The selected payload is the entire wide row; an
   extra payload-covering index duplicates the working set, not a useful fix.
   Consider application caching, narrowing fetched data/schema, locality, or a
   separately approved manual move to more memory/IO capacity after price/quota
   review. Storage/IO and cache capacity are distinct; diagnose before scaling.
5. After any manual capacity change, wait for stability and reconnect/reapprove.
   Repeat **the same 2.6M rows, 48 sessions, random payload lookups and 10 minutes**.
   Compare physical reads/s, read latency, IO %, throughput, CPU and p95 request
   latency where available. Record cold/warm phases; more throughput can keep IO
   busy even when individual requests improve. Reduced rows is a different test.
6. Stop/close workers and run [cleanup.sql](../cleanup.sql). Dropping data does not
   shrink allocated files or end billing; follow common manual deletion guidance.

Incident skill: `perf-read-io`; lab skill: `fix-sql-labs`. No IO threshold or
observed source latency is guaranteed on another service.
