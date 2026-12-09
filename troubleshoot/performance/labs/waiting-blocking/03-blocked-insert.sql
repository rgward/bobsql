SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_blocking'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_blocking'
    THROW 51000, 'Stop: approve perf_lab_blocking on this connection first.', 1;
IF @@TRANCOUNT <> 0 THROW 51001, 'Stop: this session already has a transaction.', 1;
WAITFOR DELAY '00:00:05';
BEGIN TRY
    BEGIN TRANSACTION;
    INSERT dbo.BlockingOrders(OrderID, OrderQuantity, OrderNote)
    VALUES (4,40,'blocked insert');
    ROLLBACK TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
