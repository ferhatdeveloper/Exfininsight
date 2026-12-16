using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;

namespace ExfinApi.Setup;

/// <summary>
/// RetailEX merkez_db.tenant_registry kaydı (PostgREST RPC).
/// Kaynak gerçeklik: merkez. Yerel FirmRegistry yalnızca ayna.
/// </summary>
public sealed class MerkezRegisterResult
{
    public bool Ok { get; init; }
    public bool Created { get; init; }
    public bool AlreadyExists { get; init; }
    public string Message { get; init; } = "";
    public string Code { get; init; } = "";
    public string DisplayName { get; init; } = "";
    public int? MaxUsers { get; init; }
    public DateTimeOffset? LicenseExpiry { get; init; }
    public string? ExfinApiUrl { get; init; }
    public bool? IsActive { get; init; }
    public string? Error { get; init; }
}

public static class MerkezTenantClient
{
    public const string DefaultRestBase = "https://api.retailex.app/merkez";
    public const string DefaultRegisterToken = "exfin-insight-register-v1";

    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
    };

    public static string NormalizeMerkezCode(string? code)
    {
        var s = (code ?? "").Trim().ToLowerInvariant();
        var sb = new StringBuilder();
        foreach (var ch in s)
        {
            if (ch is >= 'a' and <= 'z' or >= '0' and <= '9' or '_' or '.' or '-')
                sb.Append(ch);
        }
        return sb.ToString();
    }

    public static string FinalizeRestBase(string? input)
    {
        var s = (input ?? "").Trim().Trim('"');
        if (string.IsNullOrWhiteSpace(s))
            s = DefaultRestBase;
        if (!s.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
            && !s.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
            s = "https://" + s;
        s = s.TrimEnd('/');
        try
        {
            var u = new Uri(s);
            if (u.Host.Equals("api.retailex.app", StringComparison.OrdinalIgnoreCase)
                && (u.AbsolutePath == "/" || string.IsNullOrEmpty(u.AbsolutePath.Trim('/'))))
                return DefaultRestBase;
        }
        catch
        {
            // keep
        }
        return s;
    }

    /// <summary>
    /// Yoksa INSERT; varsa ad/kod üzerine yazmaz (already_exists).
    /// </summary>
    public static MerkezRegisterResult EnsureRegistered(
        string restBase,
        string registerToken,
        string firmCode,
        string firmName,
        string? exfinApiUrl,
        string? notes = null,
        TimeSpan? timeout = null)
    {
        var baseUrl = FinalizeRestBase(restBase);
        var code = NormalizeMerkezCode(firmCode);
        var name = (firmName ?? "").Trim();
        var token = string.IsNullOrWhiteSpace(registerToken)
            ? DefaultRegisterToken
            : registerToken.Trim();

        if (code.Length < 2)
            return Fail("code_invalid", "Firma kodu gecersiz (min 2).");
        if (name.Length < 1)
            return Fail("name_required", "Firma adi zorunlu.");

        var body = new Dictionary<string, object?>
        {
            ["p_code"] = code,
            ["p_display_name"] = name,
            ["p_exfin_api_url"] = string.IsNullOrWhiteSpace(exfinApiUrl) ? null : exfinApiUrl.Trim(),
            ["p_notes"] = string.IsNullOrWhiteSpace(notes) ? "EXFIN Insight Setup" : notes.Trim(),
            ["p_register_token"] = token,
        };

        try
        {
            using var http = CreateHttp(timeout ?? TimeSpan.FromSeconds(25));
            var url = $"{baseUrl}/rpc/register_exfin_insight_tenant";
            using var req = new HttpRequestMessage(HttpMethod.Post, url);
            req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            req.Content = new StringContent(
                JsonSerializer.Serialize(body),
                Encoding.UTF8,
                "application/json");

            using var res = http.Send(req);
            var text = res.Content.ReadAsStringAsync().GetAwaiter().GetResult();

            if (!res.IsSuccessStatusCode)
            {
                // RPC henüz yoksa net mesaj
                if ((int)res.StatusCode == 404
                    || text.Contains("PGRST202", StringComparison.OrdinalIgnoreCase)
                    || text.Contains("Could not find the function", StringComparison.OrdinalIgnoreCase))
                {
                    return Fail(
                        "rpc_missing",
                        "Merkez RPC yok. Ops: db/seed/merkez/011_exfin_tenant_registry_license.sql uygulayın.");
                }
                if ((int)res.StatusCode == 401 || (int)res.StatusCode == 403
                    || text.Contains("permission denied", StringComparison.OrdinalIgnoreCase))
                {
                    return Fail("permission", "Merkez yazma izni yok: " + Trunc(text, 240));
                }
                return Fail("http_" + (int)res.StatusCode, Trunc(text, 320));
            }

            return ParseRpcPayload(text, code, name);
        }
        catch (Exception ex)
        {
            return Fail("network", "Merkeze ulasilamadi: " + ex.Message);
        }
    }

    /// <summary>Lisans / max_users okuma (anon GET).</summary>
    public static MerkezRegisterResult? TryFetchLicense(string restBase, string firmCode)
    {
        var baseUrl = FinalizeRestBase(restBase);
        var code = NormalizeMerkezCode(firmCode);
        if (code.Length < 2) return null;

        try
        {
            using var http = CreateHttp(TimeSpan.FromSeconds(15));
            var url =
                $"{baseUrl}/tenant_registry?code=eq.{Uri.EscapeDataString(code)}" +
                "&select=code,display_name,is_active,max_users,license_expiry,exfin_api_url,insight_api_url";
            using var res = http.GetAsync(url).GetAwaiter().GetResult();
            var text = res.Content.ReadAsStringAsync().GetAwaiter().GetResult();
            if (!res.IsSuccessStatusCode) return null;

            using var doc = JsonDocument.Parse(text);
            if (doc.RootElement.ValueKind != JsonValueKind.Array || doc.RootElement.GetArrayLength() == 0)
                return null;

            var row = doc.RootElement[0];
            return new MerkezRegisterResult
            {
                Ok = true,
                AlreadyExists = true,
                Created = false,
                Code = row.TryGetProperty("code", out var c) ? c.GetString() ?? code : code,
                DisplayName = row.TryGetProperty("display_name", out var n) ? n.GetString() ?? "" : "",
                MaxUsers = ReadInt(row, "max_users"),
                LicenseExpiry = ReadDate(row, "license_expiry"),
                ExfinApiUrl = FirstUrl(row),
                IsActive = row.TryGetProperty("is_active", out var a) && a.ValueKind == JsonValueKind.True
                    || (row.TryGetProperty("is_active", out var a2) && a2.ValueKind != JsonValueKind.False),
                Message = "Merkez satiri okundu",
            };
        }
        catch
        {
            return null;
        }
    }

    private static MerkezRegisterResult ParseRpcPayload(string text, string fallbackCode, string fallbackName)
    {
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(text) ? "{}" : text);
            var root = doc.RootElement;
            // PostgREST RPC may return object or scalar jsonb
            if (root.ValueKind == JsonValueKind.String)
            {
                using var inner = JsonDocument.Parse(root.GetString() ?? "{}");
                root = inner.RootElement.Clone();
            }

            var ok = root.TryGetProperty("ok", out var okEl) && okEl.ValueKind == JsonValueKind.True;
            if (!ok)
            {
                var err = root.TryGetProperty("error", out var e) ? e.GetString() : "rpc_error";
                var msg = root.TryGetProperty("message", out var m) ? m.GetString() : text;
                return Fail(err ?? "rpc_error", msg ?? "Merkez kaydi basarisiz");
            }

            return new MerkezRegisterResult
            {
                Ok = true,
                Created = root.TryGetProperty("created", out var cr) && cr.ValueKind == JsonValueKind.True,
                AlreadyExists = root.TryGetProperty("already_exists", out var ae) && ae.ValueKind == JsonValueKind.True,
                Message = root.TryGetProperty("message", out var msgEl) ? msgEl.GetString() ?? "" : "",
                Code = root.TryGetProperty("code", out var c) ? c.GetString() ?? fallbackCode : fallbackCode,
                DisplayName = root.TryGetProperty("display_name", out var n)
                    ? n.GetString() ?? fallbackName
                    : fallbackName,
                MaxUsers = ReadInt(root, "max_users"),
                LicenseExpiry = ReadDate(root, "license_expiry"),
                ExfinApiUrl = root.TryGetProperty("exfin_api_url", out var u) ? u.GetString() : null,
                IsActive = !root.TryGetProperty("is_active", out var act) || act.ValueKind != JsonValueKind.False,
            };
        }
        catch (Exception ex)
        {
            return Fail("parse", "Merkez yaniti okunamadi: " + ex.Message + " / " + Trunc(text, 200));
        }
    }

    private static MerkezRegisterResult Fail(string error, string message) => new()
    {
        Ok = false,
        Error = error,
        Message = message,
    };

    private static HttpClient CreateHttp(TimeSpan timeout)
    {
        var http = new HttpClient { Timeout = timeout };
        http.DefaultRequestHeaders.UserAgent.ParseAdd("ExfinApi.Setup/1.0");
        return http;
    }

    private static int? ReadInt(JsonElement row, string name)
    {
        if (!row.TryGetProperty(name, out var el) || el.ValueKind == JsonValueKind.Null)
            return null;
        if (el.ValueKind == JsonValueKind.Number && el.TryGetInt32(out var n))
            return n;
        if (el.ValueKind == JsonValueKind.String && int.TryParse(el.GetString(), out var s))
            return s;
        return null;
    }

    private static DateTimeOffset? ReadDate(JsonElement row, string name)
    {
        if (!row.TryGetProperty(name, out var el) || el.ValueKind == JsonValueKind.Null)
            return null;
        if (el.ValueKind == JsonValueKind.String
            && DateTimeOffset.TryParse(el.GetString(), out var dto))
            return dto;
        return null;
    }

    private static string? FirstUrl(JsonElement row)
    {
        foreach (var key in new[] { "exfin_api_url", "insight_api_url" })
        {
            if (row.TryGetProperty(key, out var el) && el.ValueKind == JsonValueKind.String)
            {
                var s = el.GetString();
                if (!string.IsNullOrWhiteSpace(s)) return s;
            }
        }
        return null;
    }

    private static string Trunc(string s, int max)
        => string.IsNullOrEmpty(s) ? "" : (s.Length <= max ? s : s[..max] + "…");
}
