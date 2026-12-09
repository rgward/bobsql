SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_memorygrant'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_memorygrant'
    THROW 51000, 'Stop: approve perf_lab_memorygrant on this connection first.', 1;
DROP TABLE IF EXISTS dbo.customers;
CREATE TABLE dbo.customers
(
    tabkey int,
    customer_id nvarchar(10) PRIMARY KEY NONCLUSTERED,
    customer_date datetime,
    customer_type char(500) NOT NULL
);
DECLARE @rows int = 1000000;
;WITH digits(n) AS
    (SELECT n FROM (VALUES(0),(1),(2),(3),(4),(5),(6),(7),(8),(9)) AS d(n)),
numbers AS
(
    SELECT 1 + a.n + 10*b.n + 100*c.n + 1000*d.n + 10000*e.n + 100000*f.n AS id
    FROM digits AS a CROSS JOIN digits AS b CROSS JOIN digits AS c
    CROSS JOIN digits AS d CROSS JOIN digits AS e CROSS JOIN digits AS f
)
INSERT dbo.customers(tabkey, customer_id, customer_date, customer_type)
SELECT id, CONVERT(nvarchar(10), id), GETDATE(), 'customer type' + CONVERT(char(20), id)
FROM numbers WHERE id <= @rows;
-- Deliberate lab-only change: disables newer grant-feedback features.
ALTER DATABASE [perf_lab_memorygrant] SET COMPATIBILITY_LEVEL = 130;
ALTER DATABASE SCOPED CONFIGURATION CLEAR PROCEDURE_CACHE;
ALTER DATABASE [perf_lab_memorygrant]
SET QUERY_STORE = ON (INTERVAL_LENGTH_MINUTES = 1);
SELECT COUNT_BIG(*) AS customer_count FROM dbo.customers;
SELECT compatibility_level FROM sys.databases WHERE database_id = DB_ID();
