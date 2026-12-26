using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace ExfinApi.Setup;

/// <summary>
/// WinForms veri guncelleme: API health, MSSQL test, canli SELECT,
/// tablo listesi, sorgu cache invalidate, opsiyonel havuz senkron.
/// ERP satirlari kaynak MSSQL'de kalir; yerel kopya yazilmaz.
/// </summary>
public static class DataRefreshHelper
{
    public sealed class Result
    {
        public bool Ok { get; init; }
        public string Summary { get; init; } = "";
    }

    public static async Task RunInteractiveAsync(
        IWin32Window owner,
        Action<string>? setStatus,
        int? port = null)
    {
        setStatus?.Invoke("Veri guncelleniyor...");
        Result result;
        try
        {
            result = await RefreshAsync(setStatus, port).ConfigureAwait(true);
        }
        catch (Exception ex)
        {
            MessageBox.Show(owner, "Veri guncelleme basarisiz:\n" + ex.Message, "Veri guncelle",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            setStatus?.Invoke("Veri guncelleme basarisiz.");
            return;
        }

        MessageBox.Show(owner, result.Summary, "Veri guncelle",
            MessageBoxButtons.OK,
            result.Ok ? MessageBoxIcon.Information : MessageBoxIcon.Warning);
        setStatus?.Invoke(result.Ok ? "Veri guncellendi." : "Veri guncelleme uyarisi.");
    }

    public static async Task<Result> RefreshAsync(
        Action<string>? setStatus,
        int? portOverride = null,
        CancellationToken ct = default)
    {
        var lines = new List<string>();
        var profile = FirmRegistry.LoadProfile();
        var session = FirmRegistry.LoadSession();
        var local = FirmRegistry.GetDefaultConnection();

        var tenant = FirstNonEmpty(
            session?.FirmCode,
            profile?.FirmCode,
            local?.TenantCode,
            TryReadEnv("DEFAULT_TENANT_CODE"),
            TryReadEnv("FIRM_CODE"));
        if (string.IsNullOrWhiteSpace(tenant))
            tenant = "DEFAULT";
        tenant = tenant.Trim().ToUpperInvariant();

        var firmNo = FirstNonEmpty(profile?.FirmNo, local?.FirmNo, TryReadEnv("DEFAULT_FIRM_NO"), "001");
        var period = FirstNonEmpty(profile?.Period, local?.Period, TryReadEnv("DEFAULT_PERIOD"), "01");
        var port = portOverride is > 0 ? portOverride.Value : ReadApiPort();
        var token = session?.AccessToken;
        var connectionId = string.IsNullOrWhiteSpace(local?.Id) ? null : local!.Id;

        var baseUrl = await ResolveApiBaseAsync(port, tenant, profile, session, local, ct)
            .ConfigureAwait(false);
        if (string.IsNullOrWhiteSpace(baseUrl))
        {
            return new Result
            {
                Ok = false,
                Summary = "API bulunamadi. Once servisi kurun / baslatin (yerel :" + port
                          + " veya public URL).",
            };
        }
        lines.Add("API: " + baseUrl);
        lines.Add("Tenant: " + tenant + "  firma " + firmNo + " / donem " + period);

        setStatus?.Invoke("API health...");
        var (healthOk, healthMsg) = await ApiClient.HealthAtAsync(baseUrl, ct).ConfigureAwait(false);
        lines.Add(healthOk ? "Health: OK" : "Health: " + healthMsg);
        if (!healthOk)
            return new Result { Ok = false, Summary = string.Join("\n", lines) };

        using var http = CreateHttp(tenant, firmNo, period, token, connectionId);

        setStatus?.Invoke("MSSQL baglantisi test ediliyor...");
        var connBody = connectionId is null
            ? JsonSerializer.Serialize(new { tenant_code = tenant })
            : JsonSerializer.Serialize(new { tenant_code = tenant, connection_id = connectionId });
        var connTest = await PostJsonAsync(http, baseUrl + "/api/v1/connections/test", connBody, ct)
            .ConfigureAwait(false);
        if (!connTest.Ok || !BodySuccess(connTest.Body))
        {
            var retry = await PostJsonAsync(
                    http,
                    baseUrl + "/api/v1/connections/test",
                    JsonSerializer.Serialize(new { tenant_code = tenant }),
                    ct)
                .ConfigureAwait(false);
            if (retry.Ok && BodySuccess(retry.Body))
                connTest = retry;
        }
        var connOk = connTest.Ok && BodySuccess(connTest.Body);
        lines.Add(connOk
            ? "MSSQL test: OK"
            : "MSSQL test: " + Trunc(connTest.Error ?? ReadError(connTest.Body)));

        setStatus?.Invoke("Canli MSSQL okunuyor...");
        var exec = await PostJsonAsync(
                http,
                baseUrl + "/api/v1/database/execute",
                JsonSerializer.Serialize(new
                {
                    sql = "SELECT 1 AS ok",
                    force_refresh = true,
                    firm_no = firmNo,
                    period,
                }),
                ct)
            .ConfigureAwait(false);
        var execOk = exec.Ok && ExecuteLooksOk(exec.Body);
        lines.Add(execOk
            ? "Canli SELECT 1: OK (cache atlandi)"
            : "Canli SELECT: " + Trunc(exec.Error ?? ReadError(exec.Body)));

        setStatus?.Invoke("Tablo listesi yenileniyor...");
        var tables = await GetAsync(http, baseUrl + "/api/v1/database/tables", ct).ConfigureAwait(false);
        var tableCount = CountDataArray(tables.Body);
        lines.Add(tables.Ok
            ? $"Tablolar: {tableCount} kayit (canli MSSQL)"
            : "Tablolar: " + Trunc(tables.Error ?? ReadError(tables.Body)));

        setStatus?.Invoke("Sorgu cache temizleniyor...");
        var inv = await PostJsonAsync(
                http,
                baseUrl + "/api/v1/realtime/invalidate",
                JsonSerializer.Serialize(new
                {
                    tenant_code = tenant,
                    firm_no = firmNo,
                    reason = "winforms_data_refresh",
                }),
                ct)
            .ConfigureAwait(false);
        lines.Add(inv.Ok
            ? "Cache: temizlendi — sonraki raporlar MSSQL'den taze okunur"
            : "Cache: " + Trunc(inv.Error ?? ReadError(inv.Body)));

        setStatus?.Invoke("Sorgu havuzu senkron...");
        var sync = await PostJsonAsync(
                http,
                baseUrl + "/api/v1/queries/pool/sync-github?force=true",
                "{}",
                ct)
            .ConfigureAwait(false);
        if (sync.Ok)
            lines.Add("Havuz: GitHub senkron OK");
        else
            lines.Add("Havuz: atlandi / " + Trunc(sync.Error ?? ReadError(sync.Body)));

        var ok = healthOk && connOk && execOk;
        lines.Add("");
        lines.Add(ok
            ? "Veri kaynagi yenilendi. Raporlar yeniden MSSQL'den okunur."
            : "Bazi adimlar basarisiz. MSSQL / servis / oturum durumunu kontrol edin.");
        return new Result { Ok = ok, Summary = string.Join("\n", lines) };
    }

    private static async Task<string?> ResolveApiBaseAsync(
        int port,
        string tenant,
        FirmProfile? profile,
        UserSession? session,
        LocalConnection? local,
        CancellationToken ct)
    {
        var candidates = new List<string>();
        void Add(string? u)
        {
            var s = (u ?? "").Trim().TrimEnd('/');
            if (string.IsNullOrWhiteSpace(s)) return;
            if (!s.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
                && !s.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
                s = "http://" + s;
            s = s.TrimEnd('/');
            if (!candidates.Any(x => string.Equals(x, s, StringComparison.OrdinalIgnoreCase)))
                candidates.Add(s);
        }

        Add(ApiClient.LocalBaseUrl(port));
        Add(ServiceHelper.GetLanlyOriginUrl(port));
        Add(session?.ApiBaseUrl);
        Add(profile?.ExfinApiUrl);
        Add(local?.ApiBaseUrl);
        Add(TryReadEnv("PUBLIC_API_URL"));
        Add(TryReadEnv("EXFIN_PUBLIC_API_URL"));
        var lanlyCode = tenant.Trim().ToLowerInvariant();
        if (lanlyCode.Length >= 2 && lanlyCode != "default")
            Add("https://" + lanlyCode + ".lanly.app");

        foreach (var c in candidates)
        {
            var (ok, _) = await ApiClient.HealthAtAsync(c, ct).ConfigureAwait(false);
            if (ok) return c;
        }
        return null;
    }

    private static int ReadApiPort()
    {
        var raw = TryReadEnv("API_PORT") ?? TryReadEnv("PORT");
        if (int.TryParse(raw, out var p) && p > 0)
            return p;
        return 8000;
    }

    private static string? TryReadEnv(string key)
    {
        try
        {
            var envPath = Path.Combine(ServiceHelper.InstallDir, ".env");
            if (!File.Exists(envPath)) return null;
            var prefix = key + "=";
            foreach (var line in File.ReadAllLines(envPath))
            {
                var t = line.Trim();
                if (t.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                    return t[prefix.Length..].Trim().Trim('"');
            }
        }
        catch
        {
            // ignore
        }
        return null;
    }

    private static HttpClient CreateHttp(
        string tenant,
        string firmNo,
        string period,
        string? token,
        string? connectionId)
    {
        var http = new HttpClient { Timeout = TimeSpan.FromSeconds(45) };
        http.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        http.DefaultRequestHeaders.TryAddWithoutValidation("X-Tenant-Code", tenant);
        http.DefaultRequestHeaders.TryAddWithoutValidation("X-Firm-Code", tenant);
        http.DefaultRequestHeaders.TryAddWithoutValidation("X-Firm-No", firmNo);
        http.DefaultRequestHeaders.TryAddWithoutValidation("X-Period", period);
        if (!string.IsNullOrWhiteSpace(connectionId))
            http.DefaultRequestHeaders.TryAddWithoutValidation("X-Connection-Id", connectionId);
        if (!string.IsNullOrWhiteSpace(token))
            http.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return http;
    }

    private static async Task<(bool Ok, string Body, string? Error)> GetAsync(
        HttpClient http, string url, CancellationToken ct)
    {
        try
        {
            using var resp = await http.GetAsync(url, ct).ConfigureAwait(false);
            var body = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            return (resp.IsSuccessStatusCode, body, resp.IsSuccessStatusCode ? null : Trunc(body));
        }
        catch (Exception ex)
        {
            return (false, "", ex.Message);
        }
    }

    private static async Task<(bool Ok, string Body, string? Error)> PostJsonAsync(
        HttpClient http, string url, string json, CancellationToken ct)
    {
        try
        {
            using var content = new StringContent(json, Encoding.UTF8, "application/json");
            using var resp = await http.PostAsync(url, content, ct).ConfigureAwait(false);
            var body = await resp.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            return (resp.IsSuccessStatusCode, body, resp.IsSuccessStatusCode ? null : Trunc(body));
        }
        catch (Exception ex)
        {
            return (false, "", ex.Message);
        }
    }

    private static bool BodySuccess(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(body) ? "{}" : body);
            if (doc.RootElement.TryGetProperty("success", out var s))
            {
                if (s.ValueKind == JsonValueKind.False) return false;
                if (s.ValueKind == JsonValueKind.True) return true;
            }
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static bool ExecuteLooksOk(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(body) ? "{}" : body);
            var root = doc.RootElement;
            if (root.TryGetProperty("status", out var st)
                && st.ValueKind == JsonValueKind.String
                && string.Equals(st.GetString(), "ok", StringComparison.OrdinalIgnoreCase))
                return true;
            if (root.TryGetProperty("data", out var data) && data.ValueKind == JsonValueKind.Array
                && data.GetArrayLength() > 0)
                return true;
            if (root.TryGetProperty("row_count", out var rc) && rc.TryGetInt32(out var n) && n > 0)
                return true;
        }
        catch
        {
            // ignore
        }
        return false;
    }

    private static int CountDataArray(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(body) ? "{}" : body);
            if (doc.RootElement.TryGetProperty("data", out var data) && data.ValueKind == JsonValueKind.Array)
                return data.GetArrayLength();
        }
        catch
        {
            // ignore
        }
        return 0;
    }

    private static string ReadError(string body)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(body) ? "{}" : body);
            if (doc.RootElement.TryGetProperty("detail", out var d))
            {
                if (d.ValueKind == JsonValueKind.String) return d.GetString() ?? body;
                return d.GetRawText();
            }
            if (doc.RootElement.TryGetProperty("error", out var e) && e.ValueKind == JsonValueKind.String)
                return e.GetString() ?? body;
        }
        catch
        {
            // ignore
        }
        return body;
    }

    private static string FirstNonEmpty(params string?[] values)
    {
        foreach (var v in values)
        {
            if (!string.IsNullOrWhiteSpace(v))
                return v.Trim();
        }
        return "";
    }

    private static string Trunc(string? s, int max = 180)
    {
        var t = (s ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
        return t.Length <= max ? t : t[..max] + "...";
    }
}
