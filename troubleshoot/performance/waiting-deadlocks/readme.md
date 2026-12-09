# Waiting: deadlocks from opposite access order

Read [common safety and execution](../reproduce.md). Exact target:
**`perf_lab_deadlocks`**, isolated GP 2-vCore baseline. Setup creates two tiny
stand-ins for the workshop's Address/Customer tables; no AdventureWorks dependency.
It destructively resets those tables and enables Query Store.

1. Approve the target; run [01-setup.sql](01-setup.sql) once.
2. Start [02-session-one.sql](02-session-one.sql) in approved window A, and
   [03-session-two.sql](03-session-two.sql) in approved window B **within five
   seconds of each other**. Use **two simultaneous sessions**, 10 minutes each,
   query timeout 900 seconds. A takes Address then Customer (10-second pause),
   B takes Customer then Address (5-second pause). Each iteration rolls back.
   A serial run cannot create the cycle.
3. A third approved observer may run [diagnose.sql](../diagnose.sql).
   Both scripts count **1205** victims and completed iterations, retrying only the
   expected 1205. All other errors are rethrown: stop the other worker and
   investigate. The loop checks its deadline between transactions, so it may
   finish after ten minutes plus lock/detection time. The client timeout bounds it.
4. Victim counts prove this batch received 1205; they do not supply a deadlock
   graph. If an already-approved Azure SQL database-scoped Extended Events
   deadlock capture exists, inspect its graph to verify both owners/waiters and
   opposite resources. No capture is created here. Query Store waits and a
   transient lock snapshot alone cannot reconstruct a complete deadlock graph.
5. Let both finish. With separate fix approval, keep original A and replace B with
   [04-fixed-session-two.sql](04-fixed-session-two.sql), starting within five seconds
   again. Both now update Address **before** Customer, using the same rows,
   update values, 10-/5-second pauses, rollbacks and ten-minute duration.
   Do not run old B too. This is a practical consistent-order rewrite; deadlock
   retries alone mitigate symptoms, not the cycle.
6. Compare both runs' victim counts, completed iterations and wait times.
   Expect this two-resource cycle to disappear; normal blocking can remain and
   other real-world deadlocks are still possible. Check Address 25 remains
   `Redmond`, Customer 19 remains `Orlando` because all mutations rolled back.
   Do not shorten pauses/concurrency and claim same-workload proof.
7. If cancelled, roll back any transaction in each affected connection before
   closing it. Then run [cleanup.sql](../cleanup.sql) in the approved target and
   follow common manual database deletion/billing instructions.

Incident skill: `perf-deadlocks`; lab skill: `fix-sql-labs`. No automatic kills,
deadlock priority changes or permanent data edits are required.
