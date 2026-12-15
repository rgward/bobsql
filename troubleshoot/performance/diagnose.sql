SET NOCOUNT ON;
IF DB_NAME() NOT IN
    (N'perf_lab_missing_index', N'perf_lab_antipattern', N'perf_lab_cpu_capacity',
     N'perf_lab_blocking', N'perf_lab_deadlocks', N'perf_lab_memorygrant',
     N'perf_lab_read_io', N'perf_lab_memory_pressure', N'perf_lab_healthy_cache')
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> DB_NAME()
    THROW 51000, 'Stop: connect to an approved disposable performance lab database.', 1;

-- 5 = Azure SQL Database; SQL Server and Managed Instance use instance-level views instead.
DECLARE @azure_sql_database bit =
    CASE WHEN CONVERT(int, SERVERPROPERTY('EngineEdition')) = 5 THEN 1 ELSE 0 END;

SELECT DB_NAME() AS lab_database, SYSUTCDATETIME() AS sample_utc,
       SERVERPROPERTY('ProductVersion') AS product_version,
       SERVERPROPERTY('EngineEdition') AS engine_edition,
       compatibility_level, is_read_committed_snapshot_on
FROM sys.databases WHERE database_id = DB_ID();
IF @azure_sql_database = 1
    EXEC(N'SELECT TOP (20) end_time, avg_cpu_percent, avg_data_io_percent,
       avg_log_write_percent, avg_memory_usage_percent, max_worker_percent
FROM sys.dm_db_resource_stats ORDER BY end_time DESC;');
ELSE
    -- Last 20 minutes of instance CPU from the scheduler monitor ring buffer.
    EXEC(N'SELECT TOP (20)
       DATEADD(millisecond, rb.[timestamp] - si.ms_ticks, SYSDATETIME()) AS sample_time,
       rb.record.value(''(./Record/SchedulerMonitorEvent/SystemHealth/ProcessUtilization)[1]'', ''int'') AS sql_cpu_percent,
       100 - rb.record.value(''(./Record/SchedulerMonitorEvent/SystemHealth/SystemIdle)[1]'', ''int'') AS total_cpu_percent
FROM (SELECT [timestamp], CONVERT(xml, record) AS record
      FROM sys.dm_os_ring_buffers
      WHERE ring_buffer_type = N''RING_BUFFER_SCHEDULER_MONITOR''
        AND record LIKE N''%<SystemHealth>%'') AS rb
CROSS JOIN sys.dm_os_sys_info AS si
ORDER BY rb.[timestamp] DESC;');
SELECT r.session_id, r.status, r.blocking_session_id, r.wait_type, r.wait_time,
       r.wait_resource, r.cpu_time, r.logical_reads, r.reads,
       s.open_transaction_count
FROM sys.dm_exec_requests AS r
JOIN sys.dm_exec_sessions AS s ON s.session_id = r.session_id
WHERE r.database_id = DB_ID() AND r.session_id <> @@SPID;
SELECT session_id, request_time, grant_time, requested_memory_kb,
       granted_memory_kb, required_memory_kb, used_memory_kb, wait_time_ms
FROM sys.dm_exec_query_memory_grants WHERE session_id IN
    (SELECT session_id FROM sys.dm_exec_requests WHERE database_id = DB_ID());
-- Cumulative counters: compare two samples. Off Azure SQL Database they cover the whole instance.
IF @azure_sql_database = 1
    EXEC(N'SELECT wait_type, waiting_tasks_count, wait_time_ms, signal_wait_time_ms
FROM sys.dm_db_wait_stats
WHERE wait_type LIKE N''LCK%'' OR wait_type LIKE N''PAGEIOLATCH%''
   OR wait_type IN (N''RESOURCE_SEMAPHORE'', N''SOS_SCHEDULER_YIELD'');');
ELSE
    EXEC(N'SELECT wait_type, waiting_tasks_count, wait_time_ms, signal_wait_time_ms
FROM sys.dm_os_wait_stats
WHERE wait_type LIKE N''LCK%'' OR wait_type LIKE N''PAGEIOLATCH%''
   OR wait_type IN (N''RESOURCE_SEMAPHORE'', N''SOS_SCHEDULER_YIELD'');');
SELECT OBJECT_NAME(object_id) AS table_name, index_id,
       SUM(row_count) AS rows, SUM(reserved_page_count) * 8.0 / 1024 AS reserved_mb
FROM sys.dm_db_partition_stats
GROUP BY object_id, index_id;
SELECT cached_mb = COUNT_BIG(*) * 8.0 / 1024
FROM sys.dm_os_buffer_descriptors WHERE database_id = DB_ID();
SELECT TOP (20) i.start_time, i.end_time, p.query_id, rs.plan_id,
       rs.count_executions, rs.avg_cpu_time, rs.avg_duration, rs.avg_logical_io_reads,
       rs.avg_physical_io_reads
FROM sys.query_store_runtime_stats AS rs
JOIN sys.query_store_runtime_stats_interval AS i
    ON i.runtime_stats_interval_id = rs.runtime_stats_interval_id
JOIN sys.query_store_plan AS p ON p.plan_id = rs.plan_id
ORDER BY i.start_time DESC, rs.avg_cpu_time DESC;
