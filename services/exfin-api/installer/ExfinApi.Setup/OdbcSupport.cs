using System.Diagnostics;
using Microsoft.Win32;

namespace ExfinApi.Setup;

/// <summary>
/// ODBC driver lives on the API/Setup host. Remote SQL only needs host/port.
/// New Windows: Driver 18. Older Windows: Driver 17, then Native Client / built-in SQL Server.
/// </summary>
public static class OdbcSupport
{
    public const string Driver18 = "ODBC Driver 18 for SQL Server";
    public const string Driver17 = "ODBC Driver 17 for SQL Server";
    public const string Driver13 = "ODBC Driver 13 for SQL Server";
    public const string Driver11 = "ODBC Driver 11 for SQL Server";
    public const string NativeClient11 = "SQL Server Native Client 11.0";
    public const string NativeClient10 = "SQL Server Native Client 10.0";
    public const string LegacySqlServer = "SQL Server";

    public const string Driver18Url = "https://go.microsoft.com/fwlink/?linkid=2378279";
    // 17.10.6.1: broader older-Windows coverage than the newest 17.x line.
    public const string Driver17Url = "https://go.microsoft.com/fwlink/?linkid=2266337";

    private static readonly string[] Modern =
    {
        Driver18,
        Driver17,
        Driver13,
        Driver11,
    };

    private static readonly string[] Legacy =
    {
        NativeClient11,
        NativeClient10,
        LegacySqlServer,
    };

    private static readonly string[] Preferred = Modern.Concat(Legacy).ToArray();

    public static IReadOnlyList<string> ListInstalledSqlDrivers()
    {
        var found = new List<string>();
        Collect(RegistryView.Registry64, found);
        return found;
    }

    public static string? BestInstalledDriver()
    {
        return BestModernDriver() ?? BestLegacyDriver();
    }

    public static string? BestModernDriver()
    {
        var installed = ListInstalledSqlDrivers();
        foreach (var pref in Modern)
        {
            if (installed.Contains(pref, StringComparer.OrdinalIgnoreCase))
                return pref;
        }
        return null;
    }

    public static bool IsModernDriver(string? name)
    {
        var n = (name ?? "").Trim();
        return Modern.Contains(n, StringComparer.OrdinalIgnoreCase);
    }

    public static bool SupportsEncryptAttrs(string? name)
    {
        var n = (name ?? "").Trim();
        if (string.IsNullOrWhiteSpace(n)) return false;
        if (n.Equals(LegacySqlServer, StringComparison.OrdinalIgnoreCase))
            return false;
        if (IsModernDriver(n)) return true;
        if (n.IndexOf("Native Client", StringComparison.OrdinalIgnoreCase) >= 0)
            return true;
        return false;
    }

    public static string ResolveDriver(string? requested)
    {
        var installed = ListInstalledSqlDrivers();
        var want = (requested ?? "").Trim();
        if (!string.IsNullOrWhiteSpace(want) &&
            installed.Contains(want, StringComparer.OrdinalIgnoreCase))
            return want;
        return BestInstalledDriver()
            ?? (string.IsNullOrWhiteSpace(want) ? PreferredDriverForThisWindows() : want);
    }

    public static IReadOnlyList<string> CandidateDrivers(string? requested)
    {
        var installed = ListInstalledSqlDrivers();
        var list = new List<string>();
        void Add(string? name)
        {
            var n = (name ?? "").Trim();
            if (n.Length == 0) return;
            if (!list.Contains(n, StringComparer.OrdinalIgnoreCase))
                list.Add(n);
        }

        Add(ResolveDriver(requested));
        foreach (var d in installed) Add(d);
        if (list.Count == 0)
            Add(string.IsNullOrWhiteSpace(requested) ? PreferredDriverForThisWindows() : requested);
        return list;
    }

    public static string BuildConnectionString(
        string driver, string host, int port, string database, string user, string password)
    {
        var drvEsc = driver.Replace("}", "}}");
        var cs =
            $"Driver={{{drvEsc}}};Server={host.Trim()},{port};Database={database.Trim()};" +
            $"Uid={user.Trim()};Pwd={password};";
        // Encrypt / TrustServerCertificate are invalid on the built-in "SQL Server" driver (01S00).
        if (SupportsEncryptAttrs(driver))
            cs += "Encrypt=no;TrustServerCertificate=yes;";
        return cs;
    }

    public static (bool Ok, string Message) EnsureDriverInstalled()
    {
        var modern = BestModernDriver();
        if (!string.IsNullOrWhiteSpace(modern))
            return (true, "ODBC OK: " + modern);

        var notes = new List<string>();
        foreach (var pack in PreferredInstallersForThisWindows())
        {
            var msi = FindMsi(pack.FileNames);
            if (msi is null)
                msi = TryDownloadMsi(pack.Url, pack.FileNames[0]);
            if (msi is null)
            {
                notes.Add(pack.Label + " MSI yok");
                continue;
            }

            var code = RunMsiexec(msi);
            modern = BestModernDriver();
            if (!string.IsNullOrWhiteSpace(modern))
                return (true, "ODBC kuruldu: " + modern);
            notes.Add(pack.Label + " msiexec " + code);
        }

        var script = Path.Combine(ServiceHelper.InstallDir, "ensure-odbc-driver.ps1");
        if (File.Exists(script))
        {
            var (_, output) = RunPowerShell(script);
            modern = BestModernDriver();
            if (!string.IsNullOrWhiteSpace(modern))
                return (true, "ODBC kuruldu: " + modern);
            if (!string.IsNullOrWhiteSpace(output))
                notes.Add(output);
        }

        var fallback = BestLegacyDriver();
        if (!string.IsNullOrWhiteSpace(fallback))
        {
            return (true,
                "ODBC OK: " + fallback +
                " (bu Windows surumunde modern surucu kurulamadi; yerlesik surucu kullanilacak)");
        }

        var detail = notes.Count == 0 ? "MSI yok / internet yok" : string.Join("; ", notes);
        return (false,
            "Bu API sunucusunda SQL Server ODBC surucusu yok. " +
            "DB uzak olsa da surucu bu makineye kurulur. " + detail);
    }

    public static string MissingDriverMessage(string? requested)
    {
        var installed = ListInstalledSqlDrivers();
        var listed = installed.Count == 0 ? "(yok)" : string.Join(", ", installed);
        return
            "ODBC IM002: istenen surucu bu API sunucusunda kayitli degil. " +
            "SQL IP dogru olsa da surucu DB sunucusuna degil, API/Setup makinesine kurulur. " +
            "Istenen: " + (string.IsNullOrWhiteSpace(requested) ? PreferredDriverForThisWindows() : requested.Trim()) +
            ". Yuklu: " + listed +
            ". Kurulum yeni Windows'ta Driver 18, eski Windows'ta Driver 17 dener; sonra tekrar test edin.";
    }

    public static bool PrefersDriver18()
    {
        // Driver 18: Windows 10 1607+ / Server 2016+ (build 14393).
        return WindowsBuild() >= 14393;
    }

    public static string PreferredDriverForThisWindows()
    {
        return PrefersDriver18() ? Driver18 : Driver17;
    }

    private static int WindowsBuild()
    {
        try
        {
            using var key = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
            var raw = key?.GetValue("CurrentBuildNumber") as string
                      ?? key?.GetValue("CurrentBuild") as string;
            if (int.TryParse(raw, out var build) && build > 0)
                return build;
        }
        catch
        {
            // fall through
        }
        var v = Environment.OSVersion.Version;
        if (v.Major >= 10) return 14393;
        return 0;
    }

    private sealed record InstallerPack(string Label, string Url, string[] FileNames);

    private static InstallerPack[] PreferredInstallersForThisWindows()
    {
        var d18 = new InstallerPack("Driver 18", Driver18Url, new[] { "msodbcsql18.msi", "msodbcsql.msi" });
        var d17 = new InstallerPack("Driver 17", Driver17Url, new[] { "msodbcsql17.msi" });
        return PrefersDriver18() ? new[] { d18, d17 } : new[] { d17, d18 };
    }

    private static string? BestLegacyDriver()
    {
        var installed = ListInstalledSqlDrivers();
        foreach (var pref in Legacy)
        {
            if (installed.Contains(pref, StringComparer.OrdinalIgnoreCase))
                return pref;
        }
        return null;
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

    private static string? FindMsi(IEnumerable<string> names)
    {
        var roots = new[]
        {
            ServiceHelper.InstallDir,
            AppContext.BaseDirectory,
        };
        foreach (var root in roots)
        {
            if (string.IsNullOrWhiteSpace(root)) continue;
            foreach (var name in names)
            {
                foreach (var rel in new[] { Path.Combine("redist", name), name })
                {
                    var p = Path.Combine(root, rel);
                    if (File.Exists(p)) return p;
                }
            }
        }
        return null;
    }

    private static string? TryDownloadMsi(string url, string fileName)
    {
        try
        {
            var redist = Path.Combine(ServiceHelper.InstallDir, "redist");
            Directory.CreateDirectory(redist);
            var dest = Path.Combine(redist, fileName);
            using var http = new HttpClient { Timeout = TimeSpan.FromMinutes(3) };
            var bytes = http.GetByteArrayAsync(url).GetAwaiter().GetResult();
            if (bytes.Length < 1_000_000) return null;
            File.WriteAllBytes(dest, bytes);
            return dest;
        }
        catch
        {
            return null;
        }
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
