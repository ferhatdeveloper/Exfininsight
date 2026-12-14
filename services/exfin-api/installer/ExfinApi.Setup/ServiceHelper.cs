using System.Diagnostics;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;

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

            // Setup EXE yaninda veya Program Files kurulum koku
            var exeDir = AppContext.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
            return exeDir;
        }
    }

    /// <summary>
    /// Prefer first non-loopback IPv4 on Ethernet/Wi-Fi; else any IPv4; else hostname; else 127.0.0.1.
    /// </summary>
    public static string GetPreferredIPv4()
    {
        try
        {
            string? ethernetOrWifi = null;
            string? anyUnicast = null;

            foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != OperationalStatus.Up)
                    continue;
                if (ni.NetworkInterfaceType is NetworkInterfaceType.Loopback or NetworkInterfaceType.Tunnel)
                    continue;

                var props = ni.GetIPProperties();
                foreach (var uni in props.UnicastAddresses)
                {
                    if (uni.Address.AddressFamily != AddressFamily.InterNetwork)
                        continue;
                    if (IPAddress.IsLoopback(uni.Address))
                        continue;

                    var ip = uni.Address.ToString();
                    anyUnicast ??= ip;

                    if (ni.NetworkInterfaceType is NetworkInterfaceType.Ethernet
                        or NetworkInterfaceType.Wireless80211
                        or NetworkInterfaceType.GigabitEthernet)
                    {
                        ethernetOrWifi ??= ip;
                    }
                }
            }

            if (!string.IsNullOrEmpty(ethernetOrWifi))
                return ethernetOrWifi;
            if (!string.IsNullOrEmpty(anyUnicast))
                return anyUnicast;
        }
        catch
        {
            // fall through
        }

        try
        {
            foreach (var addr in Dns.GetHostAddresses(Dns.GetHostName()))
            {
                if (addr.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(addr))
                    return addr.ToString();
            }
        }
        catch
        {
            // fall through
        }

        try
        {
            var host = Dns.GetHostName();
            if (!string.IsNullOrWhiteSpace(host))
                return host.Trim();
        }
        catch
        {
            // fall through
        }

        return "127.0.0.1";
    }

    public static string FormatClientApiUrl(int port)
    {
        var host = GetPreferredIPv4();
        return $"http://{host}:{port}";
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

    public static (bool Ok, string Message) StopAndRemove()
    {
        var script = Path.Combine(InstallDir, "install-service.ps1");
        return RunPowerShell(script, "-Uninstall -NonInteractive");
    }

    public static (bool Ok, string Message) InstallAndStart(int port)
    {
        // Upgrade-safe: stop/remove existing service, then install (script also removes).
        _ = StopAndRemove();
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

        // Optional: Microsoft.Data.SqlClient not referenced - keep package light.
        // Full query test happens when API starts with pyodbc/ODBC.
        return (true, $"TCP OK ({host}:{port}). API basladiginda ODBC ile dogrulanir. DB={database} User={user} Driver={driver}");
    }
}
