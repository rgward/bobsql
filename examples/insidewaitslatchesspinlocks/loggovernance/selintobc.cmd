@echo off
ostress -Sbwazuresqlserver.database.windows.net -iselinto.sql -dbwazuresqldbbc -q -Uthewandog
exit /b %errorlevel%