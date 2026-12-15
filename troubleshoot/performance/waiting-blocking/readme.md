# Waiting: head blocker and three blocked writers

Read [common safety and execution](../reproduce.md). Exact target:
**`perf_lab_blocking`**, isolated GP 2-vCore baseline. This tiny three-row lab is
not capacity dependent. Setup resets the table and enables Query Store.

1. Approve target and run [01-setup.sql](01-setup.sql) once.
2. Open **five distinct approved SSMS windows**, timeout 900 seconds or unlimited:
   - A: start [02-lead-blocker.sql](02-lead-blocker.sql) **first**. After its SELECT
     returns three rows, it holds a serializable transaction **10 minutes 30 seconds**.
   - B: start [03-blocked-insert.sql](03-blocked-insert.sql).
   - C: start [04-blocked-update.sql](04-blocked-update.sql).
   - D: start [05-blocked-delete.sql](05-blocked-delete.sql).
   - E: after at least 10 seconds, run [diagnose.sql](../diagnose.sql).
   Start B/C/D promptly while A is still waiting. Each writer first waits five
   seconds and rolls its operation back after getting locks. Serial runs fail to
   reproduce the blocking. A's serializable read retains shared/key-range locks
   even when the database normally uses RCSI.
3. Expect B/C/D to show lock waits and A as a head blocker (possibly via another
   blocked request), with low useful CPU. Inspect `sys.dm_tran_locks` filtered to
   these session IDs if permitted. Identify the **open transaction**, not just the
   current `WAITFOR`. Record session IDs and blocking chain; do not kill them.
   All four operations eventually roll back, preserving the original three rows.
4. Let A roll back and all writers finish. For cancellation, a client attention
   may bypass TRY/CATCH: run `IF @@TRANCOUNT > 0 ROLLBACK;` in that same window,
   reset `SET TRANSACTION ISOLATION LEVEL READ COMMITTED;`, and close it.
5. After fix approval, repeat the **same A/B/C/D workload and order**, but use
   [07-fixed-lead-blocker.sql](07-fixed-lead-blocker.sql) for A. It reads and
   releases the transaction **before** the same think-time delay. This is a
   concrete transaction-scope fix, not a session kill or isolation downgrade.
   Do not run original A as well.
6. Observe with E over the same window. Expect writers to finish shortly after
   their five-second startup delays rather than wait ten minutes. Compare waits
   and latency and confirm rows 1/2/3 are unchanged. Fixing scope may require
   application correctness changes in real code; do not move necessary atomic
   work outside a transaction blindly. RCSI does not override explicit SERIALIZABLE.
7. After fixed A finishes, stop/close workers and run [cleanup.sql](../cleanup.sql).
   Follow common manual database deletion/billing instructions.

Incident skill: `perf-blocking`; lab skill: `fix-sql-labs`. No captured incident
or live validation is included.
