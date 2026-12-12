using System.Diagnostics;

namespace ExfinApi.Setup;

public static class ServiceHelper
{
    public const string ServiceName = "ExfinApi";

    public static string InstallDir
    {
        get
        {
            var fromEnv = Environment.GetEnvironmentVariable("EXFIN_API_HOME");
            if (!string.IsNullOrWhiteSpace(fromEnv))
                return fromEnv.Trim();

            // Setup EXE yanında veya Program Files kurulum kökü
            var exeDir = AppContext.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
            return exeDir;
        }
    }

    public static (bool Ok, string Message) RunPowerShell(string scriptPath, string args = "")
    {
        if (!File.Exists(scriptPath))
            return (false, $"Script yok: {scriptPath}");

        var psi = new ProcessStartInfo
        {
            FileName = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.System),
                "WindowsPowerShell", "v1.0", "powershell.exe"),
            Arguments = $"-NoProfile -ExecutionPolicy Bypass -File \"{scriptPath}\" {args}",
            WorkingDirectory = InstallDir,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };

        using var p = Process.Start(psi);
        if (p is null) return (false, "PowerShell baslatilamadi");
        var stdout = p.StandardOutput.ReadToEnd();
        var stderr = p.StandardError.ReadToEnd();
        p.WaitForExit(120_000);
        var ok = p.ExitCode == 0;
        var msg = string.IsNullOrWhiteSpace(stdout) ? stderr : stdout;
        if (!ok && !string.IsNullOrWhiteSpace(stderr))
            msg = (msg + "\n" + stderr).Trim();
        return (ok, string.IsNullOrWhiteSpace(msg) ? $"exit={p.ExitCode}" : msg.Trim());
    }

    public static (bool Ok, string Message) InstallAndStart(int port)
    {
        var script = Path.Combine(InstallDir, "install-service.ps1");
        return RunPowerShell(script, $"-Port {port} -NonInteractive");
    }

    public static (bool Ok, string Message) TestMssql(
        string host, int port, string database, string user, string password, string driver)
    {
        // Lightweight TCP probe + optional SqlClient if available; avoid hard dependency
        try
        {
            using var tcp = new System.Net.Sockets.TcpClient();
            var task = tcp.ConnectAsync(host, port);
            if (!task.Wait(TimeSpan.FromSeconds(4)) || !tcp.Connected)
                return (false, $"TCP {host}:{port} ulasilamadi");
        }
        catch (Exception ex)
        {
            return (false, $"TCP hata: {ex.Message}");
        }

        // Optional: Microsoft.Data.SqlClient not referenced — keep package light.
        // Full query test happens when API starts with pyodbc/ODBC.
        return (true, $"TCP OK ({host}:{port}). API basladiginda ODBC ile dogrulanir. DB={database} User={user} Driver={driver}");
    }
}
