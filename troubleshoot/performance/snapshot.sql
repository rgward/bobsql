SET NOCOUNT ON;

DECLARE @engine int = CONVERT(int, SERVERPROPERTY('EngineEdition'));
DECLARE @major int = CONVERT(int, SERVERPROPERTY('ProductMajorVersion'));

IF @engine NOT IN (2, 3, 4, 8)
    THROW 51000, 'Use this snapshot only on SQL Server or Azure SQL Managed Instance. See the guide for Azure SQL Database.', 1;
IF @engine <> 8 AND @major < 15
    THROW 51000, 'SQL Server 2019 or later is required.', 1;
IF DB_ID() <= 4
    THROW 51000, 'Connect to the affected user database before collecting a snapshot.', 1;
IF COALESCE(HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW SERVER STATE'), 0) <> 1
    THROW 51000, 'VIEW SERVER STATE is required for complete instance-wide diagnostics.', 1;
IF @engine <> 8 AND @major >= 16
   AND COALESCE(HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW SERVER PERFORMANCE STATE'), 0) <> 1
    THROW 51000, 'VIEW SERVER PERFORMANCE STATE is also required on SQL Server 2022 and later.', 1;

DECLARE @sample_time_utc datetime2(3) = SYSUTCDATETIME();

SELECT @sample_time_utc AS sample_time_utc, @@SERVERNAME AS server_name,
       DB_NAME() AS io_database_name,
       SERVERPROPERTY('ProductVersion') AS product_version,
       SERVERPROPERTY('Edition') AS edition,
       osi.sqlserver_start_time
FROM sys.dm_os_sys_info AS osi;

SELECT @sample_time_utc AS sample_time_utc,
       r.session_id, s.login_time, r.request_id, r.start_time AS request_start_time,
       r.database_id, r.status, r.command,
       r.blocking_session_id, r.wait_type, r.wait_time AS wait_time_ms,
       r.wait_resource, r.cpu_time AS cpu_time_ms,
       r.total_elapsed_time AS elapsed_time_ms,
       r.reads, r.logical_reads, r.writes, r.row_count,
       r.open_transaction_count, r.granted_query_memory AS grant_pages_8kb
FROM sys.dm_exec_requests AS r
JOIN sys.dm_exec_sessions AS s ON s.session_id = r.session_id
WHERE s.is_user_process = 1 AND r.session_id <> @@SPID
ORDER BY r.cpu_time DESC, r.session_id, r.request_id;

-- Sleeping open-transaction sessions can head blocking chains.
SELECT @sample_time_utc AS sample_time_utc,
       s.session_id, s.login_time, s.status, s.open_transaction_count,
       s.last_request_start_time, s.last_request_end_time,
       at.transaction_id, at.transaction_begin_time,
       at.transaction_type, at.transaction_state
FROM sys.dm_exec_sessions AS s
LEFT JOIN sys.dm_tran_session_transactions AS st ON st.session_id = s.session_id
LEFT JOIN sys.dm_tran_active_transactions AS at ON at.transaction_id = st.transaction_id
WHERE s.is_user_process = 1 AND s.session_id <> @@SPID
  AND s.open_transaction_count > 0
ORDER BY at.transaction_begin_time, s.session_id;

SELECT @sample_time_utc AS sample_time_utc,
       mg.session_id, mg.request_id, mg.request_time, mg.grant_time,
       mg.requested_memory_kb, mg.required_memory_kb, mg.granted_memory_kb,
       mg.used_memory_kb, mg.max_used_memory_kb, mg.wait_time_ms,
       mg.dop, mg.resource_semaphore_id
FROM sys.dm_exec_query_memory_grants AS mg
WHERE mg.session_id <> @@SPID
ORDER BY mg.requested_memory_kb DESC, mg.session_id, mg.request_id;

SELECT @sample_time_utc AS sample_time_utc, vfs.database_id, vfs.file_id,
       df.type_desc, vfs.num_of_reads, vfs.num_of_bytes_read,
       vfs.io_stall_read_ms, vfs.num_of_writes, vfs.num_of_bytes_written,
       vfs.io_stall_write_ms, vfs.sample_ms
FROM sys.dm_io_virtual_file_stats(DB_ID(), NULL) AS vfs
JOIN sys.database_files AS df ON df.file_id = vfs.file_id
ORDER BY vfs.file_id;

-- Preserve counter type: gauges and cumulative rate counters need different interpretation.
SELECT @sample_time_utc AS sample_time_utc,
       object_name, counter_name, instance_name, cntr_value, cntr_type
FROM sys.dm_os_performance_counters
WHERE (object_name LIKE N'%:Buffer Manager'
       OR object_name LIKE N'%:Buffer Node')
      AND counter_name IN (N'Page life expectancy', N'Page reads/sec',
                           N'Lazy writes/sec', N'Free list stalls/sec',
                           N'Database pages')
   OR object_name LIKE N'%:Memory Manager'
      AND counter_name IN (N'Memory Grants Pending', N'Memory Grants Outstanding',
                           N'Total Server Memory (KB)', N'Target Server Memory (KB)')
ORDER BY object_name, counter_name, instance_name;
