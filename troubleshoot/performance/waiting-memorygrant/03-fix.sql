SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_memorygrant'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_memorygrant'
    THROW 51000, 'Stop: approve perf_lab_memorygrant on this connection first.', 1;
IF NOT EXISTS (SELECT 1 FROM sys.indexes
               WHERE object_id = OBJECT_ID(N'dbo.customers') AND name = N'idx_customer_date_type')
    CREATE NONCLUSTERED INDEX idx_customer_date_type
        ON dbo.customers(customer_date, customer_type) INCLUDE(customer_id);
