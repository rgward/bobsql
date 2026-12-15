SET NOCOUNT ON;
IF DB_NAME() <> N'perf_lab_missing_index'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_missing_index'
    THROW 51000, 'Stop: approve perf_lab_missing_index on this connection first.', 1;
DECLARE @stop_time datetime2(3) = DATEADD(minute, 10, SYSUTCDATETIME());
WHILE SYSUTCDATETIME() < @stop_time
    EXEC dbo.getcustomer @tabkey = 1;
