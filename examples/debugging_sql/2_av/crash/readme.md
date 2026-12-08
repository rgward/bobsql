# Access-violation reproduction source

Supporting native source for the [access-violation lab](../readme.md):
[crash.cpp](crash.cpp). Windows SDK headers are not bundled in this repository.

Read the parent walkthrough before building or loading this code. It exists
to support a controlled failure, not as a general utility. Building native
code requires a compatible Windows C++ toolchain; verify the architecture and
the parent's loading instructions instead of assuming a standalone executable.

## Obtain the Windows headers

Install Visual Studio with the **Desktop development with C++** workload and
the Windows SDK component selected. Alternatively, download the
[Windows SDK from Microsoft](https://developer.microsoft.com/windows/downloads/windows-sdk/)
if you already have a compatible C++ toolchain. See Microsoft's
[Windows SDK setup guidance](https://learn.microsoft.com/cpp/windows/how-to-use-the-windows-10-sdk-in-a-windows-desktop-application).

Use the installed SDK headers when building; do not copy them into this
repository. The source includes `windows.h`, which supplies the Windows types
through the SDK's include paths.

To inspect `STATUS_ACCESS_VIOLATION` during the walkthrough, open the SDK's
`winnt.h`, normally located at
`C:\Program Files (x86)\Windows Kits\10\Include\<SDK-version>\um\winnt.h`,
and search for that name.

Never run crash reproductions in production. Preserve the lab's diagnostic
evidence and follow the parent lab's teardown.
