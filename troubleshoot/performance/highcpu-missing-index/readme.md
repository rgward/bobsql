# High CPU: missing index

Read [common safety, approval and execution](../reproduce.md) first.
Target **`perf_lab_missing_index`**, provisioned GP 2-vCore baseline. Setup creates
1,000,000 customers in a heap (~tens of MiB, plus log/headroom); `@rows` may be
reduced from 1,000,000 (maximum supported by this generator). Lower counts may not
produce noticeable CPU. Setup drops the table and enables 1-minute Query Store.

1. Approve this exact target in an SSMS window; run [01-setup.sql](01-setup.sql)
   once with no other workload connected.
2. In **five separate approved windows**, start [02-workload.sql](02-workload.sql)
   nearly simultaneously; each loops 10 minutes. Discard SSMS results. Alternatively
   use the common runner with `-Scenario highcpu-missing-index -Database
   perf_lab_missing_index -Users 5 -ApproveLab`.
3. During load use a sixth approved observer and [diagnose.sql](../diagnose.sql).
   Correlate sustained CPU and query contribution, not a missing-index hint alone.
   In the observer, obtain one actual execution plan and measurements:

   ```sql
   SET STATISTICS IO, TIME ON;
   EXEC dbo.getcustomer @tabkey = 1;
   SET STATISTICS IO, TIME OFF;
   ```

   Expect a heap scan with many logical reads for one matching row; verify rather
   than assume. Client/result consumption can also limit throughput.
4. Let all workers finish. With separate fix approval, run
   [03-fix.sql](03-fix.sql): add the predicate-key nonclustered index. This matches
   the source remedy; one-row RID lookup is acceptable here. Index creation takes
   space, log and locks; this lab deliberately does not require online/resumable DDL.
5. Repeat the **same five sessions, ten minutes, million rows and predicate**.
   Compare a separate Query Store interval and the single-call plan/IO/time.
   Expect seek + lookup and lower reads/CPU per call; higher throughput can still
   use CPU. Confirm the same customer row is returned. Evaluate write/index costs.
6. Stop/close workers, then run [cleanup.sql](../cleanup.sql) in the approved target.
   It drops lab objects, not Query Store or billing resources. Follow the common
   database-deletion/cost instructions. To reproduce the fault again, setup is a
   destructive reset, not a production rollback plan.

Incident investigation skill: `perf-cpu-missing-index`. Reproduction skill:
`fix-sql-labs`. No live reproduction or fix result is claimed.
