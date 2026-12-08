-- Runtime credentials: SQLCMD variables; never save supplied values in source.
IF N'$(SqlLoginPassword)' = N'$' + N'(SqlLoginPassword)' OR LEN(N'$(SqlLoginPassword)') = 0
BEGIN
    RAISERROR('Supply SqlLoginPassword using SQLCMD mode. See SECRET-SCANNING.md. Nothing was changed.', 16, 1);
    SET NOEXEC ON;
END;
GO
-- Create a login with a strong password
IF EXISTS (SELECT * FROM sys.server_principals WHERE NAME = 'guyinacube')
BEGIN
DROP LOGIN guyinacube;
END
GO

-- Create a login with a strong password
CREATE LOGIN guyinacube
WITH PASSWORD = '$(SqlLoginPassword)'
GO

-- Create a user in the guyinacubedb database for the login
USE guyinacubedb;
GO

CREATE USER guyinacube FOR LOGIN guyinacube;
GO

ALTER ROLE [db_owner] ADD MEMBER guyinacube;
GO

GRANT SELECT ON bigtab TO guyinacube;
GO

GRANT SHOWPLAN TO guyinacube;
GO
