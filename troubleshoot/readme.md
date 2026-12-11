# Fix SQL with Bob

## [Performance](performance/readme.md)

Choose the symptom you see: high CPU, blocked queries, deadlocks, memory waits,
or slow reads. Each scenario explains what to check and how to tell whether a
change helped.

Want to try one? [Reproduce high CPU from a missing index](performance/highcpu-missing-index/readme.md),
add the index, and compare the reads before and after. Run reproduction scripts
only in a disposable Azure SQL database, never in production.

## [tempdb growth](tempdb/readme.md)

If tempdb data files or the transaction log keep growing, start here to find
what is using the space and why it hasn't been released.

## [Backup and recovery](backup-recovery/readme.md)

Investigate [a log that will not truncate or keeps growing](backup-recovery/log-truncation/readme.md),
whether or not backups are running. Use the read-only diagnostic kit and
`log-truncation` skill for transactions, missing log backups, replicas,
replication/CDC, checkpoints, and backup-related retention. The
[backup-overlap example](backup-recovery/log-growth-during-backups/readme.md)
and its separate disposable lab cover one branch, not the entire skill.
