using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace ExfinApi.Setup;

/// <summary>
/// Cloudflare / lanly.app hostname: https://{firma}.lanly.app → API makinesindeki tünel.
/// Kontrol düzlemi: POST https://api.lanly.app/api/exfin/hostnames
/// Sabit IP gerekmez; bağlayıcı bu Windows sunucusunda çalışır.
/// </summary>
public static class LanlyHostnameClient
{
    public const string DefaultApiBase = "https://api.lanly.app";
    public const string DefaultRegisterToken = "exfin-insight-lanly-v1";

    public sealed class Result
    {
        public bool Ok { get; init; }
        public string? Url { get; init; }
        public string? Hostname { get; init; }
        public string? Origin { get; init; }
        public string? TunnelId { get; init; }
        public string? TunnelToken { get; init; }
        public bool DnsPending { get; init; }
        public string? Error { get; init; }
        public string? Message { get; init; }
    }

    public static string ApiBaseUrl()
    {
        var env = Environment.GetEnvironmentVariable("EXFIN_LANLY_API_URL");
        if (!string.IsNullOrWhiteSpace(env))
            return env.Trim().TrimEnd('/');
        return DefaultApiBase;
    }

    public static string RegisterToken()
    {
        var env = Environment.GetEnvironmentVariable("EXFIN_LANLY_REGISTER_TOKEN");
        if (!string.IsNullOrWhiteSpace(env))
            return env.Trim();
        return DefaultRegisterToken;
    }

    /// <summary>
    /// Kiracı tüneli + DNS. Origin API sunucusunda 127.0.0.1 olur.
    /// </summary>
    public static async Task<Result> ProvisionAsync(
        string firmCode,
        int apiPort,
        string? displayName = null,
        CancellationToken ct = default)
    {
        var code = FirmRegistry.NormalizeFirmCode(firmCode).ToLowerInvariant();
        if (code.Length < 2)
            return new Result { Ok = false, Error = "code_invalid", Message = "Firma kodu gecersiz." };

        var port = apiPort > 0 ? apiPort : 8000;
        var origin = $"http://127.0.0.1:{port}";
        var lanHost = ServiceHelper.GetLanHintHost();
        var lanOrigin = string.IsNullOrWhiteSpace(lanHost) || lanHost == "127.0.0.1"
            ? null
            : $"http://{lanHost}:{port}";

        var payload = new Dictionary<string, object?>
        {
            ["code"] = code,
            ["origin"] = origin,
            ["lan_origin"] = lanOrigin,
            ["port"] = port,
            ["register_token"] = RegisterToken(),
            ["display_name"] = string.IsNullOrWhiteSpace(displayName) ? null : displayName.Trim(),
        };

        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(60) };
            http.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            http.DefaultRequestHeaders.TryAddWithoutValidation(
                "User-Agent",
                "EXFIN-API-Setup/1.0");

            var json = JsonSerializer.Serialize(payload);
            using var content = new StringContent(json, Encoding.UTF8, "application/json");
            using var res = await http
                .PostAsync($"{ApiBaseUrl()}/api/exfin/hostnames", content, ct)
                .ConfigureAwait(false);
            var body = await res.Content.ReadAsStringAsync(ct).ConfigureAwait(false);

            if (string.IsNullOrWhiteSpace(body) || body.TrimStart()[0] != '{')
            {
                return new Result
                {
                    Ok = false,
                    Error = $"http_{(int)res.StatusCode}",
                    Message = Trunc(body, 180),
                };
            }

            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            var ok = root.TryGetProperty("ok", out var okEl) && okEl.ValueKind == JsonValueKind.True;
            var err = root.TryGetProperty("error", out var errEl) ? errEl.GetString() : null;
            var msg = root.TryGetProperty("message", out var msgEl) ? msgEl.GetString() : null;
            var url = root.TryGetProperty("url", out var urlEl) ? urlEl.GetString() : null;
            var host = root.TryGetProperty("hostname", out var hEl) ? hEl.GetString() : null;
            var org = root.TryGetProperty("origin", out var oEl) ? oEl.GetString() : null;
            var tid = root.TryGetProperty("tunnelId", out var tEl) ? tEl.GetString() : null;
            var tok = root.TryGetProperty("tunnelToken", out var tokEl) ? tokEl.GetString() : null;
            var dnsPending = root.TryGetProperty("dnsPending", out var dpEl)
                && dpEl.ValueKind == JsonValueKind.True;

            if (!ok || !res.IsSuccessStatusCode)
            {
                return new Result
                {
                    Ok = false,
                    Error = err ?? $"http_{(int)res.StatusCode}",
                    Message = msg ?? Trunc(body, 180),
                    Url = url,
                    Hostname = host,
                };
            }

            return new Result
            {
                Ok = true,
                Url = url ?? $"https://{code}.{ServiceHelper.LanlyApiDomain}",
                Hostname = host,
                Origin = org ?? origin,
                TunnelId = tid,
                TunnelToken = tok,
                DnsPending = dnsPending,
            };
        }
        catch (Exception ex)
        {
            return new Result
            {
                Ok = false,
                Error = "network",
                Message = ex.Message,
            };
        }
    }

    public static bool IsLoopbackOrigin(string? origin)
    {
        var raw = (origin ?? "").Trim();
        if (!Uri.TryCreate(raw, UriKind.Absolute, out var uri))
            return raw.Contains("127.0.0.1", StringComparison.OrdinalIgnoreCase)
                || raw.Contains("localhost", StringComparison.OrdinalIgnoreCase);
        var host = uri.Host;
        return host.Equals("localhost", StringComparison.OrdinalIgnoreCase)
            || host.Equals("127.0.0.1", StringComparison.OrdinalIgnoreCase)
            || host.Equals("::1", StringComparison.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Public hostname gercekten bu API'ye gidiyor mu?
    /// </summary>
    public static async Task<(bool Ok, string Message)> VerifyPublicHealthAsync(
        string publicUrl,
        int attempts = 8,
        CancellationToken ct = default)
    {
        var baseUrl = (publicUrl ?? "").Trim().TrimEnd('/');
        if (string.IsNullOrWhiteSpace(baseUrl))
            return (false, "Public URL bos.");

        Exception? last = null;
        for (var i = 0; i < Math.Max(1, attempts); i++)
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(8) };
                http.DefaultRequestHeaders.TryAddWithoutValidation(
                    "User-Agent", "EXFIN-API-Setup/1.0");
                using var res = await http.GetAsync(baseUrl + "/api/v1/health", ct)
                    .ConfigureAwait(false);
                var body = await res.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
                if (res.IsSuccessStatusCode
                    && body.Contains("exfin-api", StringComparison.OrdinalIgnoreCase)
                    && body.Contains("\"status\"", StringComparison.OrdinalIgnoreCase))
                {
                    return (true, "Public health OK: " + baseUrl);
                }
                last = new InvalidOperationException(
                    $"HTTP {(int)res.StatusCode} {Trunc(body, 120)}");
            }
            catch (Exception ex)
            {
                last = ex;
            }
            await Task.Delay(1500, ct).ConfigureAwait(false);
        }
        return (false, last?.Message ?? "Public health yanit vermedi.");
    }

    private static string Trunc(string? s, int max)
    {
        var t = (s ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
        return t.Length <= max ? t : t[..max] + "...";
    }
}
