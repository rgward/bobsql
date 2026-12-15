# Cloud & Fabric examples

A category index for Azure SQL, Hyperscale, hybrid SQL Server, and Microsoft
Fabric examples. Source files stay in their original collections to preserve
relative paths and book references. Add links here when growing this category;
do not copy companion files into this folder.

## Microsoft Fabric

| Example | Source | Status |
| --- | --- | --- |
| SQL Server 2022 to a Fabric Lakehouse: archived sales, shortcuts, and Power BI | [Integration walkthrough](../sqlserver2022/microsoftfabricsqlserver2022/readme.md) | Historical walkthrough; revalidate current Fabric UI, prerequisites, and permissions |
| SQL Server 2025 Fabric mirroring: database preparation, changes, and status checks | [Chapter 8 scripts](../../books/sql2025book/ch8%20-%20Fabric%20Mirroring/) | Book companion scripts, not a standalone setup guide |

The mirroring folder contains database-altering scripts. Read the
[book overview](../../books/sql2025book/readme.md) and chapter instructions
before execution; do not treat the folder as an unattended deployment.
The SQL Hyperscale book has its own [dedicated site](https://aka.ms/sqlhyperscalebook);
its files are not copied here.

## Azure SQL & Hyperscale

| Example | Focus |
| --- | --- |
| [Azure SQL AI](../azuresqlai/readme.md) | Embeddings, vector search, and RAG |
| [Caldova Evidence Agent](../caldovaevidenceagent/README.md) | Hyperscale embeddings, DiskANN, MCP, and a Foundry hosted agent |
| [Caldova Research](../caldovaresearch/README.md) | Serverless evidence search and named-replica read scale-out |
| [Start & Grow Hyperscale](../startandgrowhyperscale/README.md) | Serverless, elastic pools, and cross-database queries |
| [Hands-Free Indexing](../handsfreeindexing/README.md) | Automatic index creation and compaction |
| [Automatic Index Compaction](../auto_index_compaction/readme.md) | Page density and scan IO measurements |
| [Ward General Hospital](../wardgeneral/readme.md) | A cumulative Hyperscale application |
| [Secure & Scalable Database Apps](../securescaleabledbapp/readme.md) | Application security, performance, and availability |
| [Power Apps + SQL](../powerappssql/readme.md) | An application backed by Azure SQL |

## Hybrid & data integration

| Example | Focus | Status |
| --- | --- | --- |
| [SQL Server Extension for Azure](../sqlserver2022/azurearc/readme.md) | Azure-connected SQL Server setup | Revalidate current tooling and permissions |
| [Managed Instance link](../sqlserver2022/milinkdr/readme.md) | SQL Server to Managed Instance replication and DR | Historical walkthrough; revalidate version and service support |
| [PolyBase](../polybase/readme.md) | External tables and SQL Server/Azure SQL connectors | Check each connector's current requirements |

## Shared setup & multi-platform collections

These collections also appear in other areas; not every script in a collection
targets Azure SQL or Fabric.

| Collection | Cloud relevance |
| --- | --- |
| [AdventureWorks](../adventureworks/readme.md) | Sample database import for Azure SQL |
| [Waits, Latches & Spinlocks](../insidewaitslatchesspinlocks/readme.md) | Includes Azure SQL log-governance investigations |
| [Waits & Latches Workshop](../insidewaitslatchesspinlocks_workshop/readme.md) | Includes Azure SQL log-governance labs |
| [SQL Server 2022](../sqlserver2022/readme.md) | Parent collection for Fabric and Azure integrations |

Read each source's prerequisites, execution order, safety warnings, and cleanup.
Cloud resources can incur charges. This index does not claim that linked
examples have been rerun or validated on current services.
