SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_blocking'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_blocking'
    THROW 51000, 'Stop: approve perf_lab_blocking on this connection first.', 1;
IF @@TRANCOUNT <> 0 THROW 51001, 'Stop: this session already has a transaction.', 1;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
BEGIN TRY
    BEGIN TRANSACTION;
    SELECT OrderID, OrderQuantity, OrderNote FROM dbo.BlockingOrders;
    ROLLBACK TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    -- Simulate application think time only after releasing the transaction locks.
    WAITFOR DELAY '00:10:30';
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
    THROW;
END CATCH;
