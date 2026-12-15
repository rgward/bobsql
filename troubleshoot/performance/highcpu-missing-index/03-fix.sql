SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_missing_index'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_missing_index'
    THROW 51000, 'Stop: approve perf_lab_missing_index on this connection first.', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE object_id = OBJECT_ID(N'dbo.customers') AND name = N'idx_customer_tabkey')
    CREATE NONCLUSTERED INDEX idx_customer_tabkey ON dbo.customers(tabkey);
