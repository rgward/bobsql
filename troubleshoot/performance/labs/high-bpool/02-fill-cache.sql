SET NOCOUNT ON;
IF DB_NAME() <> N'perf_lab_healthy_cache'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_healthy_cache'
    THROW 51000, 'Stop: approve perf_lab_healthy_cache on this connection first.', 1;
SELECT pages_touched = COUNT_BIG(*),
       payload_bytes = SUM(CAST(DATALENGTH(payload) AS bigint))
FROM dbo.cache_pages WITH (INDEX(pk_cache_pages));
SELECT database_cached_mb = COUNT_BIG(*) * 8.0 / 1024
FROM sys.dm_os_buffer_descriptors WHERE database_id = DB_ID();
