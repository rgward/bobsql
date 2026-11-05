USE master;
GO
CREATE LOGIN sqladmin WITH PASSWORD = '<REDACTED-DEMO-CREDENTIAL>';
GO
EXEC sp_addsrvrolemember 'sqladmin', 'sysadmin';  
GO