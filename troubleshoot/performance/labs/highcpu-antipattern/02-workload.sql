SET NOCOUNT ON;
IF DB_NAME() <> N'perf_lab_antipattern'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_antipattern'
    THROW 51000, 'Stop: approve perf_lab_antipattern on this connection first.', 1;
DECLARE @stop_time datetime2(3) = DATEADD(minute, 10, SYSUTCDATETIME());
WHILE SYSUTCDATETIME() < @stop_time
    EXEC dbo.getcustomer_byid @customer_id = 1;
