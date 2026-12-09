# Healthy control: full buffer pool, then idle

Read [common safety/cost/approval](../reproduce.md). Use only
**`perf_lab_healthy_cache`**, provisioned GP 2-vCore baseline and **at least 32 GiB
data limit plus log/headroom**. This control allocates **~8.85 GiB (~8.9 GiB)**:
1,160,000 rows, one 7,000-byte payload per ~8-KiB leaf page.
The rounded default is near 85% of historical ~10.38-GiB engine memory, **not**
85% of guaranteed buffer pool. The source runner's table could itself exceed
usable buffer pool; a full cache can still be healthy when left idle.

1. Approve this target, then run [01-setup.sql](01-setup.sql) once, attended with
   unlimited setup timeout. It drops the table and enables Query Store. Adjust
   `@target_rows` for a smaller lab if needed: approximate GiB =
   `target_rows * 8 / 1024 / 1024`; batch size must stay `1..100000`.
   If demonstrating a repeat scan that fits, size to **measured usable cache**,
   not total documented memory, and record the changed baseline.
2. Run [02-fill-cache.sql](02-fill-cache.sql) in **one approved connection, once**.
   This finite scan reads every payload; it is not a ten-minute loop. Let it finish,
   then **leave the database idle for 10 minutes**. Do not run competing workloads.
   Scan duration is data/service dependent; the client timeout is the safety bound.
3. In a separate approved observer, sample [diagnose.sql](../diagnose.sql) sparingly.
   High cached MB/memory usage should coexist with low idle CPU/IO, no active
   rereading workload, no grant queue and no blocked users. Cached pages can be
   reclaimed by the engine; memory need not return to zero. Do not mistake setup
   or scan IO for ongoing pressure. On a shared/variable service the idle outcome
   may differ; investigate rather than forcing the expected conclusion.
4. **No fix.** Do not clear cache, cap memory, shrink, add indexes or scale simply
   because memory % is high. This is the negative control against that mistake.
   Verification means comparing scan versus idle windows and confirming lack of
   churn/user-latency symptoms. An optional identical second scan tests residency
   only if sized to fit; with the default size it may reread, so it is not proof
   that idle full cache is unhealthy.
5. Stop/close the scan connection; run [cleanup.sql](../cleanup.sql) only when
   finished observing. Dropping the table changes the control; then follow common
   manual database deletion/billing instructions.

Incident assessment skill: `perf-healthy-cache`; reproduction skill:
`fix-sql-labs`. High memory is not itself an incident.
