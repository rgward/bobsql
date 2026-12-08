# Transaction-log governance

Workload and diagnostic scripts for observing log-rate governance. Start by
reading [ddl.sql](ddl.sql), [loggovernance.sql](loggovernance.sql),
[loggovernancebc.sql](loggovernancebc.sql), and
[dmexecrequests.sql](dmexecrequests.sql) to select the database/tier scenario.

Use a disposable target and the SQL client/workload tools referenced by the
command files. Review server names, database names, file paths, and resource
limits before generating load. Fill-table, SELECT INTO, and bulk-insert scripts
write data and can consume significant log throughput and storage.

The `ostress` command files specify a SQL login with `-U` and omit `-P` so the
tool prompts for its password. Do not add passwords to these files or their
command-line arguments. Review and change the inherited lab server, database,
and login names for your disposable target before running them.

[BulkInsert.sql](BulkInsert.sql) requires the `MasterKeyPassword` and
`StorageSasToken` SQLCMD inputs; follow the
[runtime credential guidance](../../../SECRET-SCANNING.md#supplying-demo-credentials).
Treat bundled backup files as lab artifacts requiring independent review.
Stop drivers and inspect [cleanup.sql](cleanup.sql) before removing lab objects.

## Install the workload tool

`ostress.exe` is not bundled in this repository. Obtain it by installing the
x64 [RML Utilities for SQL Server from Microsoft](https://www.microsoft.com/download/details.aspx?id=106287).
Review the installer license terms and follow Microsoft's
[installation and dependency guidance](https://learn.microsoft.com/troubleshoot/sql/tools/replay-markup-language-utility).

Open the installed **RML Cmd Prompt**, change to this demo's directory, and
confirm that the installed tool is available before running the command files:

```cmd
where.exe ostress
```

Alternatively, add the RML Utilities installation directory to the `PATH` of
your lab shell. Keep the executable in its installation directory; do not
copy it into this repository.

Microsoft has deprecated RML Utilities; these historical demos still use
`ostress`, and no future tool enhancements or fixes should be expected.
