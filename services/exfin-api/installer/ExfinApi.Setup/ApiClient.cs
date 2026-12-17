using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace ExfinApi.Setup;

public sealed class LogoLoginResult
{
    public bool Success { get; set; }
    public string? AccessToken { get; set; }
    public string? Username { get; set; }
    public string? DisplayName { get; set; }
    public string? FirmCode { get; set; }
    public string? FirmName { get; set; }
    public string? ApiBaseUrl { get; set; }
    public string? Error { get; set; }
    public string? AuthMethod { get; set; }
}

public sealed class FirmChoice
{
    public string FirmCode { get; set; } = "";
    public string Name { get; set; } = "";
    public string ApiBaseUrl { get; set; } = "";
    public string FirmNo { get; set; } = "001";
    public string Period { get; set; } = "01";
    public string? ConnectionId { get; set; }
    public bool IsDefault { get; set; }
    public string Database { get; set; } = "";
    public string MssqlHost { get; set; } = "";

    public override string ToString()
    {
        var label = string.IsNullOrWhiteSpace(Name) ? FirmCode : $"{Name} ({FirmCode})";
        if (!string.IsNullOrWhiteSpace(Database))
            label += $" · DB {Database}";
        if (!string.IsNullOrWhiteSpace(ApiBaseUrl))
            return $"{label}  ·  {ApiBaseUrl}";
        return label;
    }
}

public sealed class LogoIdentifyResult
{
    public bool Success { get; set; }
    public string? Username { get; set; }
    public string? DisplayName { get; set; }
    public List<FirmChoice> Firms { get; set; } = new();
    public string? Error { get; set; }
}

