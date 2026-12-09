SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_antipattern'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_antipattern'
    THROW 51000, 'Stop: approve perf_lab_antipattern on this connection first.', 1;
DROP TABLE IF EXISTS dbo.customers;
CREATE TABLE dbo.customers
(
    tabkey int,
    customer_id nvarchar(10),
    customer_information varchar(1000)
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
INSERT dbo.customers(tabkey, customer_id, customer_information)
SELECT id, CONVERT(nvarchar(10), id), 'customer details'
FROM numbers WHERE id <= @rows;
CREATE NONCLUSTERED INDEX idx_customer_tabkey ON dbo.customers(tabkey);
CREATE NONCLUSTERED INDEX idx_customer_id ON dbo.customers(customer_id);
EXEC(N'CREATE OR ALTER PROCEDURE dbo.getcustomer_byid @customer_id int AS
SELECT tabkey, customer_id, customer_information
FROM dbo.customers WHERE customer_id = @customer_id;');
ALTER DATABASE [perf_lab_antipattern]
SET QUERY_STORE = ON (INTERVAL_LENGTH_MINUTES = 1);
SELECT COUNT_BIG(*) AS customer_count FROM dbo.customers;
