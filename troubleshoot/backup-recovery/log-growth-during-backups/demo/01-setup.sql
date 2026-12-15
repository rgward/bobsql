SET NOCOUNT ON;
SET XACT_ABORT ON;

IF CONVERT(int, SERVERPROPERTY('EngineEdition')) NOT IN (2, 3, 4)
   OR CONVERT(int, SERVERPROPERTY('ProductMajorVersion')) < 15
    THROW 51000, 'This lab requires non-production SQL Server 2019 or later.', 1;
IF DB_NAME() <> N'backup_lab_log_reuse'
   OR COALESCE(TRY_CONVERT(int, SESSION_CONTEXT(N'backup_log_growth_lab')), 0) <> 1
    THROW 51000, 'Approve the named disposable backup_lab_log_reuse database in this connection first.', 1;
IF @@TRANCOUNT <> 0 OR (@@OPTIONS & 2) = 2
    THROW 51000, 'Use autocommit mode with no open transaction.', 1;
IF EXISTS (SELECT 1 FROM sys.databases WHERE database_id = DB_ID() AND group_database_id IS NOT NULL)
    THROW 51000, 'Use a standalone lab database, not an availability-group database.', 1;
IF EXISTS (SELECT 1 FROM sys.tables WHERE is_ms_shipped = 0)
    THROW 51000, 'Setup requires an empty disposable database; it never resets existing tables.', 1;
IF CONVERT(nvarchar(60), DATABASEPROPERTYEX(DB_NAME(), 'Recovery')) <> N'SIMPLE'
    THROW 51000, 'Create a new SIMPLE recovery lab database as documented; do not change a production recovery model.', 1;
IF (SELECT total_log_size_in_bytes - used_log_space_in_bytes FROM sys.dm_db_log_space_usage) < 128 * 1048576.0
    THROW 51000, 'At least 128 MB of reusable log is required before setup.', 1;
IF (SELECT SUM(CONVERT(bigint, size) - FILEPROPERTY(name, 'SpaceUsed')) / 128.0
    FROM sys.database_files WHERE type = 0) < 80
    THROW 51000, 'At least 80 MB of reusable data-file space is required before setup.', 1;

CREATE TABLE dbo.BackupLogReuseLab
(
    row_id int NOT NULL CONSTRAINT PK_BackupLogReuseLab PRIMARY KEY,
    payload char(7000) NOT NULL
);

EXEC sys.sp_addextendedproperty
    @name = N'BobSQL.BackupLogReuseLab', @value = N'1',
    @level0type = N'SCHEMA', @level0name = N'dbo',
    @level1type = N'TABLE', @level1name = N'BackupLogReuseLab';

DECLARE @inserted int = 0;
WHILE @inserted < 8192
BEGIN
    ;WITH digits(n) AS
    (
        SELECT n FROM (VALUES (0),(1),(2),(3),(4),(5),(6),(7),(8),(9)) AS v(n)
    ),
    numbers AS
    (
        SELECT TOP (256) ROW_NUMBER() OVER (ORDER BY a.n, b.n, c.n) AS n
        FROM digits AS a CROSS JOIN digits AS b CROSS JOIN digits AS c
    )
    INSERT dbo.BackupLogReuseLab(row_id, payload)
    SELECT @inserted + CONVERT(int, n), REPLICATE('A', 7000)
    FROM numbers;

    SET @inserted += 256;
    CHECKPOINT;
END;

IF (SELECT COUNT_BIG(*) FROM dbo.BackupLogReuseLab) <> 8192
    THROW 51000, 'Lab seed row-count verification failed; stop and inspect before continuing.', 1;

ALTER DATABASE [backup_lab_log_reuse] SET RECOVERY FULL;

SELECT N'SEED READY; take the documented base full and baseline log backups next.' AS lab_status,
       DB_NAME() AS database_name, @@SPID AS session_id, SYSUTCDATETIME() AS sample_time_utc,
       COUNT_BIG(*) AS seeded_rows
FROM dbo.BackupLogReuseLab;
