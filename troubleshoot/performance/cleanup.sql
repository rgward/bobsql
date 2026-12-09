SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_NAME() NOT IN
    (N'perf_lab_missing_index', N'perf_lab_antipattern', N'perf_lab_cpu_capacity',
     N'perf_lab_blocking', N'perf_lab_deadlocks', N'perf_lab_memorygrant',
     N'perf_lab_read_io', N'perf_lab_memory_pressure', N'perf_lab_healthy_cache')
    OR COALESCE(CONVERT(nvarchar(128), SESSION_CONTEXT(N'performance_lab')), N'') <> DB_NAME()
    THROW 51000, 'Stop: connect to an approved disposable performance lab database.', 1;
IF @@TRANCOUNT <> 0
    THROW 51001, 'Stop: roll back this connection and stop all workload connections first.', 1;

-- This file never drops a database or restores database settings.
DROP PROCEDURE IF EXISTS dbo.getcustomer;
DROP PROCEDURE IF EXISTS dbo.getcustomer_byid;
DROP TABLE IF EXISTS dbo.customers;
DROP TABLE IF EXISTS dbo.readings;
DROP TABLE IF EXISTS dbo.cache_pages;
DROP TABLE IF EXISTS dbo.BlockingOrders;
DROP TABLE IF EXISTS dbo.DeadlockAddress;
DROP TABLE IF EXISTS dbo.DeadlockCustomer;
EXEC sys.sp_set_session_context @key = N'performance_lab', @value = NULL;
