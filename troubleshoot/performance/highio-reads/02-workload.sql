SET NOCOUNT ON;
IF DB_NAME() <> N'perf_lab_read_io'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_read_io'
    THROW 51000, 'Stop: approve perf_lab_read_io on this connection first.', 1;
DECLARE @stop_time datetime2(3) = DATEADD(minute, 10, SYSUTCDATETIME()),
        @max_id int = (SELECT MAX(reading_id) FROM dbo.readings),
        @reading_id int, @payload char(7000);
IF COALESCE(@max_id, 0) < 1 THROW 51001, 'Run setup first.', 1;
WHILE SYSUTCDATETIME() < @stop_time
BEGIN
    SET @reading_id = CONVERT(int, 1 + ABS(CONVERT(bigint, CHECKSUM(NEWID()))) % @max_id);
    SELECT @payload = payload FROM dbo.readings WHERE reading_id = @reading_id;
END;
