SET NOCOUNT ON;
IF DB_NAME() <> N'perf_lab_memorygrant'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_memorygrant'
    THROW 51000, 'Stop: approve perf_lab_memorygrant on this connection first.', 1;
DECLARE @stop_time datetime2(3) = DATEADD(minute, 10, SYSUTCDATETIME()),
        @customer_id nvarchar(10), @customer_type char(500), @customer_date datetime;
WHILE SYSUTCDATETIME() < @stop_time
BEGIN
    SELECT @customer_id = customer_id,
           @customer_type = customer_type,
           @customer_date = customer_date
    FROM dbo.customers
    WHERE customer_date < GETDATE()
    ORDER BY customer_date, customer_type;
END;
