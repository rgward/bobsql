# Security Policy

## About this repository

BobSQL is a personally maintained collection of SQL Server and Azure SQL
examples, demonstrations, and troubleshooting material. It is not an
official Microsoft product support channel.

Examples are provided as-is for educational use. Review scripts before
running them and use disposable lab environments, not production systems.

## Reporting a vulnerability

Please do not report security vulnerabilities, exposed credentials, or
sensitive data through public issues or pull requests.

Submit a private report using
[GitHub's vulnerability reporting feature](https://github.com/rgward/bobsql/security/advisories/new).
This requires a public repository with private vulnerability reporting enabled.
If the form is unavailable, open an issue requesting a private reporting channel
without disclosing vulnerability details or sensitive information.

Include the affected file and commit, reproduction steps, potential impact,
and any suggested remediation. Do not include live credentials or private data.

Reports are reviewed on a best-effort basis. There is no guaranteed response
or remediation timeline. Fixes generally target the main branch; historical
examples and older commits may not receive updates.

## Microsoft products and services

For vulnerabilities in Microsoft products or services rather than this
repository's examples, follow the
[Microsoft Security Response Center guidance](https://www.microsoft.com/msrc).

## Exposed credentials

If you discover a committed credential, report its location privately.
Revoke or rotate any affected credential you control immediately; deleting
it from a file does not remove it from Git history.