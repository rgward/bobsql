SET NOCOUNT ON;
SET XACT_ABORT ON;

IF DB_NAME() <> N'backup_lab_log_reuse'
   OR COALESCE(TRY_CONVERT(int, SESSION_CONTEXT(N'backup_log_growth_lab')), 0) <> 1
    THROW 51000, 'Separately approve cleanup of backup_lab_log_reuse in this connection first.', 1;
IF @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) = 2
    THROW 51000, 'Use autocommit mode with no open transaction.', 1;
IF NOT EXISTS
(
    SELECT 1 FROM sys.extended_properties
    WHERE class = 1 AND major_id = OBJECT_ID(N'dbo.BackupLogReuseLab', N'U')
      AND minor_id = 0 AND name = N'BobSQL.BackupLogReuseLab'
      AND CONVERT(nvarchar(128), value) = N'1'
)
    THROW 51000, 'The lab ownership marker is missing; no cleanup was performed.', 1;
IF EXISTS (SELECT 1 FROM sys.dm_exec_sessions WHERE database_id = DB_ID() AND session_id <> @@SPID)
    THROW 51000, 'Close the other lab connections and finish/cancel only approved lab work before cleanup.', 1;

DROP TABLE dbo.BackupLogReuseLab;

IF OBJECT_ID(N'dbo.BackupLogReuseLab', N'U') IS NOT NULL
    THROW 51000, 'Lab table cleanup verification failed.', 1;

SELECT N'LAB TABLE REMOVED; database, FULL recovery model, backup files, and history remain.' AS cleanup_status,
       DB_NAME() AS database_name, SYSUTCDATETIME() AS sample_time_utc;
