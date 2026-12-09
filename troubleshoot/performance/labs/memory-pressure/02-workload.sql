SET NOCOUNT ON;
IF DB_NAME() <> N'perf_lab_memory_pressure'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_memory_pressure'
    THROW 51000, 'Stop: approve perf_lab_memory_pressure on this connection first.', 1;
DECLARE @stop_time datetime2(3) = DATEADD(minute, 10, SYSUTCDATETIME()),
        @max_id int = (SELECT MAX(page_id) FROM dbo.cache_pages),
        @range_pages int = 1000, @start_id int, @pages bigint;
IF @range_pages < 1 OR COALESCE(@max_id, 0) <= @range_pages
    THROW 51001, 'Use a positive range smaller than the setup row count.', 1;
WHILE SYSUTCDATETIME() < @stop_time
BEGIN
    SET @start_id = CONVERT(int, 1 + ABS(CONVERT(bigint, CHECKSUM(NEWID()))) % (@max_id - @range_pages));
    SELECT @pages = COUNT_BIG(*) FROM dbo.cache_pages WITH (INDEX(pk_cache_pages))
    WHERE page_id BETWEEN @start_id AND @start_id + @range_pages - 1;
    WAITFOR DELAY '00:00:00.500';
END;
