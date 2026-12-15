SET NOCOUNT ON;
IF DB_NAME() <> N'perf_lab_memory_pressure'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_memory_pressure'
    THROW 51000, 'Stop: approve perf_lab_memory_pressure on this connection first.', 1;
SELECT pages = COUNT_BIG(*) FROM dbo.cache_pages WITH (INDEX(pk_cache_pages));
