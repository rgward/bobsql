@echo off
ostress -Sbwazuresqlserver.database.windows.net -ifilluptable.sql -dbwazuresqlhyper80 -n10 -q -Uthewandog
exit /b %errorlevel%