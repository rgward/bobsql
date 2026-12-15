SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_blocking'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_blocking'
    THROW 51000, 'Stop: approve perf_lab_blocking on this connection first.', 1;
DROP TABLE IF EXISTS dbo.BlockingOrders;
CREATE TABLE dbo.BlockingOrders
(
    OrderID int NOT NULL CONSTRAINT PK_BlockingOrders PRIMARY KEY,
    OrderQuantity int NOT NULL,
    OrderNote varchar(100) NOT NULL
);
INSERT dbo.BlockingOrders(OrderID, OrderQuantity, OrderNote)
VALUES (1,10,'update target'), (2,20,'delete target'), (3,30,'source row');
ALTER DATABASE [perf_lab_blocking]
SET QUERY_STORE = ON (INTERVAL_LENGTH_MINUTES = 1);
