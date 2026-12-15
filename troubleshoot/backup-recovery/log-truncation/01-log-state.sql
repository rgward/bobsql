SET NOCOUNT ON;

IF CONVERT(int, SERVERPROPERTY('EngineEdition')) NOT IN (2, 3, 4)
    THROW 51000, 'This kit targets SQL Server, not Managed Instance, Azure SQL Database, Synapse, or Fabric.', 1;
IF CONVERT(int, SERVERPROPERTY('ProductMajorVersion')) < 15
    THROW 51000, 'This collector requires SQL Server 2019 or later. See the guide for older-version investigation.', 1;
IF DB_ID() <= 4
    THROW 51000, 'Connect to the affected user database before collecting evidence.', 1;
IF sys.fn_hadr_is_primary_replica(DB_NAME()) = 0
    THROW 51000, 'Collect this kit on the primary replica, not a secondary.', 1;
IF COALESCE(HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW SERVER STATE'), 0) <> 1
    THROW 51000, 'VIEW SERVER STATE is required for complete collection.', 1;
IF CONVERT(int, SERVERPROPERTY('ProductMajorVersion')) >= 16
   AND COALESCE(HAS_PERMS_BY_NAME(NULL, NULL, 'VIEW SERVER PERFORMANCE STATE'), 0) <> 1
    THROW 51000, 'VIEW SERVER PERFORMANCE STATE is also required on SQL Server 2022 and later.', 1;

DECLARE @sample_time_utc datetime2(3) = SYSUTCDATETIME();

SELECT @sample_time_utc AS sample_time_utc, @@SERVERNAME AS server_name,
       DB_ID() AS database_id, DB_NAME() AS database_name,
       SERVERPROPERTY('ProductVersion') AS product_version,
       SERVERPROPERTY('Edition') AS edition,
       osi.sqlserver_start_time AS sqlserver_start_time_server_local,
       SYSDATETIMEOFFSET() AS server_time_with_offset,
       drs.database_guid, drs.family_guid,
       d.recovery_model_desc, d.state_desc, d.log_reuse_wait_desc,
       d.is_accelerated_database_recovery_on, d.target_recovery_time_in_seconds,
       d.is_published, d.is_merge_published, d.is_cdc_enabled, d.group_database_id
FROM sys.databases AS d
JOIN sys.database_recovery_status AS drs ON drs.database_id = d.database_id
CROSS JOIN sys.dm_os_sys_info AS osi
WHERE d.database_id = DB_ID();

SELECT @sample_time_utc AS sample_time_utc,
       total_log_size_mb, active_log_size_mb,
       total_vlf_count, active_vlf_count,
       log_min_lsn, log_end_lsn, current_vlf_sequence_number,
       log_truncation_holdup_reason,
       log_backup_time AS last_log_backup_start_time_server_local,
       log_backup_lsn, log_since_last_log_backup_mb,
       log_checkpoint_lsn, log_since_last_checkpoint_mb, log_recovery_lsn
FROM sys.dm_db_log_stats(DB_ID());

SELECT @sample_time_utc AS sample_time_utc,
       total_log_size_in_bytes / 1048576.0 AS total_log_mb,
       used_log_space_in_bytes / 1048576.0 AS used_log_mb,
       used_log_space_in_percent,
       log_space_in_bytes_since_last_backup / 1048576.0 AS log_mb_since_last_backup
FROM sys.dm_db_log_space_usage;

SELECT @sample_time_utc AS sample_time_utc,
       file_id, vlf_begin_offset, vlf_size_mb,
       vlf_sequence_number, vlf_first_lsn, vlf_active, vlf_status
FROM sys.dm_db_log_info(DB_ID())
ORDER BY file_id, vlf_begin_offset;

SELECT @sample_time_utc AS sample_time_utc,
       file_id, name AS logical_file_name,
       CONVERT(decimal(19, 2), size / 128.0) AS allocated_log_mb,
       max_size AS max_size_pages, growth AS growth_value, is_percent_growth
FROM sys.database_files
WHERE type = 1
ORDER BY file_id;

SELECT @sample_time_utc AS sample_time_utc,
       io.file_id, io.sample_ms, io.num_of_writes, io.num_of_bytes_written,
       io.io_stall_write_ms, io.size_on_disk_bytes
FROM sys.dm_io_virtual_file_stats(DB_ID(), NULL) AS io
JOIN sys.database_files AS f ON f.file_id = io.file_id
WHERE f.type = 1
ORDER BY io.file_id;
