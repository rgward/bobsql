# SQL troubleshooting

Start with the symptom, establish the cause from measurements, and verify any
approved change against a comparable baseline.

| Area | Starting point |
| --- | --- |
| CPU, blocking, deadlocks, query memory, read IO, and buffer pool behavior | [Performance scenarios and skills](performance/readme.md) |
| Learn by reproducing performance problems in disposable Azure SQL databases | [Fix SQL with Bob standalone labs](performance/labs/readme.md) |
| Unexpected tempdb data-file or transaction-log growth | [tempdb diagnostics](tempdb/readme.md) |

Incident guides are diagnostic, not autonomous remediation agents. Reproduction
labs are a separate, explicitly approved learning workflow, never production
diagnostics. Read platform, permission, and safety requirements before executing
scripts. Keep production captures and credentials out of this public repository.