/// <summary>Yerel / uzak EXFIN API çağrıları (kurulum sonrası login).</summary>
public static class ApiClient
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
    };

    public static string LocalBaseUrl(int port) => $"http://127.0.0.1:{port}";

    public static string NormalizeBaseUrl(string? baseUrl, int fallbackPort)
    {
        var s = (baseUrl ?? "").Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(s))
            return LocalBaseUrl(fallbackPort);
        if (!s.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
            && !s.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            s = "http://" + s;
        return s.TrimEnd('/');
    }

    public static async Task<(bool Ok, string Message)> HealthAsync(int port, CancellationToken ct = default)
        => await HealthAtAsync(LocalBaseUrl(port), ct).ConfigureAwait(false);

    public static async Task<(bool Ok, string Message)> HealthAtAsync(string baseUrl, CancellationToken ct = default)
    {
        try
        {
            using var http = CreateHttp();
            using var resp = await http.GetAsync($"{baseUrl.TrimEnd('/')}/api/v1/health", ct)
                .ConfigureAwait(false);
            var body = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            if (!resp.IsSuccessStatusCode)
                return (false, $"Health HTTP {(int)resp.StatusCode}: {Truncate(body)}");
            return (true, "API ayakta");
        }
        catch (Exception ex)
        {
            return (false, "API erisilemedi: " + ex.Message);
        }
    }

    /// <summary>Adım 1: kullanıcı + şifre → firma/şube listesi (JWT yok).</summary>
    public static async Task<LogoIdentifyResult> LogoIdentifyAsync(
        string baseUrl,
        string username,
        string password,
        CancellationToken ct = default)
    {
        try
        {
            using var http = CreateHttp();
            var payload = JsonSerializer.Serialize(new
            {
                username = username.Trim(),
                password,
            });
            using var content = new StringContent(payload, Encoding.UTF8, "application/json");
            using var resp = await http.PostAsync(
                    $"{baseUrl.TrimEnd('/')}/api/v1/auth/logo-identify",
                    content,
                    ct)
                .ConfigureAwait(false);
            var body = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);

            if (!resp.IsSuccessStatusCode)
            {
                var err = TryGetError(body) ?? Truncate(body) ?? $"HTTP {(int)resp.StatusCode}";
                return new LogoIdentifyResult { Success = false, Error = err };
            }

            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            var result = new LogoIdentifyResult { Success = true, Username = username };

            if (root.TryGetProperty("user", out var u) && u.ValueKind == JsonValueKind.Object)
            {
                if (u.TryGetProperty("name", out var n)) result.DisplayName = n.GetString();
                if (u.TryGetProperty("username", out var un)) result.Username = un.GetString() ?? username;
            }

            if (root.TryGetProperty("firms", out var arr) && arr.ValueKind == JsonValueKind.Array)
            {
                foreach (var el in arr.EnumerateArray())
                {
                    var code = el.TryGetProperty("firm_code", out var fc) ? fc.GetString() ?? "" : "";
                    if (code.Length < 2) continue;
                    result.Firms.Add(new FirmChoice
                    {
                        FirmCode = code,
                        Name = el.TryGetProperty("name", out var nm) ? nm.GetString() ?? code : code,
                        ApiBaseUrl = el.TryGetProperty("api_base_url", out var api)
                            ? (api.GetString() ?? "").Trim().TrimEnd('/')
                            : "",
                        FirmNo = el.TryGetProperty("firm_no", out var fn) ? fn.GetString() ?? "001" : "001",
                        Period = el.TryGetProperty("period", out var pr) ? pr.GetString() ?? "01" : "01",
                        ConnectionId = el.TryGetProperty("connection_id", out var cid) ? cid.GetString() : null,
                        IsDefault = el.TryGetProperty("is_default", out var idf) && idf.ValueKind == JsonValueKind.True,
                        Database = el.TryGetProperty("database", out var db) ? db.GetString() ?? "" : "",
                        MssqlHost = el.TryGetProperty("mssql_host", out var mh) ? mh.GetString() ?? "" : "",
                    });
                }
            }

            if (result.Firms.Count == 0)
                return new LogoIdentifyResult { Success = false, Error = "Erisilebilir firma yok" };

            return result;
        }
        catch (Exception ex)
        {
            return new LogoIdentifyResult { Success = false, Error = ex.Message };
        }
    }

    public static async Task<LogoLoginResult> LogoLoginAsync(
        int port,
        string firmCode,
        string username,
        string password,
        CancellationToken ct = default)
        => await LogoLoginAtAsync(LocalBaseUrl(port), firmCode, username, password, null, null, ct)
            .ConfigureAwait(false);

    public static async Task<LogoLoginResult> LogoLoginAtAsync(
        string baseUrl,
        string firmCode,
        string username,
        string password,
        string? firmNo = null,
        string? period = null,
        CancellationToken ct = default)
    {
        try
        {
            using var http = CreateHttp();
            var payload = JsonSerializer.Serialize(new
            {
                firm_code = firmCode.Trim().ToUpperInvariant(),
                username = username.Trim(),
                password,
                firm_no = string.IsNullOrWhiteSpace(firmNo) ? null : firmNo,
                period = string.IsNullOrWhiteSpace(period) ? null : period,
            });
            using var content = new StringContent(payload, Encoding.UTF8, "application/json");
            using var resp = await http.PostAsync(
                    $"{baseUrl.TrimEnd('/')}/api/v1/auth/logo-login",
                    content,
                    ct)
                .ConfigureAwait(false);
            var body = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);

            if (!resp.IsSuccessStatusCode)
            {
                var err = TryGetError(body) ?? Truncate(body) ?? $"HTTP {(int)resp.StatusCode}";
                return new LogoLoginResult { Success = false, Error = err };
            }

            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;
            var token = root.TryGetProperty("access_token", out var t) ? t.GetString() : null;
            if (string.IsNullOrWhiteSpace(token))
                return new LogoLoginResult { Success = false, Error = "Token donmedi" };

            string? display = null;
            string? user = username;
            if (root.TryGetProperty("user", out var u) && u.ValueKind == JsonValueKind.Object)
            {
                if (u.TryGetProperty("name", out var n)) display = n.GetString();
                if (u.TryGetProperty("username", out var un)) user = un.GetString() ?? username;
                else if (u.TryGetProperty("sub", out var sub)) user = sub.GetString() ?? username;
            }

            string? firmName = null;
            string? code = firmCode;
            string? apiUrl = null;
            if (root.TryGetProperty("tenant", out var ten) && ten.ValueKind == JsonValueKind.Object)
            {
                if (ten.TryGetProperty("name", out var tn)) firmName = tn.GetString();
                if (ten.TryGetProperty("code", out var tc)) code = tc.GetString() ?? firmCode;
                if (ten.TryGetProperty("api_base_url", out var abu)) apiUrl = abu.GetString();
            }

            var method = root.TryGetProperty("auth_method", out var am) ? am.GetString() : null;

            return new LogoLoginResult
            {
                Success = true,
                AccessToken = token,
                Username = user,
                DisplayName = display ?? user,
                FirmCode = code,
                FirmName = firmName,
                ApiBaseUrl = string.IsNullOrWhiteSpace(apiUrl) ? baseUrl.TrimEnd('/') : apiUrl,
                AuthMethod = method,
            };
        }
        catch (Exception ex)
        {
            return new LogoLoginResult { Success = false, Error = ex.Message };
        }
    }

    private static HttpClient CreateHttp()
    {
        var http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
        http.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        return http;
    }

    private static string? TryGetError(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("detail", out var d))
            {
                if (d.ValueKind == JsonValueKind.String)
                    return d.GetString();
                return Truncate(d.GetRawText());
            }
            if (doc.RootElement.TryGetProperty("error", out var e) && e.ValueKind == JsonValueKind.String)
                return e.GetString();
        }
        catch
        {
            // ignore
        }
        return null;
    }

    private static string Truncate(string? s, int max = 240)
    {
        if (string.IsNullOrEmpty(s)) return "";
        s = s.Replace('\r', ' ').Replace('\n', ' ').Trim();
        return s.Length <= max ? s : s[..max] + "...";
    }
}
