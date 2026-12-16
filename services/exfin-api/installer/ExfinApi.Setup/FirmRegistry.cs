using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace ExfinApi.Setup;

/// <summary>
/// Yerel firma profili — RetailEX merkez kaydı benzeri:
/// ilk kurulumda firma adı bir kez sorulur, kod üretilir, merkez DB bağlanır.
/// </summary>
public sealed class FirmProfile
{
    public string FirmName { get; set; } = "";
    public string FirmCode { get; set; } = "";
    public string FirmNo { get; set; } = "001";
    public string Period { get; set; } = "01";
    public bool SetupCompleted { get; set; }
    public DateTimeOffset? SetupAt { get; set; }
    /// <summary>Firma adı/kodu kilitli (yerel + merkez firm_locked).</summary>
    public bool FirmLocked { get; set; }
    public bool MerkezSynced { get; set; }
    public string? LicenseExpiry { get; set; }
    public int? MaxUsers { get; set; }
    public string? ExfinApiUrl { get; set; }
}

public sealed class UserSession
{
    public string AccessToken { get; set; } = "";
    public string FirmCode { get; set; } = "";
    public string Username { get; set; } = "";
    public string DisplayName { get; set; } = "";
    /// <summary>Seçilen şube/firma EXFIN API tabanı (multi-API).</summary>
    public string ApiBaseUrl { get; set; } = "";
    public DateTimeOffset LoggedInAt { get; set; }
}

