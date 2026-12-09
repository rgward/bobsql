SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() <> N'perf_lab_deadlocks'
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> N'perf_lab_deadlocks'
    THROW 51000, 'Stop: approve perf_lab_deadlocks on this connection first.', 1;
DROP TABLE IF EXISTS dbo.DeadlockAddress;
DROP TABLE IF EXISTS dbo.DeadlockCustomer;
CREATE TABLE dbo.DeadlockAddress
(
    AddressID int NOT NULL CONSTRAINT pk_deadlock_address PRIMARY KEY CLUSTERED,
    City nvarchar(30) NOT NULL
);
CREATE TABLE dbo.DeadlockCustomer
(
    CustomerID int NOT NULL CONSTRAINT pk_deadlock_customer PRIMARY KEY CLUSTERED,
    FirstName nvarchar(50) NOT NULL
);
INSERT dbo.DeadlockAddress(AddressID, City) VALUES (25,N'Redmond'), (26,N'Seattle');
INSERT dbo.DeadlockCustomer(CustomerID, FirstName) VALUES (19,N'Orlando'), (20,N'Keith');
ALTER DATABASE [perf_lab_deadlocks]
SET QUERY_STORE = ON (INTERVAL_LENGTH_MINUTES = 1);
