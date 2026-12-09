# SQL troubleshooting

Start with the symptom, establish the cause from measurements, and verify any
approved change against a comparable baseline.

| Area | Starting point |
| --- | --- |
| CPU, blocking, deadlocks, query memory, read IO, and buffer pool behavior | [Performance scenarios and skills](performance/readme.md) |
| Unexpected tempdb data-file or transaction-log growth | [tempdb diagnostics](tempdb/readme.md) |

These are diagnostic guides, not autonomous remediation agents. Read platform,
permission, and safety requirements before executing scripts. Keep production
captures and credentials out of this public repository.
