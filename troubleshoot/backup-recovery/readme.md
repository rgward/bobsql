# Backup and recovery troubleshooting

Evidence-first guides for backup, restore, and recovery incidents. Begin with
the symptom and preserve evidence before changing the backup chain or database
configuration.

This category is not specific to VDI or a backup vendor. Its scope includes
native backup failures and performance, log growth and reuse, restore failures,
backup-chain selection, and point-in-time recovery. The first implemented
diagnostic skill covers log truncation generally, with backup overlap as one
specialized branch; other recovery scenarios can be added independently.

| Symptom | Guide | Diagnostic skill |
| --- | --- | --- |
| Transaction log will not truncate, keeps growing, or fills up, with or without backups | [General log truncation diagnosis](log-truncation/readme.md) | `log-truncation` |
| Log backups succeed while a full/differential backup runs, but log use grows | [Backup-overlap investigation](log-growth-during-backups/readme.md) | `log-truncation`, backup branch |

The initial kit targets **SQL Server 2019+ user databases on standalone
instances or availability-group primaries**. It covers native streaming
backups as well as investigation of backup-application integrations; VDI is
not required. It does not automate backups, restores, workload replay, or
remediation. VSS-specific investigation applies to SQL Server on Windows;
the native streaming lab does not reproduce VSS or certify a backup vendor.

Use the separately approved [disposable lab](log-growth-during-backups/demo/readme.md)
for learning, never as the first step in an incident. For log layout and recovery
internals, see [Inside the transaction log](../../examples/insidetlog/readme.md).

Return to [Fix SQL with Bob](../readme.md).
