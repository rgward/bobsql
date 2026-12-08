@echo off
ostress -Sbwazuresqlserver.database.windows.net -iselinto*.sql -dbwazuresqlhyper80 -q -Uthewandog
exit /b %errorlevel%