SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_deadlocks'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_deadlocks'
    THROW 51000, 'Stop: approve perf_lab_deadlocks on this connection first.', 1;
IF @@TRANCOUNT <> 0 THROW 51001, 'Stop: this session already has a transaction.', 1;
DECLARE @stop_time datetime2(3) = DATEADD(minute, 10, SYSUTCDATETIME()),
        @victims int = 0, @completed int = 0;
WHILE SYSUTCDATETIME() < @stop_time
BEGIN
    BEGIN TRY
        BEGIN TRANSACTION;
        UPDATE dbo.DeadlockAddress SET City = N'Arlington' WHERE AddressID = 25;
        WAITFOR DELAY '00:00:05';
        UPDATE dbo.DeadlockCustomer SET FirstName = N'Carlos' WHERE CustomerID = 19;
        ROLLBACK TRANSACTION;
        SET @completed += 1;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        IF ERROR_NUMBER() <> 1205 THROW;
        SET @victims += 1;
    END CATCH;
END;
SELECT session_script = 'two-fixed', deadlock_victims = @victims, completed = @completed;
