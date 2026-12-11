SET NOCOUNT ON;

IF CONVERT(int, SERVERPROPERTY('EngineEdition')) NOT IN (2, 3, 4)
    THROW 51000, 'This kit targets SQL Server, not Managed Instance, Azure SQL Database, Synapse, or Fabric.', 1;
IF CONVERT(int, SERVERPROPERTY('ProductMajorVersion')) < 15
    THROW 51000, 'This collector requires SQL Server 2019 or later.', 1;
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

SELECT @sample_time_utc AS sample_time_utc,
       d.recovery_model_desc, d.log_reuse_wait_desc,
       d.is_accelerated_database_recovery_on, d.target_recovery_time_in_seconds,
       d.is_published, d.is_merge_published, d.is_cdc_enabled, d.group_database_id
FROM sys.databases AS d
WHERE d.database_id = DB_ID();

SELECT @sample_time_utc AS sample_time_utc,
       dt.transaction_id,
       dt.database_transaction_begin_time AS transaction_begin_time_server_local,
       DATEDIFF_BIG(SECOND, dt.database_transaction_begin_time, SYSDATETIME()) AS transaction_age_seconds,
       dt.database_transaction_type, dt.database_transaction_state,
       dt.database_transaction_begin_lsn,
       dt.database_transaction_log_bytes_used / 1048576.0 AS transaction_log_used_mb,
       dt.database_transaction_log_bytes_reserved / 1048576.0 AS transaction_log_reserved_mb
FROM sys.dm_tran_database_transactions AS dt
WHERE dt.database_id = DB_ID()
ORDER BY dt.database_transaction_begin_time, dt.transaction_id;

-- Keep owner mappings separate: one transaction may map to multiple sessions/requests.
SELECT @sample_time_utc AS sample_time_utc,
       dt.transaction_id, st.session_id, s.login_time AS login_time_server_local,
       s.status AS session_status, s.open_transaction_count,
       r.request_id, r.start_time AS request_start_time_server_local,
       r.command, r.blocking_session_id, r.wait_type
FROM sys.dm_tran_database_transactions AS dt
LEFT JOIN sys.dm_tran_session_transactions AS st ON st.transaction_id = dt.transaction_id
LEFT JOIN sys.dm_exec_sessions AS s ON s.session_id = st.session_id
LEFT JOIN sys.dm_exec_requests AS r ON r.session_id = st.session_id
WHERE dt.database_id = DB_ID()
ORDER BY dt.transaction_id, st.session_id, r.request_id;

IF EXISTS (SELECT 1 FROM sys.databases WHERE database_id = DB_ID() AND group_database_id IS NOT NULL)
BEGIN
    SELECT @sample_time_utc AS sample_time_utc,
           rs.group_database_id, rs.replica_id, ar.replica_server_name,
           rs.is_local, rs.is_primary_replica, rs.synchronization_state_desc,
           rs.synchronization_health_desc, rs.is_suspended, rs.suspend_reason_desc,
           rs.log_send_queue_size AS log_send_queue_kb, rs.redo_queue_size AS redo_queue_kb,
           rs.truncation_lsn, rs.last_sent_lsn, rs.last_hardened_lsn,
           rs.last_sent_time, rs.last_hardened_time, rs.last_redone_time
    FROM sys.dm_hadr_database_replica_states AS rs
    LEFT JOIN sys.availability_replicas AS ar ON ar.replica_id = rs.replica_id
    WHERE rs.group_database_id =
        (SELECT group_database_id FROM sys.databases WHERE database_id = DB_ID())
    ORDER BY rs.is_local DESC, rs.replica_id;
END
ELSE
    SELECT @sample_time_utc AS sample_time_utc,
           N'NOT APPLICABLE: the current database is not in an availability group.' AS availability_group_scope;
