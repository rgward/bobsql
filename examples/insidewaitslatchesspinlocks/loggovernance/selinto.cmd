@echo off
ostress -Sbwazuresqlserver.database.windows.net -iselinto.sql -dbwazuresqldb -q -Uthewandog
exit /b %errorlevel%