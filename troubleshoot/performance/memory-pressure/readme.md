# Buffer pool churn: paced rereads

Read [common safety and execution](../reproduce.md). Use only
**`perf_lab_memory_pressure`**, provisioned GP 2-vCore baseline, **at least 32 GiB
data limit plus log/headroom**. Setup defaults to 1,769,000 page-sized rows:
**~13.50 GiB**, approximately `10.38 GiB engine memory * 1.3`.
This is deliberately larger than memory, not a small demonstration table.

1. Approve the target; run [01-setup.sql](01-setup.sql), attended, unlimited setup
   timeout. It drops the table and enables Query Store. Scale `@target_rows` using
   `floor(assumed_engine_GiB * 1.3 * 1024 * 1024 / 8)` only after confirming current
   service limits; batch size must remain `1..100000`. Catalog row counts no longer
   determine size. Smaller scale can eliminate pressure. Actual buffer pool is
   not all engine memory.
2. Once, run [01b-warm-cache.sql](01b-warm-cache.sql) in an approved connection.
   This scans the oversized table; it cannot all stay cached.
3. Start [02-workload.sql](02-workload.sql) in **one approved session** for 10 minutes,
   or the common runner with `-Scenario memory-pressure -Database
   perf_lab_memory_pressure -Users 1 -ApproveLab`. It reads random **1,000-page
   ranges** with a **500-ms pause**. These are valid defaults replacing original
   runner tokens. `@range_pages` must be positive and less than the row count.
   Keep the pause when comparing: this is paced churn, not the 48-user IO test.
4. Observe with [diagnose.sql](../diagnose.sql), repeat interval physical-read and
   wait samples and, if accessible, page life expectancy/churn counters. Correlate
   repeated physical reads with working-set size and latency; full memory alone
   does not mean pressure. Inspect one range count actual plan/IO. The primary key
   already supports the range. Higher concurrency may turn this into an IO test.
5. **No blanket cache clear, shrink or automatic scale-up.** Proposed remedies:
   reduce the application's hot working set, avoid repeated broad reads, or
   separately approve more memory after cost/quota review. A narrow index can
   optimize this synthetic count-only query, but changes the cache-footprint
   experiment; do not claim that fixes a real payload-reading application.
6. After an approved manual capacity change, reconnect/reapprove, warm once, then
   repeat **the same table, one session, 1,000-page ranges, 500-ms pause and ten
   minutes**. Compare rereads, waits, CPU, throughput and latency, not memory %
   alone. If working set/pace is changed instead, label it a separate experiment.
7. Stop/close workers; run [cleanup.sql](../cleanup.sql), then follow common manual
   database deletion/cost instructions. No script returns a scaled SKU.

Incident skill: `perf-buffer-churn`; reproduction skill: `fix-sql-labs`.
Source pilot pressure thresholds are not portable guarantees.
