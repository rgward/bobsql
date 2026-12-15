# Waiting: concurrent wide-row sort memory grants

Read [common safety, execution and cost](../reproduce.md). Use only
**`perf_lab_memorygrant`**, isolated provisioned GP 2-vCore baseline.
Setup creates 1M rows with a padded `char(500)` field (~0.5 GiB heap plus index,
log, sort/tempdb and remediation headroom; allow several GiB). `@rows` may be
reduced from 1M; the generator's maximum is 1M and small loads may not queue grants.

**Special configuration:** destructive setup sets compatibility **130**, clears
this database's procedure cache, and enables 1-minute Query Store. Record original
compatibility/Query Store settings if retaining the database. Disabling newer
memory grant feedback does **not** guarantee an undersized grant or a spill.
Do not copy the compatibility downgrade into an application database.

1. Approve this exact target and run [01-setup.sql](01-setup.sql) once.
2. Start [02-workload.sql](02-workload.sql) in **eight simultaneous approved
   sessions**, 10 minutes each; use common runner `-Scenario waiting-memorygrant
   -Database perf_lab_memorygrant -Users 8 -ApproveLab` if convenient.
   The source's `customer_date < GETDATE()` and full wide-row
   `ORDER BY customer_date, customer_type` are retained. Assignment to variables
   avoids sending ~500 MB of rows per execution to clients. Do not remove the
   ordering, narrow the row or use a serial run to stand in for parallel pressure.
3. Use a ninth approved observer and [diagnose.sql](../diagnose.sql).
   Look specifically for `grant_time IS NULL`, requested versus granted/used
   memory, `RESOURCE_SEMAPHORE` waits and execution concurrency. A sort can consume
   grants without spilling; a spill alone does not prove a grant queue. Capture
   an actual plan for **one** copy of the exact SELECT, with the same variable
   declarations, and `STATISTICS IO/TIME`. Check sort presence, memory grant and
   spill warnings. An optimizer may choose differently; verify it actually sorts.
4. Let workers finish. With separate fix approval run [03-fix.sql](03-fix.sql).
   Its covering index `(customer_date, customer_type) INCLUDE(customer_id)` can
   provide the filter/order and all projected values without a full sort.
   It has a wide 500-byte key: substantial storage, log, build blocking and write
   maintenance costs. This is a lab demonstration, not a blanket production
   recommendation. Build it only after stopping workload sessions.
5. Repeat **identical eight sessions, million rows, SELECT and ten minutes** at
   compatibility 130, and compare actual plan, grant queue, spills, logical reads,
   CPU, throughput and elapsed time in distinct intervals. Confirm row eligibility
   and projections are unchanged; variable assignment returns only the final
   values and tie ordering is not deterministic. Expect an ordered index access
   path and reduced grant need only if the actual chosen plan supports that.
6. If the index is unsuitable, propose reducing application concurrency, narrowing
   required data, current-compatibility grant feedback after regression testing,
   or manual compute scaling with separate cost approval. These change different
   variables; do not make all changes at once or present them as measured fixes.
7. Stop/close workers and run [cleanup.sql](../cleanup.sql). It removes objects,
   **not compatibility 130 or Query Store**. Prefer approved deletion of the
   entire disposable database; otherwise manually restore the recorded settings
   after separate approval and verify them. Follow common billing instructions.

Incident skill: `perf-memory-grants`; lab skill: `fix-sql-labs`. No specific grant
size, spill, queue length or runtime success has been validated online.
