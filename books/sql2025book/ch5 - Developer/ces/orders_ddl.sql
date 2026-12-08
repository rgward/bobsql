-- Runtime credentials: SQLCMD variables; never save supplied values in source.
IF N'$(MasterKeyPassword)' = N'$' + N'(MasterKeyPassword)' OR LEN(N'$(MasterKeyPassword)') = 0
BEGIN
    RAISERROR('Supply MasterKeyPassword using SQLCMD mode. See SECRET-SCANNING.md. Nothing was changed.', 16, 1);
    SET NOEXEC ON;
END;
GO
USE [MASTER];
GO
DROP DATABASE IF EXISTS ContosoOrders;
GO
CREATE DATABASE ContosoOrders;
GO
USE [ContosoOrders];
GO
ALTER DATABASE SCOPED CONFIGURATION SET PREVIEW_FEATURES = ON;
GO

-- Create the Master Key with a password.
CREATE MASTER KEY ENCRYPTION BY PASSWORD = '$(MasterKeyPassword)';
GO
CREATE DATABASE SCOPED CREDENTIAL eventhubscred
WITH IDENTITY = '<policy>',
SECRET = '<Primary Key>';
GO

CREATE TABLE Orders (
    OrderID INT PRIMARY KEY CLUSTERED IDENTITY,
    CustomerFirstName NVARCHAR(50),
    CustomerLastName NVARCHAR(50),
    Company NVARCHAR(100),
    SalesDate DATE,
    EstimatedShipDate DATE,
    ShippingID INT,
    ShippingLocation NVARCHAR(100),
    Product NVARCHAR(100),
    Quantity INT,
    Price DECIMAL(10, 2)
);