public static class FirmRegistry
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    public static string DataDir => Path.Combine(ServiceHelper.InstallDir, "data");
    public static string ProfilePath => Path.Combine(DataDir, "firm_profile.json");
    public static string ConnectionsPath => Path.Combine(DataDir, "firm_connections.json");
    public static string SessionPath => Path.Combine(DataDir, "user_session.json");
    public static string SetupMarkerPath => Path.Combine(DataDir, "setup.completed");

    public static bool IsSetupCompleted()
    {
        if (File.Exists(SetupMarkerPath))
            return true;
        var p = LoadProfile();
        return p is { SetupCompleted: true } && !string.IsNullOrWhiteSpace(p.FirmCode);
    }

    public static FirmProfile? LoadProfile()
    {
        try
        {
            if (!File.Exists(ProfilePath))
                return null;
            var json = File.ReadAllText(ProfilePath, Encoding.UTF8);
            return JsonSerializer.Deserialize<FirmProfile>(json, JsonOpts);
        }
        catch
        {
            return null;
        }
    }

    public static void SaveProfile(FirmProfile profile)
    {
        Directory.CreateDirectory(DataDir);
        profile.FirmCode = NormalizeFirmCode(profile.FirmCode);
        if (string.IsNullOrWhiteSpace(profile.FirmCode))
            profile.FirmCode = SuggestCodeFromName(profile.FirmName);
        File.WriteAllText(ProfilePath, JsonSerializer.Serialize(profile, JsonOpts), new UTF8Encoding(false));
    }

    public static void MarkSetupCompleted(FirmProfile profile)
    {
        profile.SetupCompleted = true;
        profile.SetupAt = DateTimeOffset.UtcNow;
        SaveProfile(profile);
        Directory.CreateDirectory(DataDir);
        File.WriteAllText(SetupMarkerPath, "ok\n", new UTF8Encoding(false));
    }

    public static string SuggestCodeFromName(string? name)
    {
        // RetailEX + web login Server Code: küçük harf (örn. marjan)
        var raw = (name ?? "").Trim().ToLowerInvariant();
        if (string.IsNullOrEmpty(raw))
            return "firma";

        var sb = new StringBuilder();
        foreach (var ch in raw)
        {
            if (ch is >= 'a' and <= 'z' or >= '0' and <= '9')
                sb.Append(ch);
            else if (ch is ' ' or '-' or '_' or '.')
            {
                if (sb.Length > 0 && sb[^1] != '_')
                    sb.Append('_');
            }
        }

        var code = Regex.Replace(sb.ToString(), "_+", "_").Trim('_');
        if (code.Length < 2)
            code = "firma";
        if (code.Length > 24)
            code = code[..24].TrimEnd('_');
        return code;
    }

    public static string NormalizeFirmCode(string? code)
    {
        var s = Regex.Replace((code ?? "").Trim().ToLowerInvariant(), @"[^a-z0-9_.-]", "");
        return s.Length >= 2 ? s : "";
    }

    public static void LockFirmIdentity(FirmProfile profile, MerkezRegisterResult? merkez = null)
    {
        profile.FirmLocked = true;
        if (merkez is { Ok: true })
        {
            profile.MerkezSynced = true;
            if (!string.IsNullOrWhiteSpace(merkez.Code))
                profile.FirmCode = NormalizeFirmCode(merkez.Code);
            if (!string.IsNullOrWhiteSpace(merkez.DisplayName))
                profile.FirmName = merkez.DisplayName.Trim();
            profile.MaxUsers = merkez.MaxUsers;
            profile.LicenseExpiry = merkez.LicenseExpiry?.ToString("yyyy-MM-dd");
            profile.ExfinApiUrl = merkez.ExfinApiUrl;
        }
        SaveProfile(profile);
    }

    /// <summary>
    /// API ConnectionStore ile uyumlu yerel JSON (şifreler düz metin — API legacy okur;
    /// üretimde API ilk açılışta şifreleyebilir).
    /// </summary>
    public static void UpsertLocalConnection(
        string tenantCode,
        string name,
        string firmNo,
        string period,
        string host,
        int port,
        string database,
        string user,
        string password,
        string driver,
        string? logoUsername = null,
        string? logoPassword = null)
    {
        Directory.CreateDirectory(DataDir);
        var code = NormalizeFirmCode(tenantCode);
        var list = new List<Dictionary<string, object?>>();

        if (File.Exists(ConnectionsPath))
        {
            try
            {
                using var doc = JsonDocument.Parse(File.ReadAllText(ConnectionsPath));
                if (doc.RootElement.ValueKind == JsonValueKind.Object
                    && doc.RootElement.TryGetProperty("connections", out var arr)
                    && arr.ValueKind == JsonValueKind.Array)
                {
                    foreach (var el in arr.EnumerateArray())
                    {
                        var row = JsonSerializer.Deserialize<Dictionary<string, object?>>(
                            el.GetRawText());
                        if (row is null) continue;
                        var existingCode = row.TryGetValue("tenant_code", out var tc)
                            ? Convert.ToString(tc)?.ToUpperInvariant()
                            : null;
                        if (string.Equals(existingCode, code, StringComparison.OrdinalIgnoreCase))
                            continue;
                        list.Add(row);
                    }
                }
            }
            catch
            {
                // yeniden yaz
            }
        }

        var logoUser = string.IsNullOrWhiteSpace(logoUsername)
            ? DefaultLoginCredentials.LogoUsername
            : logoUsername.Trim();
        var logoPass = string.IsNullOrEmpty(logoPassword)
            ? DefaultLoginCredentials.LogoPassword
            : logoPassword;

        list.Add(new Dictionary<string, object?>
        {
            ["id"] = Guid.NewGuid().ToString("D"),
            ["tenant_code"] = code,
            ["name"] = string.IsNullOrWhiteSpace(name) ? code : name.Trim(),
            ["firm_no"] = string.IsNullOrWhiteSpace(firmNo) ? "001" : firmNo.Trim(),
            ["period"] = string.IsNullOrWhiteSpace(period) ? "01" : period.Trim(),
            ["mssql_host"] = host.Trim(),
            ["mssql_port"] = port,
            ["mssql_database"] = database.Trim(),
            ["mssql_user"] = user.Trim(),
            ["mssql_password"] = password,
            ["mssql_driver"] = string.IsNullOrWhiteSpace(driver)
                ? "ODBC Driver 17 for SQL Server"
                : driver.Trim(),
            ["mssql_encrypt"] = false,
            ["mssql_trust_server_certificate"] = true,
            ["logo_username"] = logoUser,
            ["logo_password"] = logoPass,
            ["is_active"] = true,
            ["is_default"] = true,
        });

        var payload = new Dictionary<string, object?>
        {
            ["version"] = 1,
            ["updated_at"] = DateTimeOffset.UtcNow.ToString("O"),
            ["connections"] = list,
        };
        File.WriteAllText(
            ConnectionsPath,
            JsonSerializer.Serialize(payload, JsonOpts),
            new UTF8Encoding(false));
    }

    /// <summary>
    /// Kayitli varsayilan baglantidan Logo kullanici/sifre (varsa). Bos default icin.
    /// </summary>
    public static (string Username, string Password)? TryLoadDefaultConnectionLogo()
    {
        try
        {
            if (!File.Exists(ConnectionsPath))
                return null;
            using var doc = JsonDocument.Parse(File.ReadAllText(ConnectionsPath));
            if (doc.RootElement.ValueKind != JsonValueKind.Object
                || !doc.RootElement.TryGetProperty("connections", out var arr)
                || arr.ValueKind != JsonValueKind.Array)
                return null;

            JsonElement? preferred = null;
            foreach (var el in arr.EnumerateArray())
            {
                preferred ??= el;
                if (el.TryGetProperty("is_default", out var def)
                    && def.ValueKind == JsonValueKind.True)
                {
                    preferred = el;
                    break;
                }
            }
            if (preferred is null)
                return null;

            var row = preferred.Value;
            var user = row.TryGetProperty("logo_username", out var u)
                ? u.GetString() ?? ""
                : "";
            var pass = row.TryGetProperty("logo_password", out var p)
                ? p.GetString() ?? ""
                : "";
            if (string.IsNullOrWhiteSpace(user) && string.IsNullOrEmpty(pass))
                return null;
            return (user, pass);
        }
        catch
        {
            return null;
        }
    }

    public static void SaveSession(UserSession session)
    {
        Directory.CreateDirectory(DataDir);
        File.WriteAllText(SessionPath, JsonSerializer.Serialize(session, JsonOpts), new UTF8Encoding(false));
    }

    public static UserSession? LoadSession()
    {
        try
        {
            if (!File.Exists(SessionPath))
                return null;
            return JsonSerializer.Deserialize<UserSession>(
                File.ReadAllText(SessionPath, Encoding.UTF8), JsonOpts);
        }
        catch
        {
            return null;
        }
    }

    public static void ClearSession()
    {
        try
        {
            if (File.Exists(SessionPath))
                File.Delete(SessionPath);
        }
        catch
        {
            // ignore
        }
    }
}
