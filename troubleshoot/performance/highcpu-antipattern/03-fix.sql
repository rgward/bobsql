SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_antipattern'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_antipattern'
    THROW 51000, 'Stop: approve perf_lab_antipattern on this connection first.', 1;
EXEC(N'CREATE OR ALTER PROCEDURE dbo.getcustomer_byid @customer_id nvarchar(10) AS
SELECT tabkey, customer_id, customer_information
FROM dbo.customers WHERE customer_id = @customer_id;');
