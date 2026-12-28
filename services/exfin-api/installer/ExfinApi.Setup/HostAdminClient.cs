using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace ExfinApi.Setup;

/// <summary>Yerel EXFIN API /api/v1/host/* — admin JWT veya API_KEY zorunlu.</summary>
public static class HostAdminClient
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
    };

    public sealed class Auth
    {
        public string BaseUrl { get; set; } = "";
        public string? Bearer { get; set; }
        public string? ApiKey { get; set; }
        public string Actor { get; set; } = "";
    }

    public static string? ReadEnvValue(string key)
    {
        try
        {
            var envPath = Path.Combine(ServiceHelper.InstallDir, ".env");
            if (!File.Exists(envPath)) return null;
            foreach (var line in File.ReadAllLines(envPath))
            {
                var t = line.Trim();
                if (t.StartsWith("#") || !t.Contains('=')) continue;
                var eq = t.IndexOf('=');
                var k = t[..eq].Trim();
                if (!string.Equals(k, key, StringComparison.OrdinalIgnoreCase)) continue;
                return t[(eq + 1)..].Trim().Trim('"');
            }
        }
        catch
        {
            // ignore
        }
        return null;
    }

    public static int ReadApiPort()
    {
        var raw = ReadEnvValue("API_PORT") ?? ReadEnvValue("PORT");
        return int.TryParse(raw, out var p) && p > 0 ? p : 8000;
    }

    public static Auth ResolveLocalAuth()
    {
        var port = ReadApiPort();
        var auth = new Auth { BaseUrl = ApiClient.LocalBaseUrl(port) };
        var session = FirmRegistry.LoadSession();
        if (!string.IsNullOrWhiteSpace(session?.AccessToken))
        {
            auth.Bearer = session!.AccessToken;
            auth.Actor = session.Username;
            if (!string.IsNullOrWhiteSpace(session.ApiBaseUrl)
                && session.ApiBaseUrl.Contains("127.0.0.1", StringComparison.OrdinalIgnoreCase))
                auth.BaseUrl = session.ApiBaseUrl.TrimEnd('/');
        }
        var apiKey = ReadEnvValue("API_KEY");
        if (!string.IsNullOrWhiteSpace(apiKey))
            auth.ApiKey = apiKey;
        return auth;
    }

    public static async Task<(bool Ok, string Body, int Status)> SendAsync(
        Auth auth,
        HttpMethod method,
        string path,
        object? jsonBody = null,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(auth.Bearer) && string.IsNullOrWhiteSpace(auth.ApiKey))
            return (false, "Admin JWT veya API_KEY yok. Once ADMIN ile giris yapin.", 401);

        try
        {
            using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(60) };
            http.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            if (!string.IsNullOrWhiteSpace(auth.Bearer))
                http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Bearer);
            if (!string.IsNullOrWhiteSpace(auth.ApiKey))
                http.DefaultRequestHeaders.TryAddWithoutValidation("X-API-Key", auth.ApiKey);

            using var req = new HttpRequestMessage(method, auth.BaseUrl.TrimEnd('/') + path);
            if (jsonBody is not null)
            {
                var payload = JsonSerializer.Serialize(jsonBody);
                req.Content = new StringContent(payload, Encoding.UTF8, "application/json");
            }

            using var resp = await http.SendAsync(req, ct).ConfigureAwait(false);
            var body = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            return (resp.IsSuccessStatusCode, body, (int)resp.StatusCode);
        }
        catch (Exception ex)
        {
            return (false, ex.Message, 0);
        }
    }

    public static string ErrorMessage(string body, int status)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(body) ? "{}" : body);
            if (doc.RootElement.TryGetProperty("detail", out var d))
            {
                if (d.ValueKind == JsonValueKind.String)
                    return d.GetString() ?? body;
                return d.GetRawText();
            }
        }
        catch
        {
            // ignore
        }
        var t = (body ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
        if (t.Length > 280) t = t[..280] + "...";
        return string.IsNullOrEmpty(t) ? $"HTTP {status}" : t;
    }

    public static JsonDocument? Parse(string body)
    {
        try
        {
            return JsonDocument.Parse(string.IsNullOrWhiteSpace(body) ? "{}" : body);
        }
        catch
        {
            return null;
        }
    }
}
