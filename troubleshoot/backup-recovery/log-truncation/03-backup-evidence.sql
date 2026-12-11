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
IF COALESCE(HAS_DBACCESS(N'msdb'), 0) <> 1
    THROW 51000, 'Access to msdb and SELECT on its backup history tables are required.', 1;

DECLARE @sample_time_utc datetime2(3) = SYSUTCDATETIME();
DECLARE @history_start_server_local datetime = DATEADD(HOUR, -6, GETDATE());

-- A backup can be submitted from master, so do not filter requests by current database.
SELECT @sample_time_utc AS sample_time_utc,
       r.session_id, s.login_time AS login_time_server_local, r.request_id,
       r.start_time AS request_start_time_server_local,
       r.database_id AS request_context_database_id,
       DB_NAME(r.database_id) AS request_context_database_name,
       r.command, r.status, r.percent_complete,
       r.blocking_session_id, r.wait_type, r.wait_time AS wait_time_ms,
       r.total_elapsed_time AS elapsed_time_ms, r.reads, r.writes
FROM sys.dm_exec_requests AS r
JOIN sys.dm_exec_sessions AS s ON s.session_id = r.session_id
WHERE r.command LIKE N'BACKUP%' OR r.command LIKE N'RESTORE%'
ORDER BY r.start_time, r.session_id, r.request_id;

SELECT TOP (100) @sample_time_utc AS sample_time_utc,
       bs.backup_set_id, bs.database_name, bs.database_guid,
       bs.type AS backup_type, bs.is_copy_only, bs.is_snapshot,
       bs.backup_start_date AS backup_start_time_server_local,
       bs.backup_finish_date AS backup_finish_time_server_local, bs.time_zone,
       bs.first_lsn, bs.last_lsn, bs.checkpoint_lsn,
       bs.database_backup_lsn, bs.differential_base_lsn, bs.differential_base_guid,
       bs.recovery_model, bs.backup_size / 1048576.0 AS backup_size_mb,
       bms.software_name, bs.software_vendor_id
FROM msdb.dbo.backupset AS bs
LEFT JOIN msdb.dbo.backupmediaset AS bms ON bms.media_set_id = bs.media_set_id
WHERE bs.database_name = DB_NAME()
  AND bs.backup_start_date >= @history_start_server_local
ORDER BY bs.backup_start_date DESC, bs.backup_set_id DESC;

DBCC TRACESTATUS(3471, 3472, 3475, -1) WITH NO_INFOMSGS;
