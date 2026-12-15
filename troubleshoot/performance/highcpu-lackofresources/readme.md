# High CPU: concurrent demand exceeds capacity

Read [common safety, scale and cost](../reproduce.md). Target
**`perf_lab_cpu_capacity`**, isolated provisioned GP 2-vCore baseline.
Setup is destructive, enables Query Store, and creates 1M customers plus two
indexes (~tens of MiB plus log). `@rows` may be reduced (generator maximum 1M).

1. Approve the target; run [01-setup.sql](01-setup.sql) once.
2. Run [02-workload.sql](02-workload.sql) with **64 simultaneous sessions** for
   10 minutes. Use the common PowerShell 7 runner with
   `-Scenario highcpu-lackofresources -Database perf_lab_cpu_capacity -Users 64
   -ApproveLab`; manually opening 64 approved SSMS windows is equivalent but
   cumbersome. A serial loop or one SSMS session is **not** equivalent.
   The source workshop used 200 users; 64 is its Azure runner's safer baseline.
   Increase only with explicit worker-limit/cost approval; do not assume saturation.
3. In an observer run [diagnose.sql](../diagnose.sql). Check CPU %, worker pressure
   and query contribution. Separately execute `SET STATISTICS IO, TIME ON; EXEC
   dbo.getcustomer @tabkey=1;` with an actual plan. Expect an indexed seek plus a
   one-row RID lookup, low per-call reads and no significant grant/read bottleneck.
   Measure throughput as well as latency; client/network overhead can dominate.
4. **No automatic fix or deployment SQL.** If efficient plans plus concurrent
   demand actually exhaust compute, consider application-side admission control,
   caching/batching or fewer round trips. Separately approve a manual Azure compute
   scale-up if necessary, review price/quota, and wait for it to complete. It may
   disconnect sessions; reconnect and reapprove. More indexes are not automatically
   justified by high CPU in this scenario.
5. To test capacity, repeat **the identical 64 sessions, 10 minutes, rows and
   procedure** after the approved compute change; compare throughput, CPU %, reads
   per call and latency. Higher absolute CPU with more throughput can be healthy.
   To test admission control, label the changed concurrency explicitly; it is a
   different experiment, not same-workload proof.
6. Stop/close workers; run [cleanup.sql](../cleanup.sql), then manually remove the
   disposable database or review retained-resource costs. Scaling back is also a
   separately approved operation; no script performs it.

Use incident skill `perf-cpu-capacity` for evidence-based diagnosis and
`fix-sql-labs` for this reproduction. Capacity exhaustion is not guaranteed.
