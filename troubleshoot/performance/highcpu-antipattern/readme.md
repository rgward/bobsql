# High CPU: parameter-type antipattern

Read [common safety and execution](../reproduce.md). Use only
**`perf_lab_antipattern`**, GP 2-vCore baseline, 1M customers (~tens of MiB plus
two indexes/log). `@rows` in setup can be reduced, not increased beyond 1M with
this generator. Setup destructively resets the table and enables Query Store.

1. Approve the exact database and run [01-setup.sql](01-setup.sql) once.
   The indexed column is `nvarchar(10)`, but the procedure parameter is `int`.
2. Start [02-workload.sql](02-workload.sql) in **five simultaneous approved
   sessions**, 10 minutes each (discard results), or run the common runner with
   `-Scenario highcpu-antipattern -Database perf_lab_antipattern -Users 5 -ApproveLab`.
3. Observe with [diagnose.sql](../diagnose.sql). Capture one actual plan separately:

   ```sql
   SET STATISTICS IO, TIME ON;
   EXEC dbo.getcustomer_byid @customer_id = 1;
   SET STATISTICS IO, TIME OFF;
   ```

   Look for column-side `CONVERT_IMPLICIT(int, customer_id, ...)`, scans and CPU.
   Data type precedence explains why an index alone does not fix this comparison.
4. After workers finish and separate approval, run [03-fix.sql](03-fix.sql) to
   change the parameter to `nvarchar(10)`, matching the column. In real clients
   also bind an explicitly sized Unicode parameter, e.g. `N'1'`; do not cast the
   indexed column. This synthetic data contains numeric IDs only; real string IDs
   such as `N'01'` may have different intended semantics, so validate the contract.
5. Repeat the **unchanged** five-session workload and single-call measurements.
   The integer literal is now converted at the procedure boundary, not per stored
   row; it still returns customer `1`. Confirm the actual plan seeks and compare
   CPU/reads/latency/throughput in distinct intervals. Do not compare unlike loads.
6. Stop/close all workers and run [cleanup.sql](../cleanup.sql); then follow common
   manual database deletion/billing instructions. Setup resets the bad signature
   for another approved reproduction.

Incident skill: `perf-cpu-antipattern`; lab skill: `fix-sql-labs`.
Expected behavior is not a measured result.
