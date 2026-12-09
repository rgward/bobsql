SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_memory_pressure'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_memory_pressure'
    THROW 51000, 'Stop: approve perf_lab_memory_pressure on this connection first.', 1;
DROP TABLE IF EXISTS dbo.cache_pages;
CREATE TABLE dbo.cache_pages
(
    page_id int NOT NULL CONSTRAINT pk_cache_pages PRIMARY KEY CLUSTERED,
    payload char(7000) NOT NULL
);
-- About 13.5 GiB, approximately 130% of the historical 2-vCore engine memory.
DECLARE @target_rows int = 1769000, @batch_rows int = 50000, @loaded int = 0;
WHILE @loaded < @target_rows
BEGIN
    ;WITH digits(n) AS
        (SELECT n FROM (VALUES(0),(1),(2),(3),(4),(5),(6),(7),(8),(9)) AS d(n)),
    numbers AS
    (
        SELECT 1 + a.n + 10*b.n + 100*c.n + 1000*d.n + 10000*e.n AS n
        FROM digits AS a CROSS JOIN digits AS b CROSS JOIN digits AS c
        CROSS JOIN digits AS d CROSS JOIN digits AS e
    )
    INSERT dbo.cache_pages(page_id, payload)
    SELECT @loaded + n, 'evicted' FROM numbers
    WHERE n <= @batch_rows AND @loaded + n <= @target_rows;
    SET @loaded += @batch_rows;
END;
ALTER DATABASE [perf_lab_memory_pressure]
SET QUERY_STORE = ON (INTERVAL_LENGTH_MINUTES = 1);
SELECT SUM(row_count) AS rows, SUM(reserved_page_count) * 8.0 / 1024 / 1024 AS reserved_gib
FROM sys.dm_db_partition_stats
WHERE object_id = OBJECT_ID(N'dbo.cache_pages') AND index_id IN (0,1);
