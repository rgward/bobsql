-- =============================================
-- Script: 03_enable_rest_endpoint.sql
-- Purpose: Enable sp_invoke_external_rest_endpoint for SQL Server 2025
--          and restrict permissions in FoundryLocalTest
-- Note: Review permissions even if the feature is already enabled
-- Prerequisite: Run against master with sysadmin
-- =============================================
USE master;
GO

-- Enable the external REST endpoint feature (disabled by default in SQL Server 2025)
EXEC sp_configure 'external rest endpoint enabled', 1;
RECONFIGURE WITH OVERRIDE;
GO

USE FoundryLocalTest;
GO

-- Remove the legacy database-wide grant, including on existing lab deployments.
REVOKE EXECUTE ANY EXTERNAL ENDPOINT FROM [public];
GO

IF DATABASE_PRINCIPAL_ID(N'NIMDemoEndpointCaller') IS NULL
    CREATE ROLE [NIMDemoEndpointCaller] AUTHORIZATION [dbo];
GO

GRANT EXECUTE ANY EXTERNAL ENDPOINT TO [NIMDemoEndpointCaller];
GO

-- Only after review: ALTER ROLE [NIMDemoEndpointCaller] ADD MEMBER [YourTrustedDemoUser];
PRINT 'External REST endpoint enabled. Only explicitly authorized demo users should join NIMDemoEndpointCaller.';
GO
