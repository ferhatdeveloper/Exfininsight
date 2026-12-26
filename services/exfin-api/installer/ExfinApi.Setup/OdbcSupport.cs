using System.Diagnostics;
using Microsoft.Win32;

namespace ExfinApi.Setup;

/// <summary>
/// ODBC driver lives on the API/Setup host. Remote SQL only needs host/port.
/// </summary>
public static class OdbcSupport
{
    public const string Driver18 = "ODBC Driver 18 for SQL Server";
    public const string Driver17 = "ODBC Driver 17 for SQL Server";

    private static readonly string[] Preferred =
    {
        Driver18,
        Driver17,
        "ODBC Driver 13 for SQL Server",
        "SQL Server Native Client 11.0",
        "SQL Server",
    };

    public static IReadOnlyList<string> ListInstalledSqlDrivers()
    {
        var found = new List<string>();
        Collect(RegistryView.Registry64, found);
        Collect(RegistryView.Registry32, found);
        return found;
    }

    public static string? BestInstalledDriver()
    {
        var installed = ListInstalledSqlDrivers();
        foreach (var pref in Preferred)
        {
            if (installed.Contains(pref, StringComparer.OrdinalIgnoreCase))
                return pref;
        }
        return installed.Count > 0 ? installed[0] : null;
    }

    public static string ResolveDriver(string? requested)
    {
        var installed = ListInstalledSqlDrivers();
        var want = (requested ?? "").Trim();
        if (!string.IsNullOrWhiteSpace(want) &&
            installed.Contains(want, StringComparer.OrdinalIgnoreCase))
            return want;
        return BestInstalledDriver() ?? (string.IsNullOrWhiteSpace(want) ? Driver18 : want);
    }

    public static (bool Ok, string Message) EnsureDriverInstalled()
    {
        var best = BestInstalledDriver();
        if (!string.IsNullOrWhiteSpace(best))
            return (true, "ODBC OK: " + best);

        var msi = FindMsi();
        if (msi is null)
        {
            var script = Path.Combine(ServiceHelper.InstallDir, "ensure-odbc-driver.ps1");
            if (File.Exists(script))
            {
                var (ok, output) = RunPowerShell(script);
                best = BestInstalledDriver();
                if (!string.IsNullOrWhiteSpace(best))
                    return (true, "ODBC kuruldu: " + best);
                return (false, string.IsNullOrWhiteSpace(output)
                    ? "ODBC Driver 18 kurulamadi (MSI yok / internet yok)."
                    : output);
            }
            return (false,
                "Bu API sunucusunda SQL Server ODBC surucusu yok. " +
                "DB uzak olsa da surucu bu makineye kurulur. redist\\msodbcsql.msi bulunamadi.");
        }

        var code = RunMsiexec(msi);
        best = BestInstalledDriver();
        if (!string.IsNullOrWhiteSpace(best))
            return (true, "ODBC kuruldu: " + best);
        return (false, "ODBC Driver 18 kurulumu basarisiz (msiexec " + code + ").");
    }

    public static string MissingDriverMessage(string? requested)
    {
        var installed = ListInstalledSqlDrivers();
        var listed = installed.Count == 0 ? "(yok)" : string.Join(", ", installed);
        return
            "ODBC IM002: istenen surucu bu API sunucusunda kayitli degil. " +
            "SQL IP dogru olsa da surucu DB sunucusuna degil, API/Setup makinesine kurulur. " +
            "Istenen: " + (string.IsNullOrWhiteSpace(requested) ? Driver17 : requested.Trim()) +
            ". Yuklu: " + listed +
            ". Kurulum ODBC Driver 18'i bu sunucuya kurar; sonra tekrar test edin.";
    }

    private static void Collect(RegistryView view, List<string> found)
    {
        try
        {
            using var baseKey = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, view);
            using var key = baseKey.OpenSubKey(@"SOFTWARE\ODBC\ODBCINST.INI\ODBC Drivers");
            if (key is null) return;
            foreach (var pref in Preferred)
            {
                var val = key.GetValue(pref) as string;
                if (string.Equals(val, "Installed", StringComparison.OrdinalIgnoreCase) &&
                    !found.Contains(pref, StringComparer.OrdinalIgnoreCase))
                    found.Add(pref);
            }
        }
        catch
        {
            // ignore view errors
        }
    }

    private static string? FindMsi()
    {
        var roots = new[]
        {
            ServiceHelper.InstallDir,
            AppContext.BaseDirectory,
        };
        foreach (var root in roots)
        {
            if (string.IsNullOrWhiteSpace(root)) continue;
            foreach (var rel in new[] { Path.Combine("redist", "msodbcsql.msi"), "msodbcsql.msi" })
            {
                var p = Path.Combine(root, rel);
                if (File.Exists(p)) return p;
            }
        }
        return null;
    }

    private static int RunMsiexec(string msi)
    {
        var psi = new ProcessStartInfo
        {
            FileName = Path.Combine(Environment.SystemDirectory, "msiexec.exe"),
            Arguments = "/i \"" + msi + "\" /qn /norestart IACCEPTMSODBCSQLLICENSETERMS=YES ADDLOCAL=ALL",
            UseShellExecute = false,
            CreateNoWindow = true,
        };
        using var p = Process.Start(psi);
        if (p is null) return -1;
        p.WaitForExit();
        return p.ExitCode;
    }

    private static (bool Ok, string Output) RunPowerShell(string script)
    {
        var psi = new ProcessStartInfo
        {
            FileName = Path.Combine(Environment.SystemDirectory, "WindowsPowerShell", "v1.0", "powershell.exe"),
            Arguments = "-NoProfile -ExecutionPolicy Bypass -File \"" + script + "\" -InstallDir \"" + ServiceHelper.InstallDir + "\"",
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        using var p = Process.Start(psi);
        if (p is null) return (false, "powershell start failed");
        var stdout = p.StandardOutput.ReadToEnd();
        var stderr = p.StandardError.ReadToEnd();
        p.WaitForExit();
        var text = (stdout + "\n" + stderr).Trim();
        return (p.ExitCode == 0, text);
    }
}
