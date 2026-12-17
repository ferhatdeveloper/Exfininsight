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

/// <summary>
/// Tek Hub API altındaki bir MSSQL dataset / firma bağlantısı
/// (LOGO2026, LOGO2025, … — firm_connections.json satırı; host ayrı olabilir).
/// </summary>
public sealed class LocalConnection
{
    public string Id { get; set; } = Guid.NewGuid().ToString("D");
    public string TenantCode { get; set; } = "";
    public string Name { get; set; } = "";
    public string FirmNo { get; set; } = "001";
    public string Period { get; set; } = "01";
    public string MssqlHost { get; set; } = "127.0.0.1";
    public int MssqlPort { get; set; } = 1433;
    public string MssqlDatabase { get; set; } = "";
    public string MssqlUser { get; set; } = "sa";
    public string MssqlPassword { get; set; } = "";
    public string MssqlDriver { get; set; } = "ODBC Driver 17 for SQL Server";
    public string LogoUsername { get; set; } = DefaultLoginCredentials.LogoUsername;
    public string LogoPassword { get; set; } = DefaultLoginCredentials.LogoPassword;
    public string ApiBaseUrl { get; set; } = "";
    public bool IsActive { get; set; } = true;
    public bool IsDefault { get; set; }
    public string IntegrationType { get; set; } = "TigerWings";
    public string? LastTestAt { get; set; }
    public string? LastTestStatus { get; set; }

    public string ListLabel
    {
        get
        {
            var code = string.IsNullOrWhiteSpace(TenantCode) ? "?" : TenantCode;
            var db = string.IsNullOrWhiteSpace(MssqlDatabase) ? "—" : MssqlDatabase;
            var def = IsDefault ? " ★" : "";
            return $"{Name} ({code}) · {db}{def}";
        }
    }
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
        // RetailEX + web login Server Code: küçük harf (örn. logo2026)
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

    public static List<LocalConnection> ListLocalConnections()
    {
        var list = new List<LocalConnection>();
        if (!File.Exists(ConnectionsPath))
            return list;
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(ConnectionsPath, Encoding.UTF8));
            if (doc.RootElement.ValueKind != JsonValueKind.Object
                || !doc.RootElement.TryGetProperty("connections", out var arr)
                || arr.ValueKind != JsonValueKind.Array)
                return list;

