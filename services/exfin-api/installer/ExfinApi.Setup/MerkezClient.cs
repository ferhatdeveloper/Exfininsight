using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace ExfinApi.Setup;

/// <summary>
/// RetailEX merkez_db.tenant_registry — bridge üzerinden upsert / okuma.
/// PostgREST anon yazamaz; yazma yolu: https://retailex.app/api/merkez/tenant-upsert
/// </summary>
public static class MerkezClient
{
    public const string DefaultBridgeBase = "https://retailex.app";
    public const string DefaultPostgrestMerkez = "https://api.retailex.app/merkez";

    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower,
    };

    public sealed class TenantRow
    {
        [JsonPropertyName("code")]
        public string? Code { get; set; }
        [JsonPropertyName("display_name")]
        public string? DisplayName { get; set; }
        [JsonPropertyName("module")]
        public string? Module { get; set; }
        [JsonPropertyName("database_name")]
        public string? DatabaseName { get; set; }
        [JsonPropertyName("exfin_api_url")]
        public string? ExfinApiUrl { get; set; }
        [JsonPropertyName("license_expiry")]
        public string? LicenseExpiry { get; set; }
        [JsonPropertyName("max_users")]
        public int? MaxUsers { get; set; }
        [JsonPropertyName("firm_locked")]
        public bool? FirmLocked { get; set; }
        [JsonPropertyName("default_logo_username")]
        public string? DefaultLogoUsername { get; set; }
        [JsonPropertyName("logo_firm_nr")]
        public int? LogoFirmNr { get; set; }
        [JsonPropertyName("logo_period_nr")]
        public int? LogoPeriodNr { get; set; }
        [JsonPropertyName("logo_db")]
        public string? LogoDb { get; set; }
        [JsonPropertyName("logo_rest_api_url")]
        public string? LogoRestApiUrl { get; set; }
        [JsonPropertyName("is_active")]
        public bool? IsActive { get; set; }
    }

    public sealed class LogoSecretsRow
    {
        [JsonPropertyName("code")]
        public string? Code { get; set; }
        [JsonPropertyName("logo_username")]
        public string? LogoUsername { get; set; }
        [JsonPropertyName("logo_password")]
        public string? LogoPassword { get; set; }
        [JsonPropertyName("has_password")]
        public bool? HasPassword { get; set; }
        [JsonPropertyName("logo_firm_nr")]
        public int? LogoFirmNr { get; set; }
        [JsonPropertyName("logo_period_nr")]
        public int? LogoPeriodNr { get; set; }
        [JsonPropertyName("logo_db")]
        public string? LogoDb { get; set; }
        [JsonPropertyName("logo_rest_api_url")]
        public string? LogoRestApiUrl { get; set; }
    }

    public sealed class UpsertResult
    {
        public bool Ok { get; set; }
        public bool Created { get; set; }
        public bool Locked { get; set; }
        public string? Error { get; set; }
        public TenantRow? Row { get; set; }
        public string Via { get; set; } = "";
    }

    public static string BridgeBaseUrl()
    {
        var env = Environment.GetEnvironmentVariable("EXFIN_MERKEZ_BRIDGE_URL");
        if (!string.IsNullOrWhiteSpace(env))
            return env.Trim().TrimEnd('/');
        return DefaultBridgeBase;
    }

    /// <summary>Kolon + register_exfin_insight_tenant RPC (RetailEX bridge).</summary>
    public static async Task<(bool Ok, string Detail)> EnsureExfinSchemaAsync(
        CancellationToken ct = default)
    {
        var bridge = BridgeBaseUrl();
        try
        {
            var (status, body) = await PostJsonAsync(
                    $"{bridge}/api/merkez/ensure-exfin-columns",
                    new { },
                    ct)
                .ConfigureAwait(false);
            if (status >= 200 && status < 300)
                return (true, body);
            return (false, $"HTTP {status}: {body}");
        }
        catch (Exception ex)
        {
            return (false, ex.Message);
        }
    }

    public static async Task<UpsertResult> UpsertTenantAsync(
        string firmCode,
        string firmName,
        string? exfinApiUrl,
        string? logoFirmNo,
        string? period,
        string? mssqlDatabase,
        string? defaultLogoUsername,
        CancellationToken ct = default)
    {
        var code = FirmRegistry.NormalizeFirmCode(firmCode).ToLowerInvariant();
        if (code.Length < 2)
            return new UpsertResult { Ok = false, Error = "Firma kodu gecersiz." };

        // max_users / license_expiry Setup'tan yazılmaz — yalnızca merkez paneli.
        var payload = new Dictionary<string, object?>
        {
            ["code"] = code,
            ["display_name"] = firmName.Trim(),
            ["exfin_api_url"] = string.IsNullOrWhiteSpace(exfinApiUrl) ? null : exfinApiUrl.Trim().TrimEnd('/'),
            ["default_logo_username"] = string.IsNullOrWhiteSpace(defaultLogoUsername)
                ? DefaultLoginCredentials.LogoUsername
                : defaultLogoUsername.Trim(),
            ["notes"] = "EXFIN API Setup",
        };

        if (int.TryParse((logoFirmNo ?? "").Trim(), out var firmNr) && firmNr > 0)
            payload["logo_firm_nr"] = firmNr;
        if (int.TryParse((period ?? "").Trim(), out var periodNr) && periodNr > 0)
            payload["logo_period_nr"] = periodNr;
        if (!string.IsNullOrWhiteSpace(mssqlDatabase))
            payload["logo_db"] = mssqlDatabase.Trim();

        var bridge = BridgeBaseUrl();
        try
        {
            var (schemaOk, schemaDetail) = await EnsureExfinSchemaAsync(ct).ConfigureAwait(false);

            var (status, body) = await PostJsonAsync(
                    $"{bridge}/api/merkez/tenant-upsert",
                    payload,
                    ct)
                .ConfigureAwait(false);

            // nginx "404 Not Found" düz metin → System.Text.Json '404' sayısını okuyup 'N' hatası verir
            if (status == 404
                || LooksLikePlainHttpError(body)
                || (!schemaOk && schemaDetail.Contains("404", StringComparison.Ordinal)))
            {
                return new UpsertResult
                {
                    Ok = false,
                    Error =
                        "RetailEX bridge henuz deploy edilmemis (ensure-exfin-columns / tenant-upsert 404). " +
                        "Dokploy → RetailEX (retailex.app) → Redeploy; sonra Setup'i tekrar acin.",
                    Via = "bridge",
                };
            }

            if (!TryParseJsonObject(body, out var root))
            {
                return new UpsertResult
                {
                    Ok = false,
                    Error = $"Merkez bridge yaniti JSON degil (HTTP {status}): {Trunc(body, 180)}",
                    Via = "bridge",
                };
            }

            var ok = root.TryGetProperty("ok", out var okEl) && okEl.ValueKind == JsonValueKind.True;
            var err = root.TryGetProperty("error", out var errEl) ? errEl.GetString() : null;
            var created = root.TryGetProperty("created", out var cEl) && cEl.ValueKind == JsonValueKind.True;
            var locked = root.TryGetProperty("locked", out var lEl) && lEl.ValueKind == JsonValueKind.True;
            TenantRow? row = null;
            if (root.TryGetProperty("row", out var rowEl) && rowEl.ValueKind == JsonValueKind.Object)
                row = JsonSerializer.Deserialize<TenantRow>(rowEl.GetRawText(), JsonOpts);

            if (status == 409 || (!ok && locked))
            {
                return new UpsertResult
                {
                    Ok = false,
                    Locked = true,
                    Created = false,
                    Error = err ?? "Firma kilitli — ad/kod degistirilemez.",
                    Row = row,
                    Via = "bridge",
                };
            }

            if (!ok || status >= 400)
            {
                return new UpsertResult
                {
                    Ok = false,
                    Error = err ?? $"Merkez yazma basarisiz (HTTP {status})",
                    Via = "bridge",
                    Row = row,
                };
            }

            return new UpsertResult
            {
                Ok = true,
                Created = created,
                Locked = true,
                Row = row,
                Via = "bridge",
            };
        }
        catch (Exception ex)
        {
            return new UpsertResult
            {
                Ok = false,
                Error = "Merkez bridge: " + ex.Message,
                Via = "bridge",
            };
        }
    }

    private static bool LooksLikePlainHttpError(string? body)
    {
        var t = (body ?? "").Trim();
        if (t.Length == 0) return false;
        if (t.StartsWith('{') || t.StartsWith('[')) return false;
        return t.StartsWith("404", StringComparison.Ordinal)
               || t.StartsWith("502", StringComparison.Ordinal)
               || t.StartsWith("503", StringComparison.Ordinal)
               || t.Contains("Not Found", StringComparison.OrdinalIgnoreCase);
    }

    private static bool TryParseJsonObject(string? body, out JsonElement root)
    {
        root = default;
        var t = (body ?? "").Trim();
        if (t.Length == 0 || (!t.StartsWith('{') && !t.StartsWith('[')))
            return false;
        try
        {
            using var doc = JsonDocument.Parse(t);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
                return false;
            root = doc.RootElement.Clone();
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static string Trunc(string? s, int max)
    {
        var t = (s ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
        return t.Length <= max ? t : t[..max] + "...";
    }

    public static async Task<TenantRow?> GetTenantAsync(string firmCode, CancellationToken ct = default)
    {
        var code = FirmRegistry.NormalizeFirmCode(firmCode).ToLowerInvariant();
        if (code.Length < 2) return null;

        // 1) Bridge (lisans kolonlari dahil)
        try
        {
            var bridge = BridgeBaseUrl();
            using var http = CreateHttp();
            var url = $"{bridge}/api/merkez/tenant-get?code={Uri.EscapeDataString(code)}";
            using var res = await http.GetAsync(url, ct).ConfigureAwait(false);
            var text = await res.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            if (res.IsSuccessStatusCode && !string.IsNullOrWhiteSpace(text))
            {
                using var doc = JsonDocument.Parse(text);
                if (doc.RootElement.TryGetProperty("row", out var rowEl)
                    && rowEl.ValueKind == JsonValueKind.Object)
                {
                    return JsonSerializer.Deserialize<TenantRow>(rowEl.GetRawText(), JsonOpts);
                }
            }
        }
        catch
        {
            // fallback PostgREST
        }

        // 2) PostgREST GET (anon SELECT)
        try
        {
            using var http = CreateHttp();
            var url =
                $"{DefaultPostgrestMerkez}/tenant_registry?code=eq.{Uri.EscapeDataString(code)}&select=*&limit=1";
            using var res = await http.GetAsync(url, ct).ConfigureAwait(false);
            if (!res.IsSuccessStatusCode) return null;
            var text = await res.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
            var rows = JsonSerializer.Deserialize<List<TenantRow>>(text, JsonOpts);
            return rows is { Count: > 0 } ? rows[0] : null;
        }
        catch
        {
            return null;
        }
    }

    /// <summary>
    /// Logo servis hesabi (kullanici + sifre) — kayit anahtari zorunlu.
    /// tenant-get / PostgREST anon sifre donmez.
    /// </summary>
    public static async Task<LogoSecretsRow?> GetLogoSecretsAsync(
        string firmCode,
        string? registerToken = null,
        CancellationToken ct = default)
    {
        var code = FirmRegistry.NormalizeFirmCode(firmCode).ToLowerInvariant();
        if (code.Length < 2) return null;
        var token = string.IsNullOrWhiteSpace(registerToken)
            ? MerkezTenantClient.DefaultRegisterToken
            : registerToken.Trim();
        try
        {
            var (status, body) = await PostJsonAsync(
                    $"{BridgeBaseUrl()}/api/merkez/tenant-logo-secrets",
                    new { code, register_token = token },
                    ct)
                .ConfigureAwait(false);
            if (status < 200 || status >= 300 || !TryParseJsonObject(body, out var root))
                return null;
            if (!root.TryGetProperty("ok", out var okEl) || okEl.ValueKind != JsonValueKind.True)
                return null;
            if (!root.TryGetProperty("row", out var rowEl) || rowEl.ValueKind != JsonValueKind.Object)
                return null;
            return JsonSerializer.Deserialize<LogoSecretsRow>(rowEl.GetRawText(), JsonOpts);
        }
        catch
        {
            return null;
        }
    }

    public static async Task<(bool Ok, string Detail)> UpsertLogoSecretsAsync(
        string firmCode,
        string? logoUsername,
        string? logoPassword,
        string? logoFirmNo,
        string? period,
        string? mssqlDatabase,
        string? logoRestApiUrl = null,
        string? registerToken = null,
        CancellationToken ct = default)
    {
        var code = FirmRegistry.NormalizeFirmCode(firmCode).ToLowerInvariant();
        if (code.Length < 2)
            return (false, "Firma kodu gecersiz.");
        var token = string.IsNullOrWhiteSpace(registerToken)
            ? MerkezTenantClient.DefaultRegisterToken
            : registerToken.Trim();
        var payload = new Dictionary<string, object?>
        {
            ["code"] = code,
            ["register_token"] = token,
            ["logo_username"] = string.IsNullOrWhiteSpace(logoUsername) ? null : logoUsername.Trim(),
            ["logo_db"] = string.IsNullOrWhiteSpace(mssqlDatabase) ? null : mssqlDatabase.Trim(),
            ["logo_rest_api_url"] = string.IsNullOrWhiteSpace(logoRestApiUrl) ? null : logoRestApiUrl.Trim(),
        };
        if (!string.IsNullOrEmpty(logoPassword))
            payload["logo_password"] = logoPassword;
        if (int.TryParse((logoFirmNo ?? "").Trim(), out var firmNr) && firmNr > 0)
            payload["logo_firm_nr"] = firmNr;
        if (int.TryParse((period ?? "").Trim(), out var periodNr) && periodNr > 0)
            payload["logo_period_nr"] = periodNr;
        try
        {
            var (status, body) = await PostJsonAsync(
                    $"{BridgeBaseUrl()}/api/merkez/tenant-logo-secrets-upsert",
                    payload,
                    ct)
                .ConfigureAwait(false);
            if (status >= 200 && status < 300 && TryParseJsonObject(body, out var root)
                && root.TryGetProperty("ok", out var okEl) && okEl.ValueKind == JsonValueKind.True)
                return (true, "ok");
            var err = body;
            if (TryParseJsonObject(body, out var errRoot)
                && errRoot.TryGetProperty("error", out var eEl))
                err = eEl.GetString() ?? body;
            return (false, $"HTTP {status}: {Trunc(err, 180)}");
        }
        catch (Exception ex)
        {
            return (false, ex.Message);
        }
    }

    private static HttpClient CreateHttp()
    {
        var http = new HttpClient { Timeout = TimeSpan.FromSeconds(25) };
        http.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
        http.DefaultRequestHeaders.TryAddWithoutValidation(
            "User-Agent",
            "EXFIN-Insight-API-Setup/1.0");
        return http;
    }

    private static async Task<(int Status, string Body)> PostJsonAsync(
        string url,
        object payload,
        CancellationToken ct)
    {
        using var http = CreateHttp();
        var json = JsonSerializer.Serialize(payload);
        using var content = new StringContent(json, Encoding.UTF8, "application/json");
        using var res = await http.PostAsync(url, content, ct).ConfigureAwait(false);
        var body = await res.Content.ReadAsStringAsync(ct).ConfigureAwait(false);
        return ((int)res.StatusCode, body);
    }
}
