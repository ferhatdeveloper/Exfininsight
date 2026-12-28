using System.Diagnostics;
using System.Text;
using System.Text.RegularExpressions;

namespace ExfinApi.Setup;

/// <summary>
/// Opt-in Cloudflare Tunnel — yalnızca WinForms Setup / API makinesinde.
/// Web tarayıcı cloudflared başlatamaz; PUBLIC_API_URL .env’e yazılır.
/// Named (*.lanly.app) tercih; yoksa quick tunnel (Setup Process.Start).
/// </summary>
public static class CloudflareTunnelHelper
{
    public const string NssmServiceName = "ExfinCloudflared";

    private static readonly Regex TryCfUrl = new(
        @"https://[a-z0-9-]+\.trycloudflare\.com",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public sealed class Result
    {
        public bool Ok { get; init; }
        public string Mode { get; init; } = "none";
        public string? PublicUrl { get; init; }
        public string? Error { get; init; }
        public int? Pid { get; init; }
    }

    public static string StatePath =>
        Path.Combine(ServiceHelper.InstallDir, "data", "cloudflare_tunnel.json");

    public static string PidPath =>
        Path.Combine(ServiceHelper.InstallDir, "data", "cloudflare_tunnel.pid");

    public static string TokenPath =>
        Path.Combine(ServiceHelper.InstallDir, "data", "cloudflared.token");

    public static string? FindCloudflared()
    {
        var env = Environment.GetEnvironmentVariable("CLOUDFLARED_PATH");
        if (!string.IsNullOrWhiteSpace(env) && File.Exists(env.Trim()))
            return env.Trim();

        var which = FindOnPath("cloudflared.exe") ?? FindOnPath("cloudflared");
        if (which is not null) return which;

        var candidates = new[]
        {
            Path.Combine(ServiceHelper.InstallDir, "cloudflared.exe"),
            Path.Combine(ServiceHelper.InstallDir, "bin", "cloudflared.exe"),
            Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                "cloudflared",
                "cloudflared.exe"),
            Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "cloudflared",
                "cloudflared.exe"),
        };
        return candidates.FirstOrDefault(File.Exists);
    }

    public static string? EnsureCloudflared()
    {
        var existing = FindCloudflared();
        if (existing is not null) return existing;

        var dest = Path.Combine(ServiceHelper.InstallDir, "cloudflared.exe");
        try
        {
            Directory.CreateDirectory(ServiceHelper.InstallDir);
            using var http = new HttpClient { Timeout = TimeSpan.FromMinutes(3) };
            http.DefaultRequestHeaders.TryAddWithoutValidation(
                "User-Agent", "EXFIN-Insight-API-Setup/1.0");
            var bytes = http.GetByteArrayAsync(
                    "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe")
                .GetAwaiter()
                .GetResult();
            if (bytes.Length < 1_000_000) return null;
            File.WriteAllBytes(dest, bytes);
            return File.Exists(dest) ? dest : null;
        }
        catch
        {
            return FindCloudflared();
        }
    }

    /// <summary>
    /// Kiracı named tüneli: cloudflared bu API makinesinde çalışır (sabit IP gerekmez).
    /// </summary>
    public static Result StartNamed(string tunnelToken, int apiPort, string namedLanlyUrl)
    {
        var local = $"http://127.0.0.1:{apiPort}";
        var named = (namedLanlyUrl ?? "").Trim().TrimEnd('/');
        var token = (tunnelToken ?? "").Trim();
        Directory.CreateDirectory(Path.GetDirectoryName(StatePath)!);

        if (string.IsNullOrWhiteSpace(token))
        {
            const string err = "Tunnel token yok; lanly.app kaydi tamamlanamadi.";
            WriteState(enabled: true, mode: "named", publicUrl: named, namedUrl: named, localUrl: local, error: err);
            return new Result { Ok = false, Mode = "named", PublicUrl = named, Error = err };
        }

        StopQuickTunnelQuiet();

        var cf = EnsureCloudflared();
        if (cf is null)
        {
            const string err =
                "cloudflared bulunamadi. cloudflared.exe kurun veya kurulum klasorune koyun.";
            WriteState(enabled: true, mode: "none", publicUrl: named, namedUrl: named, localUrl: local, error: err);
            return new Result { Ok = false, Mode = "none", PublicUrl = named, Error = err };
        }

        try
        {
            File.WriteAllText(TokenPath, token, Encoding.UTF8);
        }
        catch (Exception ex)
        {
            WriteState(enabled: true, mode: "named", publicUrl: named, namedUrl: named, localUrl: local, error: ex.Message);
            return new Result { Ok = false, Mode = "named", PublicUrl = named, Error = ex.Message };
        }

        Directory.CreateDirectory(Path.Combine(ServiceHelper.InstallDir, "logs"));
        var nssm = FindNssm();
        if (nssm is not null)
        {
            RunNssmQuiet(nssm, $"stop {NssmServiceName}");
            RunNssmQuiet(nssm, $"remove {NssmServiceName} confirm");
            RunNssmQuiet(nssm, $"install {NssmServiceName} \"{cf}\"");
            RunNssmQuiet(nssm, $"set {NssmServiceName} AppParameters tunnel --no-autoupdate run --token-file \"{TokenPath}\"");
            RunNssmQuiet(nssm, $"set {NssmServiceName} AppDirectory \"{ServiceHelper.InstallDir}\"");
            RunNssmQuiet(nssm, $"set {NssmServiceName} DisplayName \"EXFIN Cloudflared\"");
            RunNssmQuiet(nssm, $"set {NssmServiceName} Start SERVICE_AUTO_START");
            RunNssmQuiet(nssm, $"set {NssmServiceName} AppNoConsole 1");
            RunNssmQuiet(nssm, $"set {NssmServiceName} AppExit Default Restart");
            RunNssmQuiet(nssm, $"set {NssmServiceName} AppStdout \"{Path.Combine(ServiceHelper.InstallDir, "logs", "cloudflared.log")}\"");
            RunNssmQuiet(nssm, $"set {NssmServiceName} AppStderr \"{Path.Combine(ServiceHelper.InstallDir, "logs", "cloudflared.log")}\"");
            RunNssmQuiet(nssm, $"start {NssmServiceName}");
            WriteState(enabled: true, mode: "named", publicUrl: named, namedUrl: named, localUrl: local, error: null);
            return new Result { Ok = true, Mode = "named", PublicUrl = named };
        }

        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = cf,
                Arguments = $"tunnel --no-autoupdate run --token-file \"{TokenPath}\"",
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true,
                WorkingDirectory = ServiceHelper.InstallDir,
            };
            var proc = Process.Start(psi);
            if (proc is null)
            {
                const string err = "cloudflared Process.Start basarisiz";
                WriteState(enabled: true, mode: "named", publicUrl: named, namedUrl: named, localUrl: local, error: err);
                return new Result { Ok = false, Mode = "named", PublicUrl = named, Error = err };
            }
            File.WriteAllText(PidPath, proc.Id.ToString(), Encoding.UTF8);
            WriteState(
                enabled: true,
                mode: "named",
                publicUrl: named,
                namedUrl: named,
                localUrl: local,
                error: null,
                pid: proc.Id);
            return new Result { Ok = true, Mode = "named", PublicUrl = named, Pid = proc.Id };
        }
        catch (Exception ex)
        {
            WriteState(enabled: true, mode: "named", publicUrl: named, namedUrl: named, localUrl: local, error: ex.Message);
            return new Result { Ok = false, Mode = "named", PublicUrl = named, Error = ex.Message };
        }
    }

    private static string? FindOnPath(string name)
    {
        var path = Environment.GetEnvironmentVariable("PATH") ?? "";
        foreach (var dir in path.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries))
        {
            try
            {
                var full = Path.Combine(dir.Trim(), name);
                if (File.Exists(full)) return full;
            }
            catch
            {
                /* ignore */
            }
        }
        return null;
    }

    /// <summary>
    /// Named URL varsa onu kullan; yoksa quick tunnel başlat.
    /// </summary>
    public static Result Start(
        int apiPort,
        string? namedLanlyUrl,
        bool preferNamed = true,
        bool forceQuick = false,
        CancellationToken ct = default)
    {
        var local = $"http://127.0.0.1:{apiPort}";
        var named = (namedLanlyUrl ?? "").Trim().TrimEnd('/');
        Directory.CreateDirectory(Path.GetDirectoryName(StatePath)!);

        if (preferNamed && !forceQuick
            && named.Contains(".lanly.app", StringComparison.OrdinalIgnoreCase))
        {
            var token = "";
            try
            {
                if (File.Exists(TokenPath))
                    token = File.ReadAllText(TokenPath).Trim();
            }
            catch
            {
                token = "";
            }
            if (!string.IsNullOrWhiteSpace(token))
                return StartNamed(token, apiPort, named);

            WriteState(enabled: true, mode: "named", publicUrl: named, namedUrl: named, localUrl: local, error: null);
            return new Result { Ok = true, Mode = "named", PublicUrl = named };
        }

        StopQuickTunnelQuiet();

        var cf = FindCloudflared();
        if (cf is null)
        {
            const string err =
                "cloudflared bulunamadi. cloudflared.exe kurun veya kurulum klasorune koyun.";
            WriteState(enabled: true, mode: "none", publicUrl: "", namedUrl: named, localUrl: local, error: err);
            return new Result { Ok = false, Mode = "none", Error = err };
        }

        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = cf,
                Arguments = $"tunnel --url {local} --no-autoupdate",
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true,
                WorkingDirectory = ServiceHelper.InstallDir,
            };
            var proc = Process.Start(psi);
            if (proc is null)
            {
                var err = "cloudflared Process.Start basarisiz";
                WriteState(enabled: true, mode: "none", publicUrl: "", namedUrl: named, localUrl: local, error: err);
                return new Result { Ok = false, Error = err };
            }

            File.WriteAllText(PidPath, proc.Id.ToString(), Encoding.UTF8);

            var url = WaitForTryCloudflareUrl(proc, TimeSpan.FromSeconds(45), ct);
            if (string.IsNullOrWhiteSpace(url))
            {
                var err = "trycloudflare.com URL alinamadi (cloudflared ciktisi / ag).";
                WriteState(
                    enabled: true,
                    mode: "none",
                    publicUrl: "",
                    namedUrl: named,
                    localUrl: local,
                    error: err,
                    pid: proc.HasExited ? null : proc.Id);
                if (!proc.HasExited)
                {
                    try { proc.Kill(entireProcessTree: true); } catch { /* ignore */ }
                }
                return new Result { Ok = false, Error = err, Pid = proc.HasExited ? null : proc.Id };
            }

            // Quick tunnel URL bu Process’e bağlı. Kalıcı hostname: named *.lanly.app.
            WriteState(
                enabled: true,
                mode: "quick",
                publicUrl: url,
                namedUrl: named,
                localUrl: local,
                error: null,
                pid: proc.Id);
            return new Result { Ok = true, Mode = "quick", PublicUrl = url, Pid = proc.Id };
        }
        catch (Exception ex)
        {
            WriteState(enabled: true, mode: "none", publicUrl: "", namedUrl: named, localUrl: local, error: ex.Message);
            return new Result { Ok = false, Error = ex.Message };
        }
    }

    private static string? FindNssm()
    {
        var candidates = new[]
        {
            Path.Combine(ServiceHelper.InstallDir, "nssm.exe"),
            Path.Combine(ServiceHelper.InstallDir, "bin", "nssm.exe"),
            FindOnPath("nssm.exe") ?? "",
        };
        return candidates.FirstOrDefault(p => !string.IsNullOrWhiteSpace(p) && File.Exists(p));
    }

    private static void RunNssmQuiet(string nssm, string args)
    {
        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = nssm,
                Arguments = args,
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true,
                WorkingDirectory = ServiceHelper.InstallDir,
            };
            using var p = Process.Start(psi);
            if (p is null) return;
            p.StandardOutput.ReadToEnd();
            p.StandardError.ReadToEnd();
            p.WaitForExit(30_000);
        }
        catch
        {
            /* ignore */
        }
    }

    public static void StopQuickTunnelQuiet()
    {
        try
        {
            var nssm = FindNssm();
            if (nssm is not null)
            {
                RunNssmQuiet(nssm, $"stop {NssmServiceName}");
                RunNssmQuiet(nssm, $"remove {NssmServiceName} confirm");
            }
        }
        catch
        {
            /* ignore */
        }

        try
        {
            if (File.Exists(PidPath))
            {
                var raw = File.ReadAllText(PidPath).Trim();
                if (int.TryParse(raw, out var pid) && pid > 0)
                {
                    try
                    {
                        var p = Process.GetProcessById(pid);
                        p.Kill(entireProcessTree: true);
                        p.WaitForExit(4000);
                    }
                    catch
                    {
                        /* already gone */
                    }
                }
                File.Delete(PidPath);
            }
        }
        catch
        {
            /* ignore */
        }

        try
        {
            if (File.Exists(StatePath))
            {
                var text = File.ReadAllText(StatePath);
                // keep named_url; mark disabled
                var named = ExtractJsonString(text, "named_url") ?? "";
                WriteState(
                    enabled: false,
                    mode: named.Contains(".lanly.app", StringComparison.OrdinalIgnoreCase) ? "named" : "none",
                    publicUrl: named.Contains(".lanly.app", StringComparison.OrdinalIgnoreCase) ? named : "",
                    namedUrl: named,
                    localUrl: ExtractJsonString(text, "local_url") ?? "",
                    error: null);
            }
        }
        catch
        {
            /* ignore */
        }
    }

    private static string? WaitForTryCloudflareUrl(Process proc, TimeSpan timeout, CancellationToken ct)
    {
        string? found = null;
        var sb = new StringBuilder();
        void OnData(object? _, DataReceivedEventArgs e)
        {
            if (string.IsNullOrEmpty(e.Data)) return;
            lock (sb) sb.AppendLine(e.Data);
            var m = TryCfUrl.Match(e.Data);
            if (m.Success) found = m.Value.TrimEnd('/');
        }

        proc.OutputDataReceived += OnData;
        proc.ErrorDataReceived += OnData;
        proc.BeginOutputReadLine();
        proc.BeginErrorReadLine();

        var deadline = DateTime.UtcNow + timeout;
        while (DateTime.UtcNow < deadline && found is null)
        {
            ct.ThrowIfCancellationRequested();
            if (proc.HasExited) break;
            Thread.Sleep(200);
        }

        if (found is not null) return found;
        string dump;
        lock (sb) dump = sb.ToString();
        var m2 = TryCfUrl.Match(dump);
        return m2.Success ? m2.Value.TrimEnd('/') : null;
    }

    private static void WriteState(
        bool enabled,
        string mode,
        string publicUrl,
        string namedUrl,
        string localUrl,
        string? error,
        int? pid = null)
    {
        var json =
            "{\n" +
            $"  \"enabled\": {(enabled ? "true" : "false")},\n" +
            $"  \"mode\": \"{Esc(mode)}\",\n" +
            $"  \"public_url\": \"{Esc(publicUrl)}\",\n" +
            $"  \"named_url\": \"{Esc(namedUrl)}\",\n" +
            $"  \"local_url\": \"{Esc(localUrl)}\",\n" +
            (pid is int p ? $"  \"pid\": {p},\n" : "") +
            $"  \"error\": \"{Esc(error ?? "")}\"\n" +
            "}\n";
        File.WriteAllText(StatePath, json, Encoding.UTF8);
    }

    private static string Esc(string s) =>
        (s ?? "").Replace("\\", "\\\\").Replace("\"", "\\\"");

    private static string? ExtractJsonString(string json, string key)
    {
        var m = Regex.Match(
            json,
            $"\"{Regex.Escape(key)}\"\\s*:\\s*\"([^\"]*)\"",
            RegexOptions.IgnoreCase);
        return m.Success ? m.Groups[1].Value : null;
    }
}