            foreach (var el in arr.EnumerateArray())
            {
                var c = ParseConnectionElement(el);
                if (c is not null)
                    list.Add(c);
            }
        }
        catch
        {
            // bozuk dosya → boş
        }
        return list;
    }

    public static LocalConnection? GetDefaultConnection()
    {
        var all = ListLocalConnections();
        return all.FirstOrDefault(c => c.IsDefault && c.IsActive)
               ?? all.FirstOrDefault(c => c.IsActive)
               ?? all.FirstOrDefault();
    }

    public static void SaveLocalConnections(IEnumerable<LocalConnection> connections)
    {
        Directory.CreateDirectory(DataDir);
        var list = connections.ToList();
        // Tek varsayılan
        if (list.Count > 0 && !list.Any(c => c.IsDefault))
            list[0].IsDefault = true;
        var defaults = list.Where(c => c.IsDefault).ToList();
        if (defaults.Count > 1)
        {
            for (var i = 1; i < defaults.Count; i++)
                defaults[i].IsDefault = false;
        }

        var rows = new List<Dictionary<string, object?>>();
        foreach (var c in list)
        {
            var code = NormalizeFirmCode(c.TenantCode);
            if (code.Length < 2)
                code = SuggestCodeFromName(c.Name);
            c.TenantCode = code;
            if (string.IsNullOrWhiteSpace(c.Id))
                c.Id = Guid.NewGuid().ToString("D");
            if (string.IsNullOrWhiteSpace(c.LogoUsername))
                c.LogoUsername = DefaultLoginCredentials.LogoUsername;
            if (string.IsNullOrEmpty(c.LogoPassword))
                c.LogoPassword = DefaultLoginCredentials.LogoPassword;

            rows.Add(new Dictionary<string, object?>
            {
                ["id"] = c.Id,
                ["tenant_code"] = code,
                ["name"] = string.IsNullOrWhiteSpace(c.Name) ? code : c.Name.Trim(),
                ["firm_no"] = string.IsNullOrWhiteSpace(c.FirmNo) ? "001" : c.FirmNo.Trim(),
                ["period"] = string.IsNullOrWhiteSpace(c.Period) ? "01" : c.Period.Trim(),
                ["mssql_host"] = (c.MssqlHost ?? "").Trim(),
                ["mssql_port"] = c.MssqlPort > 0 ? c.MssqlPort : 1433,
                ["mssql_database"] = (c.MssqlDatabase ?? "").Trim(),
                ["mssql_user"] = (c.MssqlUser ?? "").Trim(),
                ["mssql_password"] = c.MssqlPassword ?? "",
                ["mssql_driver"] = string.IsNullOrWhiteSpace(c.MssqlDriver)
                    ? "ODBC Driver 17 for SQL Server"
                    : c.MssqlDriver.Trim(),
                ["mssql_encrypt"] = false,
                ["mssql_trust_server_certificate"] = true,
                ["logo_username"] = c.LogoUsername.Trim(),
                ["logo_password"] = c.LogoPassword,
                ["api_base_url"] = (c.ApiBaseUrl ?? "").Trim().TrimEnd('/'),
                ["integration_type"] = string.IsNullOrWhiteSpace(c.IntegrationType)
                    ? "TigerWings"
                    : c.IntegrationType.Trim(),
                ["is_active"] = c.IsActive,
                ["is_default"] = c.IsDefault,
                ["last_test_at"] = c.LastTestAt,
                ["last_test_status"] = c.LastTestStatus,
            });
        }

        var payload = new Dictionary<string, object?>
        {
            ["version"] = 1,
            ["updated_at"] = DateTimeOffset.UtcNow.ToString("O"),
            ["connections"] = rows,
        };
        File.WriteAllText(
            ConnectionsPath,
            JsonSerializer.Serialize(payload, JsonOpts),
            new UTF8Encoding(false));
    }

    /// <summary>
    /// API ConnectionStore ile uyumlu yerel JSON (şifreler düz metin — API legacy okur;
    /// üretimde API ilk açılışta şifreleyebilir).
    /// Aynı tenant_code varsa günceller; yoksa ekler. Diğer dataset’ler korunur.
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
        string? logoPassword = null,
        string? id = null,
        bool isDefault = true,
        string? apiBaseUrl = null)
    {
        var code = NormalizeFirmCode(tenantCode);
        var list = ListLocalConnections();
        LocalConnection? existing = null;
        if (!string.IsNullOrWhiteSpace(id))
            existing = list.FirstOrDefault(c =>
                string.Equals(c.Id, id, StringComparison.OrdinalIgnoreCase));
        existing ??= list.FirstOrDefault(c =>
            string.Equals(c.TenantCode, code, StringComparison.OrdinalIgnoreCase));

        if (existing is null)
        {
            existing = new LocalConnection { Id = Guid.NewGuid().ToString("D") };
            list.Add(existing);
        }

        existing.TenantCode = code;
        existing.Name = string.IsNullOrWhiteSpace(name) ? code : name.Trim();
        existing.FirmNo = string.IsNullOrWhiteSpace(firmNo) ? "001" : firmNo.Trim();
        existing.Period = string.IsNullOrWhiteSpace(period) ? "01" : period.Trim();
        existing.MssqlHost = host.Trim();
        existing.MssqlPort = port > 0 ? port : 1433;
        existing.MssqlDatabase = database.Trim();
        existing.MssqlUser = user.Trim();
        existing.MssqlPassword = password;
        existing.MssqlDriver = string.IsNullOrWhiteSpace(driver)
            ? "ODBC Driver 17 for SQL Server"
            : driver.Trim();
        existing.LogoUsername = string.IsNullOrWhiteSpace(logoUsername)
            ? DefaultLoginCredentials.LogoUsername
            : logoUsername.Trim();
        existing.LogoPassword = string.IsNullOrEmpty(logoPassword)
            ? DefaultLoginCredentials.LogoPassword
            : logoPassword;
        existing.ApiBaseUrl = (apiBaseUrl ?? "").Trim().TrimEnd('/');
        existing.IsActive = true;
        if (isDefault)
        {
            foreach (var c in list)
                c.IsDefault = ReferenceEquals(c, existing);
        }
        else if (!list.Any(c => c.IsDefault))
        {
            existing.IsDefault = true;
        }

        SaveLocalConnections(list);
    }

    public static bool DeleteLocalConnection(string id)
    {
        var list = ListLocalConnections();
        var n = list.RemoveAll(c => string.Equals(c.Id, id, StringComparison.OrdinalIgnoreCase));
        if (n == 0) return false;
        SaveLocalConnections(list);
        return true;
    }

    /// <summary>
    /// Kayitli varsayilan baglantidan Logo kullanici/sifre (varsa). Bos default icin.
    /// </summary>
    public static (string Username, string Password)? TryLoadDefaultConnectionLogo()
    {
        try
        {
            var preferred = GetDefaultConnection();
            if (preferred is null) return null;
            if (string.IsNullOrWhiteSpace(preferred.LogoUsername)
                && string.IsNullOrEmpty(preferred.LogoPassword))
                return null;
            return (preferred.LogoUsername, preferred.LogoPassword);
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

    private static LocalConnection? ParseConnectionElement(JsonElement el)
    {
        try
        {
            string Str(string a, string? b = null)
            {
                if (el.TryGetProperty(a, out var v) && v.ValueKind == JsonValueKind.String)
                    return v.GetString() ?? "";
                if (b is not null && el.TryGetProperty(b, out var v2) && v2.ValueKind == JsonValueKind.String)
                    return v2.GetString() ?? "";
                return "";
            }

            int Int(string a, int fallback)
            {
                if (!el.TryGetProperty(a, out var v)) return fallback;
                if (v.ValueKind == JsonValueKind.Number && v.TryGetInt32(out var n)) return n;
                if (v.ValueKind == JsonValueKind.String && int.TryParse(v.GetString(), out var p)) return p;
                return fallback;
            }

            bool Bool(string a, bool fallback)
            {
                if (!el.TryGetProperty(a, out var v)) return fallback;
                if (v.ValueKind == JsonValueKind.True) return true;
                if (v.ValueKind == JsonValueKind.False) return false;
                return fallback;
            }

            var code = NormalizeFirmCode(Str("tenant_code", "tenantCode"));
            var name = Str("name");
            var db = Str("mssql_database", "mssqlDatabase");
            if (code.Length < 2 && string.IsNullOrWhiteSpace(db))
                return null;
            if (code.Length < 2)
                code = SuggestCodeFromName(name.Length > 0 ? name : db);

            return new LocalConnection
            {
                Id = Str("id").Length > 0 ? Str("id") : Guid.NewGuid().ToString("D"),
                TenantCode = code,
                Name = name.Length > 0 ? name : code,
                FirmNo = Str("firm_no", "firmNo").Length > 0 ? Str("firm_no", "firmNo") : "001",
                Period = Str("period").Length > 0 ? Str("period") : "01",
                MssqlHost = Str("mssql_host", "mssqlHost").Length > 0
                    ? Str("mssql_host", "mssqlHost")
                    : "127.0.0.1",
                MssqlPort = Int("mssql_port", 1433),
                MssqlDatabase = db,
                MssqlUser = Str("mssql_user", "mssqlUser").Length > 0
                    ? Str("mssql_user", "mssqlUser")
                    : "sa",
                MssqlPassword = Str("mssql_password", "mssqlPassword"),
                MssqlDriver = Str("mssql_driver", "mssqlDriver").Length > 0
                    ? Str("mssql_driver", "mssqlDriver")
                    : "ODBC Driver 17 for SQL Server",
                LogoUsername = Str("logo_username", "logoUsername").Length > 0
                    ? Str("logo_username", "logoUsername")
                    : DefaultLoginCredentials.LogoUsername,
                LogoPassword = Str("logo_password", "logoPassword").Length > 0
                    ? Str("logo_password", "logoPassword")
                    : DefaultLoginCredentials.LogoPassword,
                ApiBaseUrl = Str("api_base_url", "apiBaseUrl"),
                IntegrationType = Str("integration_type", "integrationType").Length > 0
                    ? Str("integration_type", "integrationType")
                    : "TigerWings",
                IsActive = Bool("is_active", true),
                IsDefault = Bool("is_default", false),
                LastTestAt = string.IsNullOrWhiteSpace(Str("last_test_at", "lastTestAt"))
                    ? null
                    : Str("last_test_at", "lastTestAt"),
                LastTestStatus = string.IsNullOrWhiteSpace(Str("last_test_status", "lastTestStatus"))
                    ? null
                    : Str("last_test_status", "lastTestStatus"),
            };
        }
        catch
        {
            return null;
        }
    }
}
