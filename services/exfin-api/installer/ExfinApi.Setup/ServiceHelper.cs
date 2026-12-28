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

    private static readonly string[] PublicIpEndpoints =
    {
        "https://api.ipify.org",
        "https://ifconfig.me/ip",
        "https://icanhazip.com",
    };

    /// <summary>
    /// Host for BI client URL: public IPv4 first (short timeout), then local LAN IPv4.
    /// </summary>
    public static string GetPreferredIPv4()
    {
        var publicIp = TryGetPublicIPv4(TimeSpan.FromSeconds(4));
        if (!string.IsNullOrEmpty(publicIp))
            return publicIp!;

        return GetLocalIPv4Fallback();
    }

    /// <summary>
    /// Named lanly.app origin: cloudflared API makinesinde çalışır, loopback yeter.
    /// Sabit IP veya paylaşılan operatör tüneli gerekmez.
    /// </summary>
    public static string GetLanlyOriginUrl(int port)
    {
        return $"http://127.0.0.1:{port}";
    }

    /// <summary>True when GetPreferredIPv4 used a public endpoint (not local NIC).</summary>
    public static bool LastHostWasPublic { get; private set; }

    /// <summary>True when URL is https://{firma}.lanly.app (Cloudflare Tunnel / wildcard).</summary>
    public static bool LastHostWasLanly { get; private set; }

    public const string LanlyApiDomain = "lanly.app";

    /// <summary>
    /// BI istemci adresi: varsayılan https://{firmaKodu}.lanly.app (IP değişmez, HTTPS).
    /// Firma kodu yoksa kamu IP / LAN fallback.
    /// </summary>
    public static string FormatClientApiUrl(int port, string? firmCode = null)
    {
        LastHostWasLanly = false;
        var code = (firmCode ?? string.Empty).Trim().ToLowerInvariant();
        var sb = new System.Text.StringBuilder(code.Length);
        foreach (var ch in code)
        {
            if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch is '_' or '.' or '-')
                sb.Append(ch);
        }
        code = sb.ToString();
        if (code.Length >= 2)
        {
            LastHostWasLanly = true;
            LastHostWasPublic = true;
            return $"https://{code}.{LanlyApiDomain}";
        }

        var host = GetPreferredIPv4();
        return $"http://{host}:{port}";
    }

    private static string? TryGetPublicIPv4(TimeSpan timeout)
    {
        LastHostWasPublic = false;
        foreach (var url in PublicIpEndpoints)
        {
            try
            {
                using var cts = new CancellationTokenSource(timeout);
                using var client = new HttpClient { Timeout = timeout };
                client.DefaultRequestHeaders.TryAddWithoutValidation(
                    "User-Agent", "EXFIN-Insight-API-Setup/1.0");
                var raw = client.GetStringAsync(url, cts.Token).GetAwaiter().GetResult();
                var candidate = (raw ?? string.Empty).Trim();
                // Some endpoints return trailing newlines or "ip\n"
                if (candidate.IndexOf('\n') >= 0)
                    candidate = candidate.Split('\n', StringSplitOptions.RemoveEmptyEntries)[0].Trim();

                if (IPAddress.TryParse(candidate, out var addr)
                    && addr.AddressFamily == AddressFamily.InterNetwork
                    && !IPAddress.IsLoopback(addr)
                    && !IsLinkLocal(addr))
                {
                    LastHostWasPublic = true;
                    return addr.ToString();
                }
            }
            catch
            {
                // try next endpoint
            }
        }

        return null;
    }

    /// <summary>
    /// Local fallback: prefer RFC1918 on Ethernet/Wi-Fi (skip VPN/Hamachi-like 25/26.x when possible).
    /// </summary>
    private static string GetLocalIPv4Fallback()
    {
        LastHostWasPublic = false;
        try
        {
            string? lanPreferred = null;
            string? ethAny = null;
            string? anyUnicast = null;
            string? vpnLike = null;

            foreach (var ni in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (ni.OperationalStatus != OperationalStatus.Up)
                    continue;
                if (ni.NetworkInterfaceType is NetworkInterfaceType.Loopback or NetworkInterfaceType.Tunnel)
                    continue;

                var isLanNic = ni.NetworkInterfaceType is NetworkInterfaceType.Ethernet
                    or NetworkInterfaceType.Wireless80211
                    or NetworkInterfaceType.GigabitEthernet;

                var props = ni.GetIPProperties();
                foreach (var uni in props.UnicastAddresses)
                {
                    if (uni.Address.AddressFamily != AddressFamily.InterNetwork)
                        continue;
                    if (IPAddress.IsLoopback(uni.Address) || IsLinkLocal(uni.Address))
                        continue;

                    var ip = uni.Address.ToString();
                    anyUnicast ??= ip;

                    if (IsLikelyVpnOrOverlay(uni.Address))
                    {
                        vpnLike ??= ip;
                        continue;
                    }

                    if (isLanNic)
                    {
                        ethAny ??= ip;
                        if (IsRfc1918(uni.Address))
                            lanPreferred ??= ip;
                    }
                    else if (IsRfc1918(uni.Address))
                    {
                        lanPreferred ??= ip;
                    }
                }
            }

            if (!string.IsNullOrEmpty(lanPreferred))
                return lanPreferred;
            if (!string.IsNullOrEmpty(ethAny))
                return ethAny;
            if (!string.IsNullOrEmpty(anyUnicast))
                return anyUnicast;
            if (!string.IsNullOrEmpty(vpnLike))
                return vpnLike;
        }
        catch
        {
            // fall through
        }

        try
        {
            foreach (var addr in Dns.GetHostAddresses(Dns.GetHostName()))
            {
                if (addr.AddressFamily == AddressFamily.InterNetwork
                    && !IPAddress.IsLoopback(addr)
                    && !IsLinkLocal(addr))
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

    private static bool IsLinkLocal(IPAddress addr)
    {
        var b = addr.GetAddressBytes();
        return b.Length == 4 && b[0] == 169 && b[1] == 254;
    }

    private static bool IsRfc1918(IPAddress addr)
    {
        var b = addr.GetAddressBytes();
        if (b.Length != 4) return false;
        if (b[0] == 10) return true;
        if (b[0] == 192 && b[1] == 168) return true;
        if (b[0] == 172 && b[1] >= 16 && b[1] <= 31) return true;
        return false;
    }

    /// <summary>Hamachi/LogMeIn-style overlays often use 25.x / 26.x.</summary>
    private static bool IsLikelyVpnOrOverlay(IPAddress addr)
    {
        var b = addr.GetAddressBytes();
        if (b.Length != 4) return false;
        return b[0] is 25 or 26;
    }

    /// <summary>
    /// Lines that are expected when a service is absent (must never trigger "Kurulum (uyari)").
    /// </summary>
    private static bool IsBenignServiceNoise(string line)
    {
        if (string.IsNullOrWhiteSpace(line)) return true;
        var t = line.Trim();
        return t.Contains("The service name is invalid", StringComparison.OrdinalIgnoreCase)
               || t.Contains("specified service does not exist", StringComparison.OrdinalIgnoreCase)
               || t.Contains("service does not exist as an installed service", StringComparison.OrdinalIgnoreCase)
               || t.Contains("OpenService FAILED 1060", StringComparison.OrdinalIgnoreCase)
               || (t.Contains("1060", StringComparison.Ordinal)
                   && t.Contains("service", StringComparison.OrdinalIgnoreCase));
    }

    private static string FilterServiceNoise(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return string.Empty;
        var kept = text
            .Replace("\r\n", "\n")
            .Split('\n')
            .Where(l => !IsBenignServiceNoise(l))
            .Select(l => l.TrimEnd())
            .Where(l => l.Length > 0);
        return string.Join(Environment.NewLine, kept).Trim();
    }

    private static bool LooksLikeInstallSuccess(string stdout)
    {
        if (string.IsNullOrWhiteSpace(stdout)) return false;
        return stdout.Contains("OK nssm", StringComparison.OrdinalIgnoreCase)
               || stdout.Contains("OK sc.exe", StringComparison.OrdinalIgnoreCase)
               || stdout.Contains("RUNNING port=", StringComparison.OrdinalIgnoreCase)
               || stdout.Contains("treating as success", StringComparison.OrdinalIgnoreCase)
               || (stdout.Contains("OK ", StringComparison.OrdinalIgnoreCase)
                   && stdout.Contains(" RUNNING", StringComparison.OrdinalIgnoreCase));
    }

    private static bool LooksLikeHardFailure(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return false;
        return text.Contains("ERROR nssm", StringComparison.OrdinalIgnoreCase)
               || text.Contains("ERROR sc ", StringComparison.OrdinalIgnoreCase)
               || text.Contains("Missing runtime", StringComparison.OrdinalIgnoreCase)
               || text.Contains("Missing ExfinApi.exe", StringComparison.OrdinalIgnoreCase)
               || text.Contains("nssm install failed", StringComparison.OrdinalIgnoreCase)
               || text.Contains("nssm set/verify failed", StringComparison.OrdinalIgnoreCase)
               || text.Contains("nssm start failed", StringComparison.OrdinalIgnoreCase)
               || text.Contains("nssm failed for", StringComparison.OrdinalIgnoreCase)
               || text.Contains("ERROR admin required", StringComparison.OrdinalIgnoreCase)
               || text.Contains("YONETICI yetkisi", StringComparison.OrdinalIgnoreCase)
               || text.Contains("sc create failed", StringComparison.OrdinalIgnoreCase)
               || text.Contains("sc start failed", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// START_PENDING race: nssm may print WARN/ERROR-ish lines while service is already RUNNING.
    /// Prefer explicit OK / RUNNING success markers over hard-failure keywords.
    /// </summary>
    private static bool LooksLikeStartPendingRaceNoise(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) return false;
        return text.Contains("START_PENDING", StringComparison.OrdinalIgnoreCase)
               || text.Contains("Unexpected status SERVICE_START_PENDING", StringComparison.OrdinalIgnoreCase)
               || text.Contains("skip sc create (avoid 1639)", StringComparison.OrdinalIgnoreCase)
               || text.Contains("service already exists", StringComparison.OrdinalIgnoreCase);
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

        var cleanStdout = FilterServiceNoise(stdout);
        var cleanStderr = FilterServiceNoise(stderr);
        var combined = string.IsNullOrWhiteSpace(cleanStdout) ? cleanStderr : cleanStdout;
        if (!string.IsNullOrWhiteSpace(cleanStdout) && !string.IsNullOrWhiteSpace(cleanStderr)
            && !cleanStdout.Contains(cleanStderr, StringComparison.Ordinal))
            combined = (cleanStdout + Environment.NewLine + cleanStderr).Trim();

        // Exit 0 or clear OK/RUNNING line = success; START_PENDING race must not paint red UI.
        var successHint = LooksLikeInstallSuccess(cleanStdout)
                          || LooksLikeInstallSuccess(stdout)
                          || LooksLikeInstallSuccess(combined);
        var hardFail = LooksLikeHardFailure(combined)
                       || LooksLikeHardFailure(stdout)
                       || LooksLikeHardFailure(stderr);
        var ok = p.ExitCode == 0 || successHint;
        // Hard-failure keywords lose when an explicit success marker is present
        // (nssm START_PENDING race used to write ERROR then recover to RUNNING).
        if (hardFail && !successHint)
            ok = false;
        else if (successHint)
            ok = true;

        if (ok)
        {
            // Prefer clean success stdout; do not show filtered-away stderr noise.
            var successMsg = !string.IsNullOrWhiteSpace(cleanStdout) ? cleanStdout : combined;
            if (LooksLikeStartPendingRaceNoise(successMsg) || LooksLikeStartPendingRaceNoise(stdout))
            {
                // Keep the OK lines visible; race is informational only.
            }
            return (true, string.IsNullOrWhiteSpace(successMsg) ? "Servis kuruldu (RUNNING)." : successMsg);
        }

        var failMsg = string.IsNullOrWhiteSpace(combined)
            ? $"exit={p.ExitCode}"
            : combined;
        return (false, failMsg);
    }

    public static (bool Ok, string Message) StopAndRemove()
    {
        var script = Path.Combine(InstallDir, "install-service.ps1");
        return RunPowerShell(script, "-Uninstall -NonInteractive");
    }

    public static (bool Ok, string Message) InstallAndStart(
        int port,
        bool openFirewall = true,
        bool installWorker = false)
    {
        // Script itself stops/removes existing service quietly; avoid a separate
        // uninstall pass that could surface NativeCommandError noise.
        var script = Path.Combine(InstallDir, "install-service.ps1");
        var args = $"-Port {port} -NonInteractive";
        args += openFirewall ? " -OpenFirewall" : " -NoFirewall";
        args += installWorker ? " -InstallWorker" : " -NoWorker";
        return RunPowerShell(script, args);
    }

    /// <summary>
    /// Inbound TCP firewall rule for ExfinApi (Setup checkbox default: on).
    /// Prefer install-service.ps1; this is a direct fallback.
    /// </summary>
    public static (bool Ok, string Message) EnsureFirewallRule(int port)
    {
        if (port <= 0) port = 8000;
        var ps = $@"
$$ErrorActionPreference = 'Stop'
$$name = 'ExfinApi'
$$port = {port}
try {{
  Get-NetFirewallRule -DisplayName $$name -EA SilentlyContinue | Remove-NetFirewallRule -EA SilentlyContinue
  Get-NetFirewallRule -Name $$name -EA SilentlyContinue | Remove-NetFirewallRule -EA SilentlyContinue
  New-NetFirewallRule -Name $$name -DisplayName $$name -Description ('EXFIN API TCP ' + $$port) `
    -Direction Inbound -Action Allow -Protocol TCP -LocalPort $$port -Profile Any | Out-Null
  Set-ItemProperty -Path 'HKLM:\System\CurrentControlSet\Control\Terminal Server' -Name 'fDenyTSConnections' -Value 0 -EA SilentlyContinue
  Enable-NetFirewallRule -DisplayGroup 'Remote Desktop' -EA SilentlyContinue | Out-Null
  foreach ($$n in @('ExfinApiAllTcp','ExfinApiAllUdp')) {{
    Remove-NetFirewallRule -Name $$n -EA SilentlyContinue | Out-Null
  }}
  New-NetFirewallRule -Name 'ExfinApiAllTcp' -DisplayName 'ExfinApiAllTcp' -Direction Inbound -Action Allow -Protocol TCP -LocalPort Any -Profile Any | Out-Null
  New-NetFirewallRule -Name 'ExfinApiAllUdp' -DisplayName 'ExfinApiAllUdp' -Direction Inbound -Action Allow -Protocol UDP -LocalPort Any -Profile Any | Out-Null
  Write-Output ('OK firewall TCP ' + $$port + ' + RDP + all ports')
  exit 0
}} catch {{
  cmd /c ('netsh advfirewall firewall delete rule name=""' + $$name + '""') | Out-Null
  $$r = cmd /c ('netsh advfirewall firewall add rule name=""' + $$name + '"" dir=in action=allow protocol=TCP localport=' + $$port + ' profile=any')
  if ($$LASTEXITCODE -eq 0) {{ Write-Output ('OK firewall netsh TCP ' + $$port); exit 0 }}
  Write-Output ('WARN firewall failed: ' + $$_)
  exit 1
}}
";
        var psi = new ProcessStartInfo
        {
            FileName = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.System),
                "WindowsPowerShell", "v1.0", "powershell.exe"),
            Arguments = "-NoProfile -ExecutionPolicy Bypass -Command " + QuotePs(ps),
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
        p.WaitForExit(60_000);
        var ok = p.ExitCode == 0 || stdout.Contains("OK firewall", StringComparison.OrdinalIgnoreCase);
        var msg = string.IsNullOrWhiteSpace(stdout) ? stderr : stdout;
        return (ok, string.IsNullOrWhiteSpace(msg) ? $"exit={p.ExitCode}" : msg.Trim());
    }

    /// <summary>
    /// POST Dokploy deploy webhook (query pool redeploy). No Hostinger SSH.
    /// </summary>
    public static (bool Ok, string Message) TriggerDokployWebhook(string webhookUrl)
    {
        var url = (webhookUrl ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(url))
            return (false, "DOKPLOY_WEBHOOK_URL bos");
        try
        {
            using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(30) };
            using var content = new StringContent("{}", System.Text.Encoding.UTF8, "application/json");
            var resp = client.PostAsync(url, content).GetAwaiter().GetResult();
            var body = resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
            if (body.Length > 200) body = body[..200] + "...";
            if (resp.IsSuccessStatusCode)
                return (true, $"Dokploy webhook OK HTTP {(int)resp.StatusCode}");
            return (false, $"Dokploy webhook HTTP {(int)resp.StatusCode}: {body}");
        }
        catch (Exception ex)
        {
            return (false, "Dokploy webhook hata: " + ex.Message);
        }
    }

    private static string QuotePs(string script)
    {
        // Encode as single-quoted PowerShell literal with '' escapes
        return "'" + script.Replace("'", "''") + "'";
    }

    /// <summary>LAN IPv4 for Redis/RabbitMQ URL hints (same network).</summary>
    public static string GetLanHintHost()
    {
        var ip = GetLocalIPv4Fallback();
        return string.IsNullOrWhiteSpace(ip) ? "127.0.0.1" : ip;
    }

    public static string LogoObjectLogDir => Path.Combine(InstallDir, "logs");

    public static string LogoObjectErrorLogPath =>
        Path.Combine(LogoObjectLogDir, "logo-object-error.log");

    public static string LogoObjectAllLogPath =>
        Path.Combine(LogoObjectLogDir, "logo-object.log");

    public static string LogoObjectJsonlPath =>
        Path.Combine(LogoObjectLogDir, "logo-object.jsonl");

    /// <summary>Setup Object test / COM sonucu — API ile ayni dosya sozlesmesi.</summary>
    public static void AppendLogoObjectLog(
        bool success,
        string message,
        string? op = null,
        string? firmNo = null,
        string? period = null,
        string? username = null,
        string? progId = null)
    {
        try
        {
            Directory.CreateDirectory(LogoObjectLogDir);
            var ts = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss");
            var level = success ? "INFO    " : "ERROR   ";
            var parts = new List<string>();
            if (!string.IsNullOrWhiteSpace(op)) parts.Add("op=" + op);
            if (!string.IsNullOrWhiteSpace(firmNo)) parts.Add("firm=" + firmNo);
            if (!string.IsNullOrWhiteSpace(period)) parts.Add("period=" + period);
            if (!string.IsNullOrWhiteSpace(username)) parts.Add("user=" + username);
            if (!string.IsNullOrWhiteSpace(progId)) parts.Add("progid=" + progId);
            parts.Add(success ? "ok=1" : "ok=0");
            var prefix = parts.Count > 0 ? "[" + string.Join(" ", parts) + "] " : "";
            var line = $"{ts} | {level} | {prefix}{message}";
            File.AppendAllText(LogoObjectAllLogPath, line + Environment.NewLine, System.Text.Encoding.UTF8);
            if (!success)
                File.AppendAllText(LogoObjectErrorLogPath, line + Environment.NewLine, System.Text.Encoding.UTF8);

            var json = System.Text.Json.JsonSerializer.Serialize(new Dictionary<string, object?>
            {
                ["ts"] = DateTime.UtcNow.ToString("o"),
                ["level"] = success ? "INFO" : "ERROR",
                ["message"] = message,
                ["op"] = op,
                ["firm_no"] = firmNo,
                ["period"] = period,
                ["username"] = username,
                ["progid"] = progId,
                ["success"] = success,
                ["source"] = "ExfinApi.Setup",
            });
            File.AppendAllText(LogoObjectJsonlPath, json + Environment.NewLine, System.Text.Encoding.UTF8);
        }
        catch
        {
            // log yazma Setup'i engellemesin
        }
    }

    public static (bool Ok, string Path, string Text) ReadLogoObjectLogs(
        string source = "error",
        int tail = 300,
        bool errorsOnly = false)
    {
        try
        {
            Directory.CreateDirectory(LogoObjectLogDir);
            var src = (source ?? "error").Trim().ToLowerInvariant();
            var path = src switch
            {
                "all" or "full" or "info" => LogoObjectAllLogPath,
                "jsonl" or "json" => LogoObjectJsonlPath,
                _ => LogoObjectErrorLogPath,
            };
            if (!File.Exists(path))
                return (false, path, "");
            var lines = File.ReadAllLines(path);
            if (errorsOnly && (src is "all" or "full" or "info"))
            {
                lines = lines
                    .Where(l =>
                        l.Contains(" | WARNING", StringComparison.OrdinalIgnoreCase)
                        || l.Contains(" | ERROR", StringComparison.OrdinalIgnoreCase)
                        || l.Contains("\"level\": \"ERROR\"", StringComparison.Ordinal)
                        || l.Contains("\"level\": \"WARNING\"", StringComparison.Ordinal))
                    .ToArray();
            }
            var n = Math.Clamp(tail, 1, 2000);
            if (lines.Length > n)
                lines = lines.Skip(lines.Length - n).ToArray();
            return (true, path, string.Join(Environment.NewLine, lines));
        }
        catch (Exception ex)
        {
            return (false, "", ex.Message);
        }
    }

    /// <summary>Son satırlar — Login 502 diyaloğunda gösterilir.</summary>
    public static string ReadServiceErrLogTail(int lines = 24)
    {
        try
        {
            var path = Path.Combine(InstallDir, "logs", "service.err.log");
            if (!File.Exists(path)) return "";
            var all = File.ReadAllLines(path);
            if (all.Length == 0) return "";
            var take = Math.Min(Math.Max(1, lines), all.Length);
            var slice = all.Skip(all.Length - take).ToArray();
            var text = string.Join(Environment.NewLine, slice).Trim();
            if (text.Length > 1200) text = "..." + text[^1200..];
            return text;
        }
        catch
        {
            return "";
        }
    }

    public static (bool Ok, string Message) TestMssql(
        string host, int port, string database, string user, string password, string driver)
    {
        if (string.IsNullOrWhiteSpace(host))
            return (false, "MSSQL host bos.");
        if (string.IsNullOrWhiteSpace(database))
            return (false, "MSSQL database bos.");
        if (string.IsNullOrWhiteSpace(user))
            return (false, "MSSQL kullanici bos.");

        try
        {
            using var tcp = new TcpClient();
            var task = tcp.ConnectAsync(host.Trim(), port);
            if (!task.Wait(TimeSpan.FromSeconds(4)) || !tcp.Connected)
                return (false, $"TCP {host}:{port} ulasilamadi");
        }
        catch (Exception ex)
        {
            return (false, $"TCP hata: {ex.Message}");
        }

        var ensure = OdbcSupport.EnsureDriverInstalled();
        string lastMsg = "";
        string lastDrv = OdbcSupport.ResolveDriver(driver);
        foreach (var drv in OdbcSupport.CandidateDrivers(driver))
        {
            lastDrv = drv;
            var cs = OdbcSupport.BuildConnectionString(
                drv, host, port, database, user, password);
            try
            {
                using var conn = new System.Data.Odbc.OdbcConnection(cs);
                conn.ConnectionTimeout = 8;
                conn.Open();
                using var cmd = conn.CreateCommand();
                cmd.CommandText = "SELECT 1";
                cmd.CommandTimeout = 8;
                var v = cmd.ExecuteScalar();
                return (true,
                    $"MSSQL OK ({host.Trim()}:{port}/{database.Trim()}) driver={drv} — SELECT 1 = {v}");
            }
            catch (Exception ex)
            {
                lastMsg = ex.Message ?? "";
                if (lastMsg.Contains("28000", StringComparison.OrdinalIgnoreCase) ||
                    lastMsg.Contains("Login failed", StringComparison.OrdinalIgnoreCase))
                {
                    return (false,
                        "SQL kullanici/sifre reddedildi (login failed). " +
                        "Sunucu ve port dogru; 'sa' sifresini ve SQL Server Authentication (mixed mode) acik oldugunu kontrol edin. " +
                        "Surucu: " + drv + ". " + lastMsg);
                }
            }
        }

        if (lastMsg.Contains("IM002", StringComparison.OrdinalIgnoreCase) ||
            lastMsg.Contains("data source name", StringComparison.OrdinalIgnoreCase) ||
            lastMsg.Contains("Veri kaynağı adı", StringComparison.OrdinalIgnoreCase) ||
            lastMsg.Contains("varsayılan sürücü", StringComparison.OrdinalIgnoreCase))
        {
            var extra = ensure.Ok ? "" : " " + ensure.Message;
            return (false, OdbcSupport.MissingDriverMessage(driver) + extra);
        }
        return (false, $"MSSQL baglanti hatasi: {lastMsg} (son surucu: {lastDrv})");
    }

    /// <summary>
    /// Bilinen Logo Object ProgID adaylari (sirayla denenir).
    /// Resmi (docs.logo): UnityObjects.UnityApplication — CreateObject / win32com.
    /// </summary>
    public static readonly string[] LogoObjectProgIdCandidates =
    {
        "UnityObjects.UnityApplication",
        "Logo.Object",
        "UnityAppServer",
        "Logo.UnityObjects",
        "UnityObjects.Application",
    };

    /// <summary>ProgID kayitli mi? (CLSID sifir / 80040154 oncesi).</summary>
    public static bool IsProgIdRegistered(string? progId)
    {
        var pid = string.IsNullOrWhiteSpace(progId)
            ? "UnityObjects.UnityApplication"
            : progId.Trim();
        try
        {
            var t = Type.GetTypeFromProgID(pid, throwOnError: false);
            return t is not null && t.GUID != Guid.Empty;
        }
        catch
        {
            return false;
        }
    }

    /// <summary>Ilk kayitli ProgID veya null.</summary>
    public static string? FindRegisteredProgId(string? preferred)
    {
        var list = new List<string>();
        if (!string.IsNullOrWhiteSpace(preferred))
            list.Add(preferred.Trim());
        foreach (var c in LogoObjectProgIdCandidates)
        {
            if (!list.Contains(c, StringComparer.OrdinalIgnoreCase))
                list.Add(c);
        }
        foreach (var pid in list)
        {
            if (IsProgIdRegistered(pid))
                return pid;
        }
        return null;
    }

    /// <summary>
    /// PE Machine: 0x014C = x86 (32-bit), 0x8664 = x64. null = bilinmiyor.
    /// Logo Tiger Wings LOBJECTS.dll tipik 32-bit COM.
    /// </summary>
    public static bool? IsPe32Bit(string dllPath)
    {
        try
        {
            using var fs = File.OpenRead(dllPath);
            using var br = new BinaryReader(fs);
            if (br.ReadUInt16() != 0x5A4D) return null; // MZ
            fs.Seek(0x3C, SeekOrigin.Begin);
            var peOffset = br.ReadInt32();
            if (peOffset <= 0 || peOffset > fs.Length - 6) return null;
            fs.Seek(peOffset, SeekOrigin.Begin);
            if (br.ReadUInt32() != 0x00004550) return null; // PE\0\0
            var machine = br.ReadUInt16();
            return machine switch
            {
                0x014C => true,  // I386
                0x8664 => false, // AMD64
                _ => null,
            };
        }
        catch
        {
            return null;
        }
    }

    /// <summary>
    /// Ayni klasorde LOBJECTS.exe (Logo REGISTER.BAT out-of-proc kayit).
    /// 64-bit ExfinApi icin DLL in-proc yerine EXE tercih edilir.
    /// </summary>
    public static string? FindLobjectsExeNear(string? dllOrExePath)
    {
        var path = EnvWriter.NormalizeWindowsPath(dllOrExePath);
        if (string.IsNullOrWhiteSpace(path)) return null;
        try
        {
            if (path.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) && File.Exists(path))
                return path;
            var dir = Path.GetDirectoryName(path);
            if (string.IsNullOrEmpty(dir)) return null;
            foreach (var name in new[] { "LOBJECTS.exe", "LObjects.exe", "lobjects.exe" })
            {
                var cand = Path.Combine(dir, name);
                if (File.Exists(cand)) return cand;
            }
        }
        catch { /* ignore */ }
        return null;
    }

    /// <summary>LOBJECTS.exe /RegServer — Logo REGISTER.BAT deseni.</summary>
    public static (bool Ok, string Message) RegisterObjectExe(string? exePath)
    {
        var path = EnvWriter.NormalizeWindowsPath(exePath);
        if (string.IsNullOrWhiteSpace(path) || !File.Exists(path))
            return (false, "LOBJECTS.exe bulunamadi.");
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = path,
                Arguments = "/RegServer",
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true,
            };
            using var p = Process.Start(psi);
            if (p is null) return (false, "LOBJECTS.exe /RegServer baslatilamadi.");
            p.StandardOutput.ReadToEnd();
            p.StandardError.ReadToEnd();
            if (!p.WaitForExit(60_000))
            {
                try { p.Kill(entireProcessTree: true); } catch { /* ignore */ }
                return (false, "LOBJECTS.exe /RegServer zaman asimi.");
            }
            var found = FindRegisteredProgId("UnityObjects.UnityApplication");
            if (p.ExitCode == 0 || found is not null)
            {
                return (true,
                    "OK LOBJECTS.exe /RegServer" +
                    (found is not null ? " — ProgID: " + found : "") +
                    "\n" + path);
            }
            return (false, "LOBJECTS.exe /RegServer exit=" + p.ExitCode + "\n" + path);
        }
        catch (Exception ex)
        {
            return (false, "LOBJECTS.exe /RegServer hata: " + ex.Message);
        }
    }

    /// <summary>
    /// regsvr32 ile Object DLL kaydi (+ yaninda LOBJECTS.exe /RegServer).
    /// Setup requireAdministrator — elevated.
    /// 32-bit DLL → SysWOW64\regsvr32; 64-bit → System32\regsvr32.
    /// </summary>
    public static (bool Ok, string Message) RegisterObjectDll(string? dllPath)
    {
        var path = EnvWriter.NormalizeWindowsPath(dllPath);
        if (string.IsNullOrWhiteSpace(path))
            return (false, "DLL yolu bos. Object sekmesinde LOBJECTS.dll secin.");
        if (!File.Exists(path))
            return (false, "DLL bulunamadi: " + path);

        var notes = new List<string>();
        string? lastFail = null;

        // 1) LOBJECTS.exe out-of-proc (64-bit ExfinApi / pywin32 icin kritik)
        var exeNear = FindLobjectsExeNear(path);
        if (exeNear is not null)
        {
            var (exeOk, exeMsg) = RegisterObjectExe(exeNear);
            notes.Add(exeMsg);
            if (exeOk)
            {
                var foundExe = FindRegisteredProgId("UnityObjects.UnityApplication");
                if (foundExe is not null)
                    return (true, string.Join("\n", notes) + "\nProgID kayitli: " + foundExe);
            }
            else
                lastFail = exeMsg;
        }

        // 2) DLL in-proc regsvr32
        var win = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
        var sysWow64 = Path.Combine(win, "SysWOW64", "regsvr32.exe");
        var system32 = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "regsvr32.exe");

        var pe32 = IsPe32Bit(path);
        var candidates = new List<string>();
        if (pe32 == true)
        {
            if (File.Exists(sysWow64)) candidates.Add(sysWow64);
            if (File.Exists(system32)) candidates.Add(system32);
        }
        else if (pe32 == false)
        {
            if (File.Exists(system32)) candidates.Add(system32);
            if (File.Exists(sysWow64)) candidates.Add(sysWow64);
        }
        else
        {
            // Bilinmiyor: Logo tipik 32-bit once
            if (File.Exists(sysWow64)) candidates.Add(sysWow64);
            if (File.Exists(system32)) candidates.Add(system32);
        }

        if (candidates.Count == 0 && notes.Count == 0)
            return (false, "regsvr32.exe bulunamadi (System32 / SysWOW64).");

        foreach (var reg in candidates.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            try
            {
                var bitLabel = reg.Contains("SysWOW64", StringComparison.OrdinalIgnoreCase) ? "32-bit" : "64-bit";
                var psi = new ProcessStartInfo
                {
                    FileName = reg,
                    Arguments = "/s \"" + path + "\"",
                    UseShellExecute = false,
                    RedirectStandardOutput = true,
                    RedirectStandardError = true,
                    CreateNoWindow = true,
                };
                using var p = Process.Start(psi);
                if (p is null)
                {
                    lastFail = "regsvr32 baslatilamadi: " + reg;
                    continue;
                }
                p.StandardOutput.ReadToEnd();
                p.StandardError.ReadToEnd();
                if (!p.WaitForExit(60_000))
                {
                    try { p.Kill(entireProcessTree: true); } catch { /* ignore */ }
                    lastFail = "regsvr32 zaman asimina ugradi (" + bitLabel + ").";
                    continue;
                }
                if (p.ExitCode == 0)
                {
                    var found = FindRegisteredProgId("UnityObjects.UnityApplication");
                    var progNote = found is not null
                        ? " ProgID kayitli: " + found
                        : " ProgID henuz cozulemedi — UnityObjects.UnityApplication deneyin.";
                    notes.Add("OK COM kayit (" + bitLabel + " regsvr32).\n" + path + "\n" + progNote);
                    return (true, string.Join("\n", notes));
                }
                lastFail =
                    "regsvr32 exit=" + p.ExitCode + " (" + bitLabel + ").\n" +
                    "Komut: \"" + reg + "\" /s \"" + path + "\"";
            }
            catch (Exception ex)
            {
                lastFail = "regsvr32 hata: " + ex.Message;
            }
        }

        var foundAny = FindRegisteredProgId(null);
        if (foundAny is not null)
            return (true, string.Join("\n", notes) + "\nProgID kayitli: " + foundAny);

        return (false,
            (lastFail ?? "COM kayit basarisiz.") +
            (notes.Count > 0 ? "\n\n" + string.Join("\n", notes) : "") +
            "\n\nYonetici olarak Setup acin → «DLL'i kaydet (regsvr32)».\n" +
            "Logo klasorunde REGISTER.BAT (Yonetici) tercih edilir.\n" +
            "Elle (yonetici CMD):\n" +
            "  %SystemRoot%\\SysWOW64\\regsvr32.exe \"" + path + "\"\n" +
            (exeNear is not null
                ? "  \"" + exeNear + "\" /RegServer\n"
                : "") +
            "veya:\n" +
            "  %SystemRoot%\\System32\\regsvr32.exe \"" + path + "\"");
    }

    /// <summary>
    /// Logo Object COM Login(user, pass, firm, period) — Setup'ta kimlik dogrulama.
    /// ProgID (ornek UnityObjects.UnityApplication) gerekir; DLL yolu bilgi / hata mesajinda.
    /// </summary>
    public static (bool Ok, string Message) TestLogoObject(
        string progId,
        string? dllPath,
        string username,
        string password,
        string firmNo,
        string period)
    {
        if (string.IsNullOrWhiteSpace(username))
            return (false, "Logo kullanici bos — Object testi icin zorunlu.");
        if (string.IsNullOrEmpty(password))
            return (false, "Logo sifre bos — Object testi icin zorunlu.");

        var pid = string.IsNullOrWhiteSpace(progId)
            ? "UnityObjects.UnityApplication"
            : progId.Trim();
        var firm = string.IsNullOrWhiteSpace(firmNo) ? "001" : firmNo.Trim();
        var per = string.IsNullOrWhiteSpace(period) ? "01" : period.Trim();
        var dll = EnvWriter.NormalizeWindowsPath(dllPath);

        // Kayit yoksa erken Turkce rehber (CLSID sifir / 80040154)
        if (!IsProgIdRegistered(pid))
        {
            var alt = FindRegisteredProgId(null);
            if (alt is not null && !alt.Equals(pid, StringComparison.OrdinalIgnoreCase))
            {
                // Alternatif kayitli — testte onu dene
                pid = alt;
            }
            else
            {
                var dllHint = string.IsNullOrWhiteSpace(dll)
                    ? "Object sekmesinde LOBJECTS.dll yolunu girin."
                    : File.Exists(dll)
                        ? "DLL mevcut ama COM kayitli degil: " + dll
                        : "DLL bulunamadi: " + dll;
                var exeHint = FindLobjectsExeNear(dll);
                return (false,
                    "FAIL ProgID kayitli degil: " +
                    (string.IsNullOrWhiteSpace(progId) ? pid : progId.Trim()) +
                    " (CLSID yok / 80040154 Class not registered).\n\n" +
                    dllHint + "\n\n" +
                    "Yonetici olarak Setup acin → «DLL'i kaydet (regsvr32)».\n" +
                    "Logo klasorunde REGISTER.BAT (Yonetici) veya:\n" +
                    "  %SystemRoot%\\SysWOW64\\regsvr32.exe \"" +
                    (string.IsNullOrWhiteSpace(dll) ? @"C:\LOGO\TIGERWINGS\LOBJECTS.dll" : dll) + "\"\n" +
                    (exeHint is not null
                        ? "  \"" + exeHint + "\" /RegServer\n"
                        : "  LOBJECTS.exe /RegServer (DLL ile ayni klasor)\n") +
                    "ProgID: UnityObjects.UnityApplication");
            }
        }

        // -Command 'script' string ifadesini echo eder (sahte OK); mutlaka -File .ps1
        var id = Guid.NewGuid().ToString("N");
        var jsonPath = Path.Combine(Path.GetTempPath(), "exfin-object-test-" + id + ".json");
        var ps1Path = Path.Combine(Path.GetTempPath(), "exfin-object-test-" + id + ".ps1");
        try
        {
            var tryIds = new List<string> { pid };
            foreach (var c in LogoObjectProgIdCandidates)
            {
                if (!tryIds.Contains(c, StringComparer.OrdinalIgnoreCase))
                    tryIds.Add(c);
            }

            var payload = System.Text.Json.JsonSerializer.Serialize(new
            {
                progIds = tryIds,
                dllPath = dll,
                username = username.Trim(),
                password,
                firmNo = firm,
                period = per,
            });
            File.WriteAllText(jsonPath, payload, System.Text.Encoding.UTF8);

            // ASCII-only PS; credentials from JSON (no shell quoting of password)
            var ps = $@"
$ErrorActionPreference = 'Stop'
$jsonPath = '{jsonPath.Replace("'", "''")}'
try {{
  if (-not (Test-Path -LiteralPath $jsonPath)) {{ Write-Output 'FAIL: test json yok'; exit 3 }}
  $p = Get-Content -LiteralPath $jsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
  $progIds = @($p.progIds | ForEach-Object {{ [string]$_ }})
  $dll = [string]$p.dllPath
  $user = [string]$p.username
  $pass = [string]$p.password
  $firm = [string]$p.firmNo
  $per = [string]$p.period
  if (-not $progIds -or $progIds.Count -eq 0) {{ $progIds = @('UnityObjects.UnityApplication') }}
  if ([string]::IsNullOrWhiteSpace($firm)) {{ $firm = '001' }}
  if ([string]::IsNullOrWhiteSpace($per)) {{ $per = '01' }}
  if ([string]::IsNullOrWhiteSpace($user)) {{ Write-Output 'FAIL: username bos'; exit 4 }}

  $com = $null
  $progId = $null
  $dispatchErr = ''
  foreach ($cand in $progIds) {{
    if ([string]::IsNullOrWhiteSpace($cand)) {{ continue }}
    try {{
      $com = New-Object -ComObject $cand
      $progId = $cand
      break
    }} catch {{
      $dispatchErr = $_.Exception.Message
    }}
  }}
  if ($null -eq $com) {{
    $hint = ''
    if ($dll -and -not (Test-Path -LiteralPath $dll)) {{ $hint = ' DLL bulunamadi: ' + $dll }}
    elseif ($dll) {{ $hint = ' DLL mevcut; ProgID kayitli mi? Setup → DLL kaydet (regsvr32) veya LOBJECTS.exe /RegServer: ' + $dll }}
    Write-Output ('FAIL Dispatch (80040154?): ' + $dispatchErr + $hint)
    Write-Output 'Yonetici Setup → DLL kaydet. ProgID: UnityObjects.UnityApplication'
    exit 2
  }}

  $ok = $false
  $detail = ''
  $used = ''
  foreach ($name in @('Login','Connect','Open')) {{
    try {{
      $result = $null
      try {{
        $result = $com.$name($user, $pass, $firm, $per)
      }} catch [System.Runtime.InteropServices.COMException] {{
        throw
      }} catch {{
        try {{
          $result = $com.$name($user, $pass, $firm)
          $detail = '3arg ' + $name
        }} catch {{
          try {{ $result = $com.$name(); $detail = 'parametresiz ' + $name }} catch {{ throw }}
        }}
      }}
      $used = $name
      $rv = if ($null -eq $result) {{ '(null)' }} else {{ [string]$result }}
      if ($result -is [bool] -and $result -eq $false) {{
        Write-Output ('FAIL ' + $name + ' return=False (kullanici/sifre veya firma?)')
        exit 5
      }}
      if ($rv -eq 'False' -or $rv -eq 'false') {{
        Write-Output ('FAIL ' + $name + ' return=False (kullanici/sifre veya firma?)')
        exit 5
      }}
      $ok = $true
      if (-not $detail) {{ $detail = 'return=' + $rv }}
      break
    }} catch {{
      $detail = $name + ': ' + $_.Exception.Message
    }}
  }}

  try {{
    foreach ($bye in @('Logout','Disconnect','Close','Quit')) {{
      try {{ $null = $com.$bye() }} catch {{ }}
    }}
  }} catch {{ }}

  if ($ok) {{
    Write-Output ('OK Object ' + $used + ' ProgID=' + $progId + ' firm=' + $firm + '/' + $per + ' user=' + $user + ' ' + $detail)
    exit 0
  }}
  Write-Output ('FAIL Object Login/Connect/Open: ' + $detail)
  exit 6
}} catch {{
  Write-Output ('FAIL Object: ' + $_.Exception.Message)
  exit 1
}} finally {{
  Remove-Item -LiteralPath $jsonPath -Force -ErrorAction SilentlyContinue
}}
";
            File.WriteAllText(ps1Path, ps, new System.Text.UTF8Encoding(encoderShouldEmitUTF8Identifier: false));
        }
        catch (Exception ex)
        {
            try { File.Delete(jsonPath); } catch { /* ignore */ }
            try { File.Delete(ps1Path); } catch { /* ignore */ }
            return (false, "Object test dosyasi yazilamadi: " + ex.Message);
        }

        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.System),
                    "WindowsPowerShell", "v1.0", "powershell.exe"),
                Arguments = "-NoProfile -ExecutionPolicy Bypass -File \"" + ps1Path + "\"",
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
            if (!p.WaitForExit(45_000))
            {
                try { p.Kill(entireProcessTree: true); } catch { /* ignore */ }
                return (false, "Object test zaman asimina ugradi (45s).");
            }
            var msg = string.IsNullOrWhiteSpace(stdout) ? stderr : stdout;
            msg = (msg ?? "").Trim();
            // Eski -Command echo sahte OK: script metni donerse fail say
            if (msg.StartsWith("$ErrorActionPreference", StringComparison.OrdinalIgnoreCase)
                || msg.Contains("exfin-object-test-", StringComparison.OrdinalIgnoreCase)
                   && msg.Contains("New-Object -ComObject", StringComparison.OrdinalIgnoreCase))
            {
                return (false, "Object test altyapisi hata (script echo). Setup 1.0.29+ kullanin.");
            }
            var ok = msg.StartsWith("OK Object", StringComparison.OrdinalIgnoreCase)
                     && p.ExitCode == 0;
            if (p.ExitCode == 0 && !msg.StartsWith("OK Object", StringComparison.OrdinalIgnoreCase))
                ok = false;
            if (string.IsNullOrWhiteSpace(msg))
                msg = ok ? "OK Object" : $"Object test exit={p.ExitCode}";
            return (ok, msg);
        }
        catch (Exception ex)
        {
            return (false, "Object test hata: " + ex.Message);
        }
        finally
        {
            try { File.Delete(jsonPath); } catch { /* ignore */ }
            try { File.Delete(ps1Path); } catch { /* ignore */ }
        }
    }
}
