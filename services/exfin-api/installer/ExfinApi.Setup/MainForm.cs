using System.Drawing;
using System.Security.Cryptography;
using System.Windows.Forms;

namespace ExfinApi.Setup;

/// <summary>
/// İlk kurulum sihirbazı:
/// 1) Firma adı (bir kez) → kod
/// 2) Merkez / katalog MSSQL
/// 3) Object (opsiyonel)
/// 4) API port + LocalSystem servis
/// 5) Redis / RabbitMQ / Dokploy (opsiyonel)
/// </summary>
public sealed class MainForm : Form
{
    private readonly TextBox _firmName = new();
    private readonly TextBox _firmCode = new();
    private readonly TextBox _logoUser = new();
    private readonly TextBox _logoPass = new();
    private readonly TextBox _licenseExpiry = new();
    private readonly TextBox _maxUsers = new();
    private readonly TextBox _publicApiUrl = new();
    private readonly Label _firmLockHint = new();
    private readonly Label _lanlyHint = new();
    private readonly Button _btnRefreshMerkez = new();
    private readonly Button _btnTestObject = new();
    private readonly Button _btnTestObjectTab = new();
    private readonly Button _btnRegisterDll = new();
    private readonly Button _btnObjectLogs = new();
    private readonly TextBox _mssqlHost = new();
    private readonly TextBox _mssqlPort = new();
    private readonly TextBox _mssqlDb = new();
    private readonly TextBox _mssqlUser = new();
    private readonly TextBox _mssqlPass = new();
    private readonly TextBox _driver = new();
    private readonly ListView _integrations = new();
    private readonly Label _integrationsHint = new();
    private readonly List<LocalConnection> _connections = new();
    private readonly CheckBox _objEnabled = new();
    private readonly CheckBox _objWriteEnabled = new();
    private readonly CheckBox _objReadViaObject = new();
    private readonly ComboBox _objIdlePolicy = new();
    private readonly NumericUpDown _objMaxConcurrent = new();
    private readonly NumericUpDown _objSessionHours = new();
    private readonly NumericUpDown _objMaxMemoryMb = new();
    private readonly NumericUpDown _objTimeoutSec = new();
    private readonly NumericUpDown _dataSyncMinutes = new();
    private readonly NumericUpDown _queryCacheTtlSec = new();
    private readonly NumericUpDown _githubSyncMinutes = new();
    private readonly TextBox _dllPath = new();
    private readonly TextBox _exePath = new();
    private readonly TextBox _progId = new();
    private readonly TextBox _apiPort = new();
    private readonly TextBox _firm = new();
    private readonly TextBox _period = new();
    private readonly CheckBox _installSvc = new();
    private readonly CheckBox _authRequired = new();
    private readonly CheckBox _openFirewall = new();
    private readonly CheckBox _cfTunnelExpose = new();
    private readonly CheckBox _useRedis = new();
    private readonly TextBox _redisUrl = new();
    private readonly CheckBox _useRabbit = new();
    private readonly TextBox _rabbitUrl = new();
    private readonly CheckBox _triggerDokploy = new();
    private readonly TextBox _dokployWebhook = new();
    private readonly CheckBox _useGithubQueries = new();
    private readonly TextBox _githubToken = new();
    private readonly CheckBox _githubSyncOnStart = new();
    private readonly Label _status = new();
    private readonly bool _forceSetup;
    private bool _firmIdentityLocked;

    public MainForm(bool forceSetup = false)
    {
        _forceSetup = forceSetup;
        Text = "EXFIN API — Ilk kurulum";
        Size = new Size(900, 820);
        MinimumSize = new Size(820, 720);
        StartPosition = FormStartPosition.CenterScreen;
        UiTheme.ApplyForm(this);

        var header = UiTheme.CreateHeader(
            "API kurulum sihirbazi",
            "Firma adi bir kez → birden fazla MSSQL dataset → API servisi. Login: Logo kullanici → dataset/sube.",
            ClientSize.Width);

        var tabs = new TabControl { Dock = DockStyle.Fill };
        UiTheme.StyleTab(tabs);
        tabs.TabPages.Add(BuildFirmTab());
        tabs.TabPages.Add(BuildMssqlTab());
        tabs.TabPages.Add(BuildObjectTab());
        tabs.TabPages.Add(BuildApiTab());
        tabs.TabPages.Add(BuildOptionalTab());
        tabs.TabPages.Add(BuildHostTab());

        var footer = UiTheme.CreateFooter(80);
        _status.AutoSize = false;
        _status.Location = new Point(20, 14);
        _status.Size = new Size(250, 52);
        UiTheme.StyleLabel(_status, muted: true);
        var detectedIp = ServiceHelper.GetPreferredIPv4();
        _status.Text = $"Kurulum dizini: {ServiceHelper.InstallDir}\nAlgilanan IP: {detectedIp}";

        var btnSave = new Button { Text = "Kaydet ve kur", Width = 130, Location = new Point(750, 22) };
        UiTheme.StylePrimaryButton(btnSave);
        btnSave.Click += (_, _) => SaveAndInstall();

        var btnData = new Button { Text = "Veri guncelle", Width = 118, Location = new Point(624, 22) };
        UiTheme.StyleSecondaryButton(btnData);
        btnData.Click += async (_, _) =>
        {
            btnData.Enabled = false;
            try
            {
                if (!int.TryParse(_apiPort.Text.Trim(), out var port)) port = 8000;
                await DataRefreshHelper.RunInteractiveAsync(this, s => _status.Text = s, port);
                ReloadConnectionTestStatus();
            }
            finally
            {
                btnData.Enabled = true;
            }
        };

        var btnUpdate = new Button { Text = "Surum", Width = 72, Location = new Point(544, 22) };
        UiTheme.StyleSecondaryButton(btnUpdate);
        btnUpdate.Click += async (_, _) =>
        {
            btnUpdate.Enabled = false;
            try
            {
                await UpdateHelper.RunInteractiveAsync(this, s => _status.Text = s);
            }
            finally
            {
                btnUpdate.Enabled = true;
            }
        };

        var btnTest = new Button { Text = "MSSQL test", Width = 100, Location = new Point(268, 22) };
        UiTheme.StyleSecondaryButton(btnTest);
        btnTest.Click += (_, _) => TestMssql();

        var btnObjLog = new Button { Text = "Object log", Width = 100, Location = new Point(376, 22) };
        UiTheme.StyleSecondaryButton(btnObjLog);
        btnObjLog.Click += (_, _) =>
        {
            using var f = new ObjectLogForm();
            f.ShowDialog(this);
        };

        footer.Controls.Add(_status);
        footer.Controls.Add(btnTest);
        footer.Controls.Add(btnObjLog);
        footer.Controls.Add(btnUpdate);
        footer.Controls.Add(btnData);
        footer.Controls.Add(btnSave);

        Controls.Add(tabs);
        Controls.Add(footer);
        Controls.Add(header);

        // Logo kimlik alanlari bos acilir; Object aciksa zorunlu, degilse varsayilan auth
        _logoUser.Text = "";
        _logoPass.Text = "";
        SyncLogoCredentialsHint();
        _mssqlHost.Text = "";
        _mssqlPort.Text = "1433";
        _mssqlUser.Text = "sa";
        _driver.Text = OdbcSupport.ResolveDriver(null);
        _progId.Text = "UnityObjects.UnityApplication";
        _apiPort.Text = "8000";
        _firm.Text = "001";
        _period.Text = "01";
        _installSvc.Checked = true;
        _authRequired.Checked = true;
        _openFirewall.Checked = true; // varsayilan: Windows Firewall TCP 8000 (API port)
        _useRedis.Checked = false;
        _useRabbit.Checked = false;
        _triggerDokploy.Checked = false;
        _useGithubQueries.Checked = false;
        _githubSyncOnStart.Checked = true;

        var lanHint = ServiceHelper.GetLanHintHost();
        _redisUrl.Text = $"redis://{lanHint}:6379/0";
        _rabbitUrl.Text = $"amqp://guest:guest@{lanHint}:5672/";
        _redisUrl.Enabled = false;
        _rabbitUrl.Enabled = false;
        _dokployWebhook.Enabled = false;
        _githubToken.Enabled = false;
        _githubSyncOnStart.Enabled = false;

        _useRedis.CheckedChanged += (_, _) => _redisUrl.Enabled = _useRedis.Checked;
        _useRabbit.CheckedChanged += (_, _) => _rabbitUrl.Enabled = _useRabbit.Checked;
        _triggerDokploy.CheckedChanged += (_, _) => _dokployWebhook.Enabled = _triggerDokploy.Checked;
        _useGithubQueries.CheckedChanged += (_, _) =>
        {
            _githubToken.Enabled = _useGithubQueries.Checked;
            _githubSyncOnStart.Enabled = _useGithubQueries.Checked;
        };

        _firmName.TextChanged += (_, _) =>
        {
            if (_firmCode.Tag as string == "manual") return;
            _firmCode.Text = FirmRegistry.SuggestCodeFromName(_firmName.Text);
        };
        _firmCode.TextChanged += (_, _) =>
        {
            if (_firmCode.Focused)
                _firmCode.Tag = "manual";
            PreviewPublicApiUrl();
        };
        _firmCode.Leave += (_, _) =>
        {
            var code = FirmRegistry.NormalizeFirmCode(_firmCode.Text);
            if (code.Length >= 2)
                LoadMerkezIntoForm(code, quiet: true);
        };
        _btnRefreshMerkez.Click += (_, _) =>
        {
            var code = FirmRegistry.NormalizeFirmCode(_firmCode.Text);
            if (code.Length < 2)
            {
                MessageBox.Show("Once firma kodu girin.", "Merkez", MessageBoxButtons.OK, MessageBoxIcon.Information);
                return;
            }
            LoadMerkezIntoForm(code, quiet: false);
        };

        LoadExisting();
        PreviewPublicApiUrl();
    }

    private void PreviewPublicApiUrl()
    {
        if (_firmIdentityLocked && !string.IsNullOrWhiteSpace(_publicApiUrl.Text))
            return;
        var code = FirmRegistry.NormalizeFirmCode(_firmCode.Text);
        if (code.Length < 2)
        {
            if (!_firmIdentityLocked)
                _publicApiUrl.Text = "";
            return;
        }
        if (string.IsNullOrWhiteSpace(_publicApiUrl.Text)
            || _publicApiUrl.Text.Contains(".lanly.app", StringComparison.OrdinalIgnoreCase)
            || _publicApiUrl.Text.StartsWith("http://", StringComparison.OrdinalIgnoreCase))
        {
            if (!_firmIdentityLocked || string.IsNullOrWhiteSpace(_publicApiUrl.Text))
                _publicApiUrl.Text = $"https://{code.ToLowerInvariant()}.{ServiceHelper.LanlyApiDomain}";
        }
    }

    private void LoadExisting()
    {
        LoadEnvIntoForm();

        var profile = FirmRegistry.LoadProfile();
        if (profile is not null)
        {
            _firmName.Text = profile.FirmName;
            _firmCode.Text = profile.FirmCode;
            _firmCode.Tag = "manual";
            if (!string.IsNullOrWhiteSpace(profile.FirmNo)) _firm.Text = profile.FirmNo;
            if (!string.IsNullOrWhiteSpace(profile.Period)) _period.Text = profile.Period;
            if (!string.IsNullOrWhiteSpace(profile.LicenseExpiry))
                _licenseExpiry.Text = profile.LicenseExpiry;
            if (profile.MaxUsers is > 0)
                _maxUsers.Text = profile.MaxUsers.Value.ToString();
            if (!string.IsNullOrWhiteSpace(profile.ExfinApiUrl))
                _publicApiUrl.Text = profile.ExfinApiUrl.TrimEnd('/');

            if (profile.FirmLocked || profile.SetupCompleted || FirmRegistry.IsSetupCompleted())
                ApplyFirmIdentityLock(fromMerkez: profile.MerkezSynced);
        }

        // Yerel .env doluysa goster; bos ise Merkez doldurabilir. Kullanici yine duzenler.
        _logoUser.PlaceholderText = $"bos = {DefaultLoginCredentials.LogoUsername}";
        _logoPass.PlaceholderText = "bos = varsayilan auth";

        // Kayitli dataset'ler (LOGO2026, LOGO2025, …)
        _connections.Clear();
        _connections.AddRange(FirmRegistry.ListLocalConnections());
        if (_connections.Count == 0
            && !string.IsNullOrWhiteSpace(_mssqlHost.Text)
            && !string.IsNullOrWhiteSpace(_mssqlDb.Text))
        {
            var seedCode = FirmRegistry.NormalizeFirmCode(_firmCode.Text);
            if (seedCode.Length < 2)
                seedCode = FirmRegistry.SuggestCodeFromName(_mssqlDb.Text);
            if (!int.TryParse(_mssqlPort.Text.Trim(), out var seedPort)) seedPort = 1433;
            _connections.Add(new LocalConnection
            {
                TenantCode = seedCode,
                Name = string.IsNullOrWhiteSpace(_firmName.Text) ? seedCode : _firmName.Text.Trim(),
                FirmNo = string.IsNullOrWhiteSpace(_firm.Text) ? "001" : _firm.Text.Trim(),
                Period = string.IsNullOrWhiteSpace(_period.Text) ? "01" : _period.Text.Trim(),
                MssqlHost = _mssqlHost.Text.Trim(),
                MssqlPort = seedPort,
                MssqlDatabase = _mssqlDb.Text.Trim(),
                MssqlUser = _mssqlUser.Text.Trim(),
                MssqlPassword = _mssqlPass.Text,
                MssqlDriver = OdbcSupport.ResolveDriver(_driver.Text),
                LogoUsername = DefaultLoginCredentials.LogoUsername,
                LogoPassword = DefaultLoginCredentials.LogoPassword,
                IsDefault = true,
                IsActive = true,
            });
        }
        RefreshIntegrationsList();

        // Merkezden lisans / kilit / public URL
        var code = FirmRegistry.NormalizeFirmCode(_firmCode.Text);
        if (code.Length >= 2)
            LoadMerkezIntoForm(code, quiet: true);
        else
            PreviewPublicApiUrl();
    }

    /// <summary>.env → MSSQL / API / Redis / Object alanlari (kurulum tekrar acilinca).</summary>
    private void LoadEnvIntoForm()
    {
        void SetIf(TextBox box, string key)
        {
            var v = TryReadEnvValue(key);
            if (!string.IsNullOrWhiteSpace(v))
                box.Text = v;
        }

        SetIf(_mssqlHost, "MSSQL_HOST");
        SetIf(_mssqlPort, "MSSQL_PORT");
        SetIf(_mssqlDb, "MSSQL_DATABASE");
        SetIf(_mssqlUser, "MSSQL_USER");
        // sifre: goster — kurulum makinesinde zaten var
        SetIf(_mssqlPass, "MSSQL_PASSWORD");
        SetIf(_driver, "MSSQL_DRIVER");
        SetIf(_apiPort, "API_PORT");
        SetIf(_firm, "DEFAULT_FIRM_NO");
        SetIf(_period, "DEFAULT_PERIOD");
        SetIf(_logoUser, "LOGO_REST_USERNAME");
        if (string.IsNullOrWhiteSpace(_logoUser.Text))
            SetIf(_logoUser, "LOGO_OBJECT_USERNAME");
        var logoPassEnv = TryReadEnvValue("LOGO_REST_PASSWORD")
                          ?? TryReadEnvValue("LOGO_OBJECT_PASSWORD");
        if (!string.IsNullOrEmpty(logoPassEnv))
            _logoPass.Text = logoPassEnv;
        var dllRaw = TryReadEnvValue("LOGO_OBJECT_DLL_PATH");
        if (!string.IsNullOrWhiteSpace(dllRaw))
            _dllPath.Text = EnvWriter.NormalizeWindowsPath(dllRaw);
        var exeRaw = TryReadEnvValue("LOGO_OBJECT_EXE_PATH");
        if (!string.IsNullOrWhiteSpace(exeRaw))
            _exePath.Text = EnvWriter.NormalizeWindowsPath(exeRaw);
        SetIf(_progId, "LOGO_OBJECT_PROGID");
        SetIf(_dokployWebhook, "DOKPLOY_WEBHOOK_URL");
        var ghTok = TryReadEnvValue("QUERIES_GITHUB_TOKEN");
        if (!string.IsNullOrWhiteSpace(ghTok))
        {
            _githubToken.Text = ghTok;
            _useGithubQueries.Checked = true;
            _githubToken.Enabled = true;
            _githubSyncOnStart.Enabled = true;
        }
        var syncStart = TryReadEnvValue("QUERIES_GITHUB_SYNC_ON_START");
        if (!string.IsNullOrWhiteSpace(syncStart))
            _githubSyncOnStart.Checked =
                syncStart.Equals("true", StringComparison.OrdinalIgnoreCase) || syncStart == "1";

        var redis = TryReadEnvValue("REDIS_URL");
        if (!string.IsNullOrWhiteSpace(redis))
        {
            _useRedis.Checked = true;
            _redisUrl.Text = redis;
            _redisUrl.Enabled = true;
        }
        var rabbit = TryReadEnvValue("RABBITMQ_URL");
        if (!string.IsNullOrWhiteSpace(rabbit))
        {
            _useRabbit.Checked = true;
            _rabbitUrl.Text = rabbit;
            _rabbitUrl.Enabled = true;
        }
        var objEn = TryReadEnvValue("LOGO_OBJECT_ENABLED");
        if (string.Equals(objEn, "true", StringComparison.OrdinalIgnoreCase))
            _objEnabled.Checked = true;
        var objWrite = TryReadEnvValue("LOGO_OBJECT_WRITE_ENABLED");
        if (string.Equals(objWrite, "true", StringComparison.OrdinalIgnoreCase))
            _objWriteEnabled.Checked = true;
        var objRead = TryReadEnvValue("LOGO_OBJECT_READ_VIA_OBJECT");
        if (string.Equals(objRead, "true", StringComparison.OrdinalIgnoreCase))
            _objReadViaObject.Checked = true;
        var idle = TryReadEnvValue("LOGO_OBJECT_IDLE_POLICY");
        if (!string.IsNullOrWhiteSpace(idle))
        {
            var idx = _objIdlePolicy.Items.IndexOf(idle.Trim().ToLowerInvariant());
            if (idx >= 0) _objIdlePolicy.SelectedIndex = idx;
        }
        SetNumericFromEnv(_objMaxConcurrent, "LOGO_OBJECT_MAX_CONCURRENT", 1, 8, 1);
        SetNumericFromEnv(_objSessionHours, "LOGO_OBJECT_SESSION_HOURS", 0, 72, 6);
        SetNumericFromEnv(_objMaxMemoryMb, "LOGO_OBJECT_MAX_MEMORY_MB", 0, 8192, 1024);
        SetNumericFromEnv(_objTimeoutSec, "LOGO_OBJECT_TIMEOUT_SEC", 10, 600, 120);
        SetNumericFromEnv(_dataSyncMinutes, "DATA_SYNC_INTERVAL_MINUTES", 0, 1440, 15);
        SetNumericFromEnv(_queryCacheTtlSec, "QUERY_CACHE_TTL_SEC", 0, 86400, 300);
        SetNumericFromEnv(_githubSyncMinutes, "QUERIES_GITHUB_SYNC_INTERVAL_MINUTES", 0, 1440, 0);
        SyncObjectWriteCheckbox();
        var pub = TryReadEnvValue("PUBLIC_API_URL")
                  ?? TryReadEnvValue("EXFIN_PUBLIC_API_URL")
                  ?? TryReadEnvValue("VITE_EXFIN_API_URL");
        if (!string.IsNullOrWhiteSpace(pub))
        {
            var u = pub.Trim().TrimEnd('/');
            _publicApiUrl.Text = u;
            // Once tunnel URL kayitliysa opt-in'i hatirla (yeniden Kaydet'te ayni yolu dene)
            if (u.Contains(".lanly.app", StringComparison.OrdinalIgnoreCase)
                || u.Contains("trycloudflare.com", StringComparison.OrdinalIgnoreCase))
                _cfTunnelExpose.Checked = true;
        }
    }

    /// <summary>Merkez tenant_registry → form (ad, lisans, max_users, public URL, kilit).</summary>
    private void LoadMerkezIntoForm(string firmCode, bool quiet)
    {
        try
        {
            _status.Text = quiet
                ? _status.Text
                : "Merkezden okunuyor...";
            Application.DoEvents();

            string? displayName = null;
            string? license = null;
            int? maxUsers = null;
            string? apiUrl = null;
            bool locked = false;
            int? logoFirm = null;
            int? logoPeriod = null;
            string? logoUser = null;
            string? logoDb = null;

            var rpc = MerkezTenantClient.TryFetchLicense(MerkezTenantClient.DefaultRestBase, firmCode);
            if (rpc is { Ok: true })
            {
                displayName = rpc.DisplayName;
                if (rpc.LicenseExpiry is not null)
                    license = rpc.LicenseExpiry.Value.ToString("yyyy-MM-dd");
                maxUsers = rpc.MaxUsers;
                apiUrl = rpc.ExfinApiUrl;
                locked = true;
            }

            var row = MerkezClient.GetTenantAsync(firmCode).GetAwaiter().GetResult();
            if (row is not null)
            {
                if (!string.IsNullOrWhiteSpace(row.DisplayName))
                    displayName = row.DisplayName;
                if (!string.IsNullOrWhiteSpace(row.LicenseExpiry))
                    license = row.LicenseExpiry.Length >= 10 ? row.LicenseExpiry[..10] : row.LicenseExpiry;
                if (row.MaxUsers is > 0)
                    maxUsers = row.MaxUsers;
                if (!string.IsNullOrWhiteSpace(row.ExfinApiUrl))
                    apiUrl = row.ExfinApiUrl;
                if (row.FirmLocked == true)
                    locked = true;
                logoFirm = row.LogoFirmNr;
                logoPeriod = row.LogoPeriodNr;
                if (!string.IsNullOrWhiteSpace(row.DefaultLogoUsername))
                    logoUser = row.DefaultLogoUsername;
                if (!string.IsNullOrWhiteSpace(row.LogoDb))
                    logoDb = row.LogoDb;
            }

            var secrets = MerkezClient.GetLogoSecretsAsync(firmCode).GetAwaiter().GetResult();
            string? logoPass = null;
            if (secrets is not null)
            {
                if (!string.IsNullOrWhiteSpace(secrets.LogoUsername))
                    logoUser = secrets.LogoUsername;
                if (!string.IsNullOrEmpty(secrets.LogoPassword))
                    logoPass = secrets.LogoPassword;
                if (secrets.LogoFirmNr is > 0)
                    logoFirm = secrets.LogoFirmNr;
                if (secrets.LogoPeriodNr is > 0)
                    logoPeriod = secrets.LogoPeriodNr;
                if (!string.IsNullOrWhiteSpace(secrets.LogoDb))
                    logoDb = secrets.LogoDb;
            }

            if (rpc is null && row is null)
            {
                if (!quiet)
                {
                    MessageBox.Show(
                        $"Merkezde '{firmCode}' bulunamadi.\nKaydet ile yeni kayit + lanly.app olusur.",
                        "Merkez",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Information);
                }
                PreviewPublicApiUrl();
                _lanlyHint.Text = "Merkezde kayit yok — Kaydet ile yazilir.";
                return;
            }

            if (!string.IsNullOrWhiteSpace(displayName))
                _firmName.Text = displayName;
            if (!string.IsNullOrWhiteSpace(license))
                _licenseExpiry.Text = license;
            if (maxUsers is > 0)
                _maxUsers.Text = maxUsers.Value.ToString();
            if (!string.IsNullOrWhiteSpace(apiUrl))
                _publicApiUrl.Text = apiUrl.Trim().TrimEnd('/');
            else
                PreviewPublicApiUrl();

            var overwriteLogo = !quiet;
            if (logoFirm is > 0 && (overwriteLogo || string.IsNullOrWhiteSpace(_firm.Text) || _firm.Text.Trim() is "001" or "1"))
                _firm.Text = logoFirm.Value.ToString("000");
            if (logoPeriod is > 0 && (overwriteLogo || string.IsNullOrWhiteSpace(_period.Text) || _period.Text.Trim() is "01" or "1"))
                _period.Text = logoPeriod.Value.ToString("00");
            if (!string.IsNullOrWhiteSpace(logoUser) && (overwriteLogo || string.IsNullOrWhiteSpace(_logoUser.Text)))
                _logoUser.Text = logoUser.Trim();
            if (!string.IsNullOrEmpty(logoPass) && (overwriteLogo || string.IsNullOrEmpty(_logoPass.Text)))
                _logoPass.Text = logoPass;
            if (!string.IsNullOrWhiteSpace(logoDb) && (overwriteLogo || string.IsNullOrWhiteSpace(_mssqlDb.Text)))
                _mssqlDb.Text = logoDb.Trim();

            if (locked || FirmRegistry.IsSetupCompleted())
                ApplyFirmIdentityLock(fromMerkez: true);

            _lanlyHint.Text = string.IsNullOrWhiteSpace(_publicApiUrl.Text)
                ? "Public API URL merkezden bekleniyor."
                : $"BI / Server Code baglantisi: {_publicApiUrl.Text}";
            _status.Text =
                $"Merkez OK · {firmCode}" +
                (maxUsers is > 0 ? $" · max_users={maxUsers}" : "") +
                (string.IsNullOrWhiteSpace(license) ? "" : $" · lisans={license}") +
                (string.IsNullOrWhiteSpace(_publicApiUrl.Text) ? "" : $"\nAPI: {_publicApiUrl.Text}");

            if (!quiet)
            {
                MessageBox.Show(
                    $"Merkezden yuklendi.\n\nFirma: {_firmName.Text} ({firmCode})\n" +
                    $"Lisans: {_licenseExpiry.Text}\nMax kullanici: {_maxUsers.Text}\n" +
                    $"API URL: {_publicApiUrl.Text}\n" +
                    $"Logo kullanici: {(string.IsNullOrWhiteSpace(_logoUser.Text) ? "(bos)" : _logoUser.Text)}\n" +
                    $"Logo sifre: {(string.IsNullOrEmpty(_logoPass.Text) ? "(merkezde yok / yerel)" : "merkezden alindi")}",
                    "Merkez",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            }
        }
        catch (Exception ex)
        {
            PreviewPublicApiUrl();
            _lanlyHint.Text = "Merkez okunamadi: " + TruncUi(ex.Message, 80);
            if (!quiet)
                MessageBox.Show("Merkez okuma: " + ex.Message, "Merkez", MessageBoxButtons.OK, MessageBoxIcon.Warning);
        }
    }

    private static string TruncUi(string? s, int max)
    {
        var t = (s ?? "").Replace('\r', ' ').Replace('\n', ' ').Trim();
        return t.Length <= max ? t : t[..max] + "...";
    }

    /// <summary>Logo servis hesabini merkeze yazar. Sifre UI/log'a dusmez.</summary>
    private void TryUpsertMerkezLogoSecrets(
        string firmCode,
        string logoUsername,
        string logoPassword,
        string firmNo,
        string period)
    {
        try
        {
            var (ok, detail) = MerkezClient.UpsertLogoSecretsAsync(
                    firmCode,
                    logoUsername,
                    logoPassword,
                    firmNo,
                    period,
                    _mssqlDb.Text.Trim())
                .GetAwaiter()
                .GetResult();
            if (!ok)
                _status.Text = "Merkez Logo kaydi: " + TruncUi(detail, 80);
        }
        catch (Exception ex)
        {
            _status.Text = "Merkez Logo kaydi: " + TruncUi(ex.Message, 80);
        }
    }

    private void ApplyFirmIdentityLock(bool fromMerkez)
    {
        _firmIdentityLocked = true;
        _firmName.ReadOnly = true;
        _firmCode.ReadOnly = true;
        _firmName.BackColor = UiTheme.Background;
        _firmCode.BackColor = UiTheme.Background;
        LockLicenseFields();
        _publicApiUrl.ReadOnly = true;
        _publicApiUrl.BackColor = UiTheme.Background;
        _firmLockHint.Text = fromMerkez
            ? "Firma adi/kodu kilitli (merkez). Lisans / max kullanici merkezden (degistirilemez)."
            : "Firma adi/kodu kilitli (yerel kayit). Ikinci kurulumda degistirilemez.";
        _firmLockHint.ForeColor = UiTheme.Accent;
    }

    /// <summary>Lisans bitiş + max_users yalnızca merkezden; Setup asla yazmaz.</summary>
    private void LockLicenseFields()
    {
        _licenseExpiry.ReadOnly = true;
        _maxUsers.ReadOnly = true;
        _licenseExpiry.TabStop = false;
        _maxUsers.TabStop = false;
        _licenseExpiry.BackColor = UiTheme.Background;
        _maxUsers.BackColor = UiTheme.Background;
        _licenseExpiry.Cursor = Cursors.Default;
        _maxUsers.Cursor = Cursors.Default;
    }

    private static string? TryReadEnvValue(string key)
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
                    return EnvWriter.Unquote(t[prefix.Length..]);
            }
        }
        catch
        {
            // ignore
        }
        return null;
    }

    private TabPage BuildFirmTab()
    {
        var page = new TabPage("1. Firma");
        UiTheme.StyleTabPage(page);
        var panel = new Panel { Dock = DockStyle.Fill, Padding = new Padding(8), AutoScroll = true, BackColor = UiTheme.Background };

        var group = UiTheme.CreateGroup("Firma kimligi");
        group.Location = new Point(8, 8);
        group.Size = new Size(700, 540);

        var y = 28;
        y = AddField(group, "Firma adi", _firmName, y, labelWidth: 120, fieldWidth: 520);
        y = AddField(group, "Firma kodu", _firmCode, y, labelWidth: 120, fieldWidth: 520);

        y = AddField(group, "Logo kullanici", _logoUser, y, labelWidth: 120, fieldWidth: 520);
        y = AddField(group, "Logo sifre", _logoPass, y, password: true, labelWidth: 120, fieldWidth: 520);
        y = AddField(group, "Lisans bitis", _licenseExpiry, y, labelWidth: 120, fieldWidth: 200);
        y = AddField(group, "Max kullanici", _maxUsers, y, labelWidth: 120, fieldWidth: 120);
        y = AddField(group, "Public API URL", _publicApiUrl, y, labelWidth: 120, fieldWidth: 520);

        _licenseExpiry.PlaceholderText = "merkezden (degistirilemez)";
        _maxUsers.PlaceholderText = "merkezden (degistirilemez)";
        _publicApiUrl.PlaceholderText = "https://{firma}.lanly.app (Kaydet ile olusur)";
        LockLicenseFields();

        _firmLockHint.Location = new Point(16, y + 4);
        _firmLockHint.Size = new Size(660, 22);
        UiTheme.StyleLabel(_firmLockHint, muted: true);
        _firmLockHint.Text = "Ilk kayitta merkeze + lanly.app yazilir; sonra ad/kod kilitlenir.";
        group.Controls.Add(_firmLockHint);

        _lanlyHint.Location = new Point(16, y + 28);
        _lanlyHint.Size = new Size(660, 22);
        UiTheme.StyleLabel(_lanlyHint, muted: true);
        _lanlyHint.Text = "Server Code = firma kodu · BI: insight.lanly.app";
        group.Controls.Add(_lanlyHint);

        // Merkezden yenile + Object ile kontrol — alanlarin altinda
        _btnRefreshMerkez.Text = "Merkezden yenile";
        _btnRefreshMerkez.Location = new Point(16, y + 56);
        _btnRefreshMerkez.Size = new Size(160, 32);
        UiTheme.StyleSecondaryButton(_btnRefreshMerkez);
        group.Controls.Add(_btnRefreshMerkez);

        _btnTestObject.Text = "Object ile kontrol";
        _btnTestObject.Location = new Point(188, y + 56);
        _btnTestObject.Size = new Size(168, 32);
        UiTheme.StyleSecondaryButton(_btnTestObject);
        _btnTestObject.Click += (_, _) => TestLogoObject();
        group.Controls.Add(_btnTestObject);

        var hint = UiTheme.CreateSectionHint(
            "Firma adi bir kez → RetailEX merkez tenant_registry (Server Code).\n" +
            "Public API: https://{kod}.lanly.app — Public IP yoksa sekme «4. API & servis» → Cloudflare Tunnel kutusu.\n" +
            "Lisans bitis / max kullanici yalnizca merkezden (Setup'ta degistirilemez).\n" +
            "Logo Object: kullanici+sifre gir → «Object ile kontrol» (COM Login). «Merkezden yenile» satiri ceker.",
            640);
        hint.Location = new Point(16, y + 96);
        hint.Size = new Size(660, 72);
        group.Controls.Add(hint);

        panel.Controls.Add(group);
        page.Controls.Add(panel);
        return page;
    }

    private TabPage BuildMssqlTab()
    {
        var page = new TabPage("2. Entegrasyonlar");
        UiTheme.StyleTabPage(page);
        var panel = new Panel { Dock = DockStyle.Fill, Padding = new Padding(8), AutoScroll = true, BackColor = UiTheme.Background };

        var group = UiTheme.CreateGroup("Veri baglantilari (tek Hub — birden fazla MSSQL DB)");
        group.Location = new Point(8, 8);
        group.Size = new Size(700, 520);

        _integrations.Location = new Point(16, 28);
        _integrations.Size = new Size(660, 280);
        _integrations.View = View.Details;
        _integrations.FullRowSelect = true;
        _integrations.MultiSelect = false;
        _integrations.HideSelection = false;
        _integrations.GridLines = true;
        _integrations.Columns.Add("Ad", 140);
        _integrations.Columns.Add("Kod", 90);
        _integrations.Columns.Add("Tip", 90);
        _integrations.Columns.Add("Veritabani", 120);
        _integrations.Columns.Add("Sunucu", 110);
        _integrations.Columns.Add("Test", 70);
        _integrations.DoubleClick += (_, _) => EditSelectedIntegration();
        group.Controls.Add(_integrations);

        var btnAdd = new Button { Text = "Ekle", Width = 88, Location = new Point(16, 320) };
        UiTheme.StylePrimaryButton(btnAdd);
        btnAdd.Click += (_, _) => AddIntegration();
        group.Controls.Add(btnAdd);

        var btnEdit = new Button { Text = "Duzenle", Width = 88, Location = new Point(112, 320) };
        UiTheme.StyleSecondaryButton(btnEdit);
        btnEdit.Click += (_, _) => EditSelectedIntegration();
        group.Controls.Add(btnEdit);

        var btnDel = new Button { Text = "Sil", Width = 72, Location = new Point(208, 320) };
        UiTheme.StyleSecondaryButton(btnDel);
        btnDel.Click += (_, _) => DeleteSelectedIntegration();
        group.Controls.Add(btnDel);

        var btnTestOne = new Button { Text = "Test", Width = 72, Location = new Point(288, 320) };
        UiTheme.StyleSecondaryButton(btnTestOne);
        btnTestOne.Click += (_, _) => TestSelectedIntegration();
        group.Controls.Add(btnTestOne);

        var btnDefault = new Button { Text = "Varsayilan yap", Width = 120, Location = new Point(368, 320) };
        UiTheme.StyleSecondaryButton(btnDefault);
        btnDefault.Click += (_, _) => SetSelectedAsDefault();
        group.Controls.Add(btnDefault);

        // Gizli alanlar — varsayilan baglantidan SyncDefaultFieldsToMssqlBoxes
        _mssqlHost.Visible = false;
        _mssqlPort.Visible = false;
        _mssqlDb.Visible = false;
        _mssqlUser.Visible = false;
        _mssqlPass.Visible = false;
        _driver.Visible = false;
        group.Controls.Add(_mssqlHost);
        group.Controls.Add(_mssqlPort);
        group.Controls.Add(_mssqlDb);
        group.Controls.Add(_mssqlUser);
        group.Controls.Add(_mssqlPass);
        group.Controls.Add(_driver);

        _integrationsHint.Location = new Point(16, 368);
        _integrationsHint.Size = new Size(660, 100);
        _integrationsHint.Text =
            "SQL ayni makinede: 127.0.0.1. SQL uzak sunucuda: DB IP (ornek 192.168.0.221) + 1433.\n" +
            "ODBC surucusu DB'de degil, bu API sunucusunda olmali; kurulum Driver 18'i buraya kurar.\n" +
            "Farkli SQL host = iki satir; her biri ayri tenant_code (login dataset).\n" +
            "Varsayilan → .env MSSQL_* ve servis baslangic baglantisi.\n" +
            "ADMIN / 142536 bos birakilirsa her baglantiya yazilir.\n" +
            "Baska Hub (farkli API sunucu): ayri Setup veya api_base_url / Server Code.";
        UiTheme.StyleLabel(_integrationsHint, muted: true);
        group.Controls.Add(_integrationsHint);

        panel.Controls.Add(group);
        page.Controls.Add(panel);
        return page;
    }

    private void RefreshIntegrationsList()
    {
        _integrations.BeginUpdate();
        _integrations.Items.Clear();
        foreach (var c in _connections.OrderBy(x => x.Name, StringComparer.OrdinalIgnoreCase))
        {
            var item = new ListViewItem(c.Name);
            item.SubItems.Add(c.TenantCode);
            item.SubItems.Add(string.IsNullOrWhiteSpace(c.IntegrationType) ? "TigerWings" : c.IntegrationType);
            item.SubItems.Add(c.MssqlDatabase);
            item.SubItems.Add(c.MssqlHost);
            var test = c.LastTestStatus == "ok" ? "OK" : (c.LastTestStatus ?? "—");
            if (c.IsDefault) test += " ★";
            item.SubItems.Add(test);
            item.Tag = c;
            _integrations.Items.Add(item);
        }
        _integrations.EndUpdate();
        SyncDefaultFieldsToMssqlBoxes();
    }

    /// <summary>Veri guncelle sonrasi diskteki last_test alanlarini listeye yansit.</summary>
    private void ReloadConnectionTestStatus()
    {
        var disk = FirmRegistry.ListLocalConnections();
        foreach (var mem in _connections)
        {
            var row = disk.FirstOrDefault(c =>
                string.Equals(c.Id, mem.Id, StringComparison.OrdinalIgnoreCase));
            if (row is null) continue;
            mem.LastTestAt = row.LastTestAt;
            mem.LastTestStatus = row.LastTestStatus;
        }
        foreach (ListViewItem item in _integrations.Items)
        {
            if (item.Tag is not LocalConnection c) continue;
            var test = c.LastTestStatus == "ok" ? "OK" : (c.LastTestStatus ?? "—");
            if (c.IsDefault) test += " ★";
            if (item.SubItems.Count > 5)
                item.SubItems[5].Text = test;
        }
    }

    private void SyncDefaultFieldsToMssqlBoxes()
    {
        var d = _connections.FirstOrDefault(c => c.IsDefault)
                ?? _connections.FirstOrDefault();
        if (d is null) return;
        _mssqlHost.Text = d.MssqlHost;
        _mssqlPort.Text = d.MssqlPort.ToString();
        _mssqlDb.Text = d.MssqlDatabase;
        _mssqlUser.Text = d.MssqlUser;
        _mssqlPass.Text = d.MssqlPassword;
        _driver.Text = OdbcSupport.ResolveDriver(d.MssqlDriver);
        if (!string.IsNullOrWhiteSpace(d.FirmNo)) _firm.Text = d.FirmNo;
        if (!string.IsNullOrWhiteSpace(d.Period)) _period.Text = d.Period;
    }

    private LocalConnection? SelectedConnection()
    {
        if (_integrations.SelectedItems.Count == 0) return null;
        return _integrations.SelectedItems[0].Tag as LocalConnection;
    }

    private void AddIntegration()
    {
        var seed = new LocalConnection
        {
            MssqlHost = _mssqlHost.Text.Trim(),
            MssqlPort = int.TryParse(_mssqlPort.Text, out var p) ? p : 1433,
            MssqlUser = string.IsNullOrWhiteSpace(_mssqlUser.Text) ? "sa" : _mssqlUser.Text.Trim(),
            MssqlDriver = OdbcSupport.ResolveDriver(_driver.Text),
            FirmNo = string.IsNullOrWhiteSpace(_firm.Text) ? "001" : _firm.Text.Trim(),
            Period = string.IsNullOrWhiteSpace(_period.Text) ? "01" : _period.Text.Trim(),
            LogoUsername = string.IsNullOrWhiteSpace(_logoUser.Text)
                ? DefaultLoginCredentials.LogoUsername
                : _logoUser.Text.Trim(),
            LogoPassword = string.IsNullOrEmpty(_logoPass.Text)
                ? DefaultLoginCredentials.LogoPassword
                : _logoPass.Text,
            IsDefault = _connections.Count == 0,
        };
        // Ilk dataset: hub firma kodunu oner
        if (_connections.Count == 0)
        {
            var hub = FirmRegistry.NormalizeFirmCode(_firmCode.Text);
            if (hub.Length >= 2)
            {
                seed.TenantCode = hub;
                seed.Name = string.IsNullOrWhiteSpace(_firmName.Text) ? hub : _firmName.Text.Trim();
            }
        }

        using var dlg = new ConnectionEditForm(seed);
        if (dlg.ShowDialog(this) != DialogResult.OK || dlg.Result is null) return;
        UpsertConnectionInMemory(dlg.Result);
        RefreshIntegrationsList();
    }

    private void EditSelectedIntegration()
    {
        var cur = SelectedConnection();
        if (cur is null)
        {
            MessageBox.Show("Once bir satir secin.", "Entegrasyonlar", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        using var dlg = new ConnectionEditForm(cur);
        if (dlg.ShowDialog(this) != DialogResult.OK || dlg.Result is null) return;
        UpsertConnectionInMemory(dlg.Result);
        RefreshIntegrationsList();
    }

    private void DeleteSelectedIntegration()
    {
        var cur = SelectedConnection();
        if (cur is null) return;
        if (MessageBox.Show(
                $"'{cur.Name}' silinsin mi?",
                "Sil",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Question) != DialogResult.Yes)
            return;
        _connections.RemoveAll(c => string.Equals(c.Id, cur.Id, StringComparison.OrdinalIgnoreCase));
        if (_connections.Count > 0 && !_connections.Any(c => c.IsDefault))
            _connections[0].IsDefault = true;
        RefreshIntegrationsList();
    }

    private void TestSelectedIntegration()
    {
        var cur = SelectedConnection();
        if (cur is null)
        {
            MessageBox.Show("Once bir satir secin.", "Test", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        Cursor = Cursors.WaitCursor;
        try
        {
            var (ok, msg) = ServiceHelper.TestMssql(
                cur.MssqlHost, cur.MssqlPort, cur.MssqlDatabase, cur.MssqlUser, cur.MssqlPassword, cur.MssqlDriver);
            cur.LastTestAt = DateTimeOffset.UtcNow.ToString("O");
            cur.LastTestStatus = ok ? "ok" : "fail";
            RefreshIntegrationsList();
            _status.Text = TruncUi(msg, 120);
            MessageBox.Show(msg, ok ? "Test OK" : "Test basarisiz", MessageBoxButtons.OK,
                ok ? MessageBoxIcon.Information : MessageBoxIcon.Warning);
        }
        finally
        {
            Cursor = Cursors.Default;
        }
    }

    private void SetSelectedAsDefault()
    {
        var cur = SelectedConnection();
        if (cur is null) return;
        foreach (var c in _connections)
            c.IsDefault = string.Equals(c.Id, cur.Id, StringComparison.OrdinalIgnoreCase);
        RefreshIntegrationsList();
    }

    private void UpsertConnectionInMemory(LocalConnection c)
    {
        var idx = _connections.FindIndex(x =>
            string.Equals(x.Id, c.Id, StringComparison.OrdinalIgnoreCase));
        if (idx < 0)
        {
            // Ayni tenant_code varsa guncelle
            idx = _connections.FindIndex(x =>
                string.Equals(x.TenantCode, c.TenantCode, StringComparison.OrdinalIgnoreCase));
        }
        if (c.IsDefault)
        {
            foreach (var x in _connections)
                x.IsDefault = false;
        }
        if (idx >= 0)
            _connections[idx] = c;
        else
            _connections.Add(c);
        if (_connections.Count > 0 && !_connections.Any(x => x.IsDefault))
            _connections[0].IsDefault = true;
    }

    private TabPage BuildObjectTab()
    {
        var page = new TabPage("3. Object");
        UiTheme.StyleTabPage(page);
        var panel = new Panel { Dock = DockStyle.Fill, Padding = new Padding(8), AutoScroll = true, BackColor = UiTheme.Background };

        var policyBanner = new Panel
        {
            Location = new Point(8, 8),
            Size = new Size(700, 44),
            BackColor = UiTheme.AccentSoft,
        };
        var policy = new Label
        {
            Text = "Okuma: MSSQL (varsayilan)   ·   Yazma: Object (opsiyonel)   ·   Object ile okuma: onerilmez",
            Location = new Point(14, 12),
            AutoSize = false,
            Size = new Size(670, 22),
            Font = new Font("Segoe UI Semibold", 9F, FontStyle.Bold),
            ForeColor = UiTheme.Accent,
            BackColor = Color.Transparent,
        };
        policyBanner.Controls.Add(policy);
        panel.Controls.Add(policyBanner);

        var opts = UiTheme.CreateGroup("Object secenekleri");
        opts.Location = new Point(8, 60);
        opts.Size = new Size(700, 320);

        _objEnabled.Text = "Logo Object etkin (opsiyonel — okuma havuzu yine MSSQL)";
        _objEnabled.Location = new Point(16, 28);
        _objEnabled.AutoSize = true;
        UiTheme.StyleCheckBox(_objEnabled);
        _objEnabled.CheckedChanged += (_, _) =>
        {
            SyncObjectWriteCheckbox();
            SyncLogoCredentialsHint();
        };
        opts.Controls.Add(_objEnabled);

        _objWriteEnabled.Text = "WRITE_ENABLED — Yazma: Object (belge / write-from-query; MSSQL DML acilmaz)";
        _objWriteEnabled.Location = new Point(36, 56);
        _objWriteEnabled.AutoSize = true;
        _objWriteEnabled.Enabled = false;
        _objWriteEnabled.Checked = false;
        UiTheme.StyleCheckBox(_objWriteEnabled);
        opts.Controls.Add(_objWriteEnabled);

        _objReadViaObject.Text = "READ_VIA_OBJECT — Object ile okuma (onerilmez; get_table / COM)";
        _objReadViaObject.Location = new Point(36, 84);
        _objReadViaObject.AutoSize = true;
        _objReadViaObject.Enabled = false;
        _objReadViaObject.Checked = false;
        UiTheme.StyleCheckBox(_objReadViaObject);
        opts.Controls.Add(_objReadViaObject);

        var idleLbl = new Label
        {
            Text = "IDLE_POLICY",
            Location = new Point(16, 122),
            AutoSize = true,
        };
        UiTheme.StyleLabel(idleLbl, muted: true);
        opts.Controls.Add(idleLbl);

        _objIdlePolicy.DropDownStyle = ComboBoxStyle.DropDownList;
        _objIdlePolicy.Items.AddRange(new object[] { "serialize", "reject", "queue" });
        _objIdlePolicy.SelectedIndex = 0;
        _objIdlePolicy.Location = new Point(120, 118);
        _objIdlePolicy.Width = 140;
        _objIdlePolicy.Enabled = false;
        UiTheme.StyleComboBox(_objIdlePolicy);
        opts.Controls.Add(_objIdlePolicy);

        var idleHint = new Label
        {
            Text = "serialize = tek yazma · queue = RabbitMQ (opsiyonel)",
            Location = new Point(270, 122),
            AutoSize = true,
        };
        UiTheme.StyleLabel(idleHint, muted: true);
        opts.Controls.Add(idleHint);

        var maxLbl = new Label
        {
            Text = "MAX_CONCURRENT",
            Location = new Point(16, 158),
            AutoSize = true,
        };
        UiTheme.StyleLabel(maxLbl, muted: true);
        opts.Controls.Add(maxLbl);

        _objMaxConcurrent.Minimum = 1;
        _objMaxConcurrent.Maximum = 8;
        _objMaxConcurrent.Value = 1;
        _objMaxConcurrent.Location = new Point(150, 154);
        _objMaxConcurrent.Width = 64;
        _objMaxConcurrent.Enabled = false;
        UiTheme.StyleNumeric(_objMaxConcurrent);
        opts.Controls.Add(_objMaxConcurrent);

        AddNumericRow(opts, "Oturum suresi (saat)", _objSessionHours, 188, 0, 72, 6,
            "0 = sureyle kapatma. Sure dolunca is bitince Logout, sonra yeniden Login.");
        AddNumericRow(opts, "Bellek esigi (MB)", _objMaxMemoryMb, 220, 0, 8192, 1024,
            "LObjects bu boyutu gecerse is bitince Logout, sonra yeniden Login. 0 = kapali.");
        AddNumericRow(opts, "Islem timeout (sn)", _objTimeoutSec, 252, 10, 600, 120,
            "Tek Object cagrisi zaman asimi.");
        _objSessionHours.Enabled = false;
        _objMaxMemoryMb.Enabled = false;
        _objTimeoutSec.Enabled = false;

        panel.Controls.Add(opts);

        var paths = UiTheme.CreateGroup("DLL / EXE yolu");
        paths.Location = new Point(8, 392);
        paths.Size = new Size(700, 300);

        var y = 28;
        y = AddPathField(paths, "DLL yolu", _dllPath, y, "DLL|*.dll|Tum|*.*", "Logo Object DLL secin");
        y = AddPathField(paths, "EXE yolu", _exePath, y, "EXE|*.exe|Tum|*.*", "Logo Object EXE secin");
        y = AddField(paths, "ProgID", _progId, y);

        _btnRegisterDll.Text = "DLL'i kaydet (regsvr32)";
        _btnRegisterDll.Location = new Point(134, y);
        _btnRegisterDll.Size = new Size(200, 32);
        UiTheme.StyleSecondaryButton(_btnRegisterDll);
        _btnRegisterDll.Click += (_, _) => RegisterObjectDll();
        paths.Controls.Add(_btnRegisterDll);

        _btnTestObjectTab.Text = "Object ile kontrol (Login)";
        _btnTestObjectTab.Location = new Point(344, y);
        _btnTestObjectTab.Size = new Size(200, 32);
        UiTheme.StylePrimaryButton(_btnTestObjectTab);
        _btnTestObjectTab.Click += (_, _) => TestLogoObject();
        paths.Controls.Add(_btnTestObjectTab);
        y += 40;

        _btnObjectLogs.Text = "Object loglarini goster";
        _btnObjectLogs.Location = new Point(134, y);
        _btnObjectLogs.Size = new Size(200, 32);
        UiTheme.StyleSecondaryButton(_btnObjectLogs);
        _btnObjectLogs.Click += (_, _) =>
        {
            using var f = new ObjectLogForm();
            f.ShowDialog(this);
        };
        paths.Controls.Add(_btnObjectLogs);
        y += 40;

        var hint = UiTheme.CreateSectionHint(
            "80040154 / CLSID sifir → COM kayit yok. Yonetici → DLL kaydet (regsvr32 + LOBJECTS.exe).\n" +
            "ProgID: UnityObjects.UnityApplication. Okuma = MSSQL; yazma = Object opt-in.",
            660);
        hint.Location = new Point(16, y + 4);
        hint.Size = new Size(660, 40);
        paths.Controls.Add(hint);

        panel.Controls.Add(paths);
        page.Controls.Add(panel);
        return page;
    }

    private void SyncObjectWriteCheckbox()
    {
        var on = _objEnabled.Checked;
        _objWriteEnabled.Enabled = on;
        _objReadViaObject.Enabled = on;
        _objIdlePolicy.Enabled = on;
        _objMaxConcurrent.Enabled = on;
        _objSessionHours.Enabled = on;
        _objMaxMemoryMb.Enabled = on;
        _objTimeoutSec.Enabled = on;
        if (!on)
        {
            _objWriteEnabled.Checked = false;
            _objReadViaObject.Checked = false;
        }
    }

    private void SyncLogoCredentialsHint()
    {
        if (_objEnabled.Checked)
        {
            _logoUser.PlaceholderText = "Zorunlu (Logo Object)";
            _logoPass.PlaceholderText = "Zorunlu (Logo Object)";
        }
        else
        {
            _logoUser.PlaceholderText = $"bos = {DefaultLoginCredentials.LogoUsername}";
            _logoPass.PlaceholderText = "bos = varsayilan auth";
        }
    }

    private TabPage BuildApiTab()
    {
        var page = new TabPage("4. API & servis");
        UiTheme.StyleTabPage(page);
        var panel = new Panel { Dock = DockStyle.Fill, Padding = new Padding(8), AutoScroll = true, BackColor = UiTheme.Background };

        var ports = UiTheme.CreateGroup("API port ve Logo varsayilanlari");
        ports.Location = new Point(8, 8);
        ports.Size = new Size(700, 160);

        var y = 28;
        y = AddField(ports, "API port", _apiPort, y);
        y = AddField(ports, "Logo firma no", _firm, y);
        y = AddField(ports, "Donem", _period, y);
        panel.Controls.Add(ports);

        // Cloudflare Tunnel — ayrı grup (opt-in; web'de yok, yalnızca Setup)
        var cf = UiTheme.CreateGroup("Cloudflare Tunnel (Public IP yok)");
        cf.Location = new Point(8, 180);
        cf.Size = new Size(700, 148);
        cf.BackColor = UiTheme.AccentSoft;

        _cfTunnelExpose.Text =
            "Public IP yok — Cloudflare Tunnel ile API'yi dışa aç";
        _cfTunnelExpose.Location = new Point(16, 28);
        _cfTunnelExpose.AutoSize = false;
        _cfTunnelExpose.Size = new Size(660, 28);
        _cfTunnelExpose.Checked = true; // sabit IP yok — varsayilan lanly.app tüneli
        UiTheme.StyleCheckBox(_cfTunnelExpose);
        _cfTunnelExpose.Font = new Font("Segoe UI Semibold", 9.5F, FontStyle.Bold);
        _cfTunnelExpose.BackColor = UiTheme.AccentSoft;
        cf.Controls.Add(_cfTunnelExpose);

        var tipUrl = ServiceHelper.FormatClientApiUrl(8000, _firmCode?.Text);
        var cfBin = CloudflareTunnelHelper.FindCloudflared();
        var tip = UiTheme.CreateSectionHint(
            "Kaydet: bu API sunucusunda cloudflared çalışır; sabit IP gerekmez.\n" +
            $"https://{{kod}}.lanly.app → 127.0.0.1:8000. BI: {tipUrl}\n" +
            (cfBin is null
                ? "cloudflared.exe kurulumda paketlenir veya Kaydet sırasında indirilir."
                : $"cloudflared hazır: {cfBin}"),
            660);
        tip.Location = new Point(16, 62);
        tip.Size = new Size(660, 72);
        tip.BackColor = UiTheme.AccentSoft;
        cf.Controls.Add(tip);
        panel.Controls.Add(cf);

        var svc = UiTheme.CreateGroup("Servis ve erisim");
        svc.Location = new Point(8, 340);
        svc.Size = new Size(700, 140);

        _installSvc.Text = "Windows Service kur (EXFIN API / LocalSystem)";
        _installSvc.Location = new Point(16, 32);
        _installSvc.AutoSize = true;
        UiTheme.StyleCheckBox(_installSvc);
        svc.Controls.Add(_installSvc);

        _authRequired.Text = "AUTH_REQUIRED — login zorunlu";
        _authRequired.Location = new Point(16, 64);
        _authRequired.AutoSize = true;
        UiTheme.StyleCheckBox(_authRequired);
        svc.Controls.Add(_authRequired);

        _openFirewall.Text = "Windows Firewall — tum portlar + RDP + API (onerilir)";
        _openFirewall.Location = new Point(16, 96);
        _openFirewall.AutoSize = true;
        UiTheme.StyleCheckBox(_openFirewall);
        svc.Controls.Add(_openFirewall);

        panel.Controls.Add(svc);
        page.Controls.Add(panel);
        return page;
    }

    private TabPage BuildOptionalTab()
    {
        var page = new TabPage("5. Redis / RQ");
        UiTheme.StyleTabPage(page);
        var panel = new Panel { Dock = DockStyle.Fill, Padding = new Padding(8), AutoScroll = true, BackColor = UiTheme.Background };

        var redis = UiTheme.CreateGroup("Redis (opsiyonel — sorgu onbellegi)");
        redis.Location = new Point(8, 8);
        redis.Size = new Size(700, 120);

        _useRedis.Text = "Redis kullan (REDIS_URL — bos = bellek TTL)";
        _useRedis.Location = new Point(16, 28);
        _useRedis.AutoSize = true;
        UiTheme.StyleCheckBox(_useRedis);
        redis.Controls.Add(_useRedis);
        AddField(redis, "REDIS_URL", _redisUrl, 56, labelWidth: 110, fieldWidth: 520);
        panel.Controls.Add(redis);

        var rabbit = UiTheme.CreateGroup("RabbitMQ (opsiyonel — agir rapor job)");
        rabbit.Location = new Point(8, 140);
        rabbit.Size = new Size(700, 120);

        _useRabbit.Text = "RabbitMQ kullan (RABBITMQ_URL + ExfinApiWorker)";
        _useRabbit.Location = new Point(16, 28);
        _useRabbit.AutoSize = true;
        UiTheme.StyleCheckBox(_useRabbit);
        rabbit.Controls.Add(_useRabbit);
        AddField(rabbit, "RABBITMQ_URL", _rabbitUrl, 56, labelWidth: 120, fieldWidth: 510);
        panel.Controls.Add(rabbit);

        var deploy = UiTheme.CreateGroup("Dokploy (uzak query pool)");
        deploy.Location = new Point(8, 272);
        deploy.Size = new Size(700, 120);

        _triggerDokploy.Text = "Deploy sonrasi havuz guncelle (Dokploy webhook — Hostinger SSH yok)";
        _triggerDokploy.Location = new Point(16, 28);
        _triggerDokploy.AutoSize = true;
        UiTheme.StyleCheckBox(_triggerDokploy);
        deploy.Controls.Add(_triggerDokploy);
        AddField(deploy, "DOKPLOY_WEBHOOK", _dokployWebhook, 56, labelWidth: 140, fieldWidth: 490);
        panel.Controls.Add(deploy);

        var gh = UiTheme.CreateGroup("GitHub SQL raporlari (private OK — token gizli)");
        gh.Location = new Point(8, 404);
        gh.Size = new Size(700, 200);

        _useGithubQueries.Text = "GitHub'dan pool_*.yaml cek (yeni raporlar)";
        _useGithubQueries.Location = new Point(16, 28);
        _useGithubQueries.AutoSize = true;
        UiTheme.StyleCheckBox(_useGithubQueries);
        gh.Controls.Add(_useGithubQueries);

        var yGh = AddField(gh, "PAT token", _githubToken, 56, password: true, labelWidth: 110, fieldWidth: 520);
        _githubSyncOnStart.Text = "Servis acilisinda otomatik senkron (QUERIES_GITHUB_SYNC_ON_START)";
        _githubSyncOnStart.Location = new Point(16, yGh + 4);
        _githubSyncOnStart.AutoSize = true;
        UiTheme.StyleCheckBox(_githubSyncOnStart);
        gh.Controls.Add(_githubSyncOnStart);

        var ghHint = UiTheme.CreateSectionHint(
            "Fine-grained PAT: Contents Read — Exfininsight / services/exfin-api/config/queries.\n" +
            "Token UI/log'da gosterilmez. Repo private olsa da Contents API ile ceker.\n" +
            "Elle: POST /api/v1/queries/pool/sync-github",
            660);
        ghHint.Location = new Point(16, yGh + 36);
        ghHint.Size = new Size(660, 56);
        gh.Controls.Add(ghHint);

        panel.Controls.Add(gh);

        var sync = UiTheme.CreateGroup("Veri senkron sureleri");
        sync.Location = new Point(8, 616);
        sync.Size = new Size(700, 150);
        AddNumericRow(sync, "B2B katalog (dk)", _dataSyncMinutes, 28, 0, 1440, 15,
            "0 = yalnizca elle. B2B bu aralikla Exfin'den ceker.");
        AddNumericRow(sync, "Sorgu cache TTL (sn)", _queryCacheTtlSec, 64, 0, 86400, 300,
            "MSSQL sorgu onbellegi.");
        AddNumericRow(sync, "GitHub havuz (dk)", _githubSyncMinutes, 100, 0, 1440, 0,
            "0 = yalnizca acilis / elle senkron.");
        panel.Controls.Add(sync);

        page.Controls.Add(panel);
        return page;
    }

    private TabPage BuildHostTab()
    {
        var page = new TabPage("6. Sunucu");
        UiTheme.StyleTabPage(page);
        var panel = new Panel
        {
            Dock = DockStyle.Fill,
            Padding = new Padding(8),
            AutoScroll = true,
            BackColor = UiTheme.Background,
        };

        var g = UiTheme.CreateGroup("Windows host yonetimi");
        g.Location = new Point(8, 8);
        g.Size = new Size(700, 280);

        var hint = UiTheme.CreateSectionHint(
            "Oturum listesi, kullanici atma / sign-out, servis restart,\n" +
            "sunucu yeniden baslatma, yerel sifre, programlar ve performans.\n" +
            "API servisi ayakta olmali. Admin JWT (Logo ADMIN) veya .env API_KEY gerekir.\n" +
            "AUTH_REQUIRED kapali olsa bile bu uclar kimlik ister. Oturum 0 korunur.",
            660);
        hint.Location = new Point(16, 32);
        hint.Size = new Size(660, 88);

        var btnOpen = new Button
        {
            Text = "Sunucu yonetimini ac",
            Width = 200,
            Location = new Point(16, 132),
        };
        UiTheme.StylePrimaryButton(btnOpen);
        btnOpen.Click += (_, _) =>
        {
            using var f = new HostAdminForm();
            f.ShowDialog(this);
        };

        var note = UiTheme.CreateSectionHint(
            "Yikici islemler (sunucu/servis restart, oturum kapat, sifre, baglanti kes) onay ister.\n" +
            "Servis LocalSystem ise Windows haklari yeterlidir.",
            660);
        note.Location = new Point(16, 180);
        note.Size = new Size(660, 48);

        g.Controls.Add(hint);
        g.Controls.Add(btnOpen);
        g.Controls.Add(note);
        panel.Controls.Add(g);
        page.Controls.Add(panel);
        return page;
    }

    private static int AddField(
        Control parent,
        string label,
        TextBox box,
        int y,
        bool password = false,
        int labelWidth = 110,
        int fieldWidth = 520)
    {
        var lbl = new Label
        {
            Text = label,
            Location = new Point(16, y + 5),
            Size = new Size(labelWidth, 22),
        };
        UiTheme.StyleLabel(lbl, muted: true);
        box.Location = new Point(16 + labelWidth + 8, y);
        box.Width = fieldWidth;
        if (password) box.UseSystemPasswordChar = true;
        UiTheme.StyleTextBox(box);
        parent.Controls.Add(lbl);
        parent.Controls.Add(box);
        return y + 40;
    }

    private static void AddNumericRow(
        Control parent,
        string label,
        NumericUpDown box,
        int y,
        decimal min,
        decimal max,
        decimal value,
        string hint)
    {
        var lbl = new Label
        {
            Text = label,
            Location = new Point(16, y + 4),
            AutoSize = true,
        };
        UiTheme.StyleLabel(lbl, muted: true);
        parent.Controls.Add(lbl);

        SetNumericRange(box, min, max, value);
        box.Location = new Point(180, y);
        box.Width = 80;
        UiTheme.StyleNumeric(box);
        parent.Controls.Add(box);

        var hintLbl = new Label
        {
            Text = hint,
            Location = new Point(270, y + 4),
            AutoSize = true,
        };
        UiTheme.StyleLabel(hintLbl, muted: true);
        parent.Controls.Add(hintLbl);
    }

    private static void SetNumericFromEnv(
        NumericUpDown box,
        string key,
        decimal min,
        decimal max,
        decimal fallback)
    {
        var raw = TryReadEnvValue(key);
        decimal n = fallback;
        if (!string.IsNullOrWhiteSpace(raw) && decimal.TryParse(raw.Trim(), out var parsed))
            n = parsed;
        SetNumericRange(box, min, max, n);
    }

    private static void SetNumericRange(NumericUpDown box, decimal min, decimal max, decimal value)
    {
        if (max < min) max = min;
        var n = value;
        if (n < min) n = min;
        if (n > max) n = max;
        // Minimum'u once dusur: Value eski Maximum/Minimum disinda kalmamali
        box.Minimum = 0;
        box.Maximum = Math.Max(max, box.Maximum);
        box.Value = n;
        box.Minimum = min;
        box.Maximum = max;
        box.Value = n;
    }

    private static int AddPathField(Control parent, string label, TextBox box, int y, string filter, string title)
    {
        var lbl = new Label
        {
            Text = label,
            Location = new Point(16, y + 5),
            Size = new Size(110, 22),
        };
        UiTheme.StyleLabel(lbl, muted: true);
        box.Location = new Point(134, y);
        box.Width = 430;
        UiTheme.StyleTextBox(box);

        var browse = new Button { Text = "Gozat…", Location = new Point(574, y), Width = 86, Height = 28 };
        UiTheme.StyleSecondaryButton(browse);
        browse.Height = 28;
        browse.Click += (_, _) =>
        {
            using var dlg = new OpenFileDialog { Title = title, Filter = filter };
            if (dlg.ShowDialog() == DialogResult.OK)
                box.Text = EnvWriter.NormalizeWindowsPath(dlg.FileName);
        };
        box.Leave += (_, _) =>
        {
            var n = EnvWriter.NormalizeWindowsPath(box.Text);
            if (!string.Equals(n, box.Text, StringComparison.Ordinal))
                box.Text = n;
        };

        parent.Controls.Add(lbl);
        parent.Controls.Add(box);
        parent.Controls.Add(browse);
        return y + 40;
    }

    private void TestMssql()
    {
        SyncDefaultFieldsToMssqlBoxes();
        var cur = SelectedConnection()
                  ?? _connections.FirstOrDefault(c => c.IsDefault)
                  ?? _connections.FirstOrDefault();
        if (cur is not null)
        {
            var (okOne, msgOne) = ServiceHelper.TestMssql(
                cur.MssqlHost, cur.MssqlPort, cur.MssqlDatabase, cur.MssqlUser, cur.MssqlPassword, cur.MssqlDriver);
            cur.LastTestAt = DateTimeOffset.UtcNow.ToString("O");
            cur.LastTestStatus = okOne ? "ok" : "fail";
            RefreshIntegrationsList();
            _status.Text = msgOne;
            MessageBox.Show(msgOne, okOne ? "MSSQL OK" : "MSSQL", MessageBoxButtons.OK,
                okOne ? MessageBoxIcon.Information : MessageBoxIcon.Warning);
            return;
        }
        if (!int.TryParse(_mssqlPort.Text.Trim(), out var port)) port = 1433;
        var (ok, msg) = ServiceHelper.TestMssql(
            _mssqlHost.Text.Trim(),
            port,
            _mssqlDb.Text.Trim(),
            _mssqlUser.Text.Trim(),
            _mssqlPass.Text,
            _driver.Text.Trim());
        _status.Text = msg;
        MessageBox.Show(msg, "MSSQL test", MessageBoxButtons.OK,
            ok ? MessageBoxIcon.Information : MessageBoxIcon.Warning);
    }

    private void RegisterObjectDll()
    {
        var dll = EnvWriter.NormalizeWindowsPath(_dllPath.Text);
        _dllPath.Text = dll;
        if (string.IsNullOrWhiteSpace(dll))
        {
            MessageBox.Show(
                "Once DLL yolu secin (ornek: C:\\LOGO\\TIGERWINGS\\LOBJECTS.dll).",
                "COM kayit",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning);
            return;
        }

        _status.Text = "regsvr32 ile COM kayit deneniyor...";
        Application.DoEvents();
        Cursor = Cursors.WaitCursor;
        try
        {
            var (ok, msg) = ServiceHelper.RegisterObjectDll(dll);
            ServiceHelper.AppendLogoObjectLog(
                ok, msg, op: "setup_regsvr32", progId: _progId.Text.Trim());
            if (ok)
            {
                var found = ServiceHelper.FindRegisteredProgId(_progId.Text);
                if (!string.IsNullOrWhiteSpace(found))
                    _progId.Text = found;
            }
            _status.Text = TruncUi(msg, 120);
            MessageBox.Show(
                msg,
                ok ? "COM kayit OK" : "COM kayit",
                MessageBoxButtons.OK,
                ok ? MessageBoxIcon.Information : MessageBoxIcon.Warning);
        }
        finally
        {
            Cursor = Cursors.Default;
        }
    }

    private void TestLogoObject()
    {
        if (!_objEnabled.Checked)
        {
            MessageBox.Show(
                "Once «3. Object» sekmesinde Logo Object etkin isaretleyin.",
                "Object test",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning);
            return;
        }
        if (string.IsNullOrWhiteSpace(_logoUser.Text) || string.IsNullOrEmpty(_logoPass.Text))
        {
            MessageBox.Show(
                "Logo kullanici ve sifre gerekli (1. Firma sekmesi).",
                "Object test",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning);
            return;
        }

        // Path normalize — cift escape UI/COM'u bozmasin
        _dllPath.Text = EnvWriter.NormalizeWindowsPath(_dllPath.Text);
        _exePath.Text = EnvWriter.NormalizeWindowsPath(_exePath.Text);

        var firmNo = string.IsNullOrWhiteSpace(_firm.Text) ? "001" : _firm.Text.Trim();
        var period = string.IsNullOrWhiteSpace(_period.Text) ? "01" : _period.Text.Trim();
        var progId = string.IsNullOrWhiteSpace(_progId.Text)
            ? "UnityObjects.UnityApplication"
            : _progId.Text.Trim();

        if (!ServiceHelper.IsProgIdRegistered(progId)
            && ServiceHelper.FindRegisteredProgId(null) is null
            && !string.IsNullOrWhiteSpace(_dllPath.Text))
        {
            var ask = MessageBox.Show(
                "ProgID kayitli degil (80040154 / Class not registered riski).\n\n" +
                "Yonetici Setup → «DLL'i kaydet (regsvr32)» calistirilsin mi?\n\n" +
                "DLL: " + _dllPath.Text,
                "COM kayit gerekli",
                MessageBoxButtons.YesNoCancel,
                MessageBoxIcon.Warning);
            if (ask == DialogResult.Cancel)
                return;
            if (ask == DialogResult.Yes)
            {
                RegisterObjectDll();
                progId = string.IsNullOrWhiteSpace(_progId.Text)
                    ? "UnityObjects.UnityApplication"
                    : _progId.Text.Trim();
            }
        }

        _status.Text = "Logo Object COM Login deneniyor...";
        Application.DoEvents();
        Cursor = Cursors.WaitCursor;
        try
        {
            var (ok, msg) = ServiceHelper.TestLogoObject(
                progId,
                _dllPath.Text.Trim(),
                _logoUser.Text.Trim(),
                _logoPass.Text,
                firmNo,
                period);
            // Basarili alternatif ProgID'yi forma yaz
            if (ok && msg.Contains("ProgID=", StringComparison.OrdinalIgnoreCase))
            {
                var ix = msg.IndexOf("ProgID=", StringComparison.OrdinalIgnoreCase);
                var rest = msg[(ix + 7)..];
                var end = rest.IndexOfAny([' ', '\r', '\n']);
                var usedPid = end > 0 ? rest[..end] : rest.Trim();
                if (!string.IsNullOrWhiteSpace(usedPid))
                    _progId.Text = usedPid.Trim();
            }
            ServiceHelper.AppendLogoObjectLog(
                ok,
                msg,
                op: "setup_probe_login",
                firmNo: firmNo,
                period: period,
                username: _logoUser.Text.Trim(),
                progId: _progId.Text.Trim());
            _status.Text = TruncUi(msg, 120);
            MessageBox.Show(
                msg + (ok ? "" : "\n\nDetay: Object loglari (alt cubuk / Object sekmesi)."),
                ok ? "Object test OK" : "Object test",
                MessageBoxButtons.OK,
                ok ? MessageBoxIcon.Information : MessageBoxIcon.Warning);
        }
        finally
        {
            Cursor = Cursors.Default;
        }
    }

    private static string NewJwtSecret()
    {
        var bytes = RandomNumberGenerator.GetBytes(32);
        return Convert.ToBase64String(bytes);
    }

    private void SaveAndInstall()
    {
        var firmName = _firmName.Text.Trim();
        var firmCode = FirmRegistry.NormalizeFirmCode(_firmCode.Text);
        if (string.IsNullOrWhiteSpace(firmName))
        {
            MessageBox.Show("Firma adi zorunlu.", "Eksik", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        if (firmCode.Length < 2)
        {
            firmCode = FirmRegistry.SuggestCodeFromName(firmName);
            _firmCode.Text = firmCode;
        }

        // Yerel kilit: ikinci açılışta ad/kod değişimine izin yok
        var existingProfile = FirmRegistry.LoadProfile();
        if (_firmIdentityLocked || existingProfile is { FirmLocked: true } || FirmRegistry.IsSetupCompleted())
        {
            var lockedCode = FirmRegistry.NormalizeFirmCode(existingProfile?.FirmCode ?? firmCode);
            var lockedName = (existingProfile?.FirmName ?? firmName).Trim();
            if (!string.Equals(firmCode, lockedCode, StringComparison.OrdinalIgnoreCase)
                || !string.Equals(firmName, lockedName, StringComparison.OrdinalIgnoreCase))
            {
                MessageBox.Show(
                    "Firma adi ve kodu kilitli — degistirilemez.\nMerkez kaydini guncellemek icin destek / merkez paneli kullanin.",
                    "Kilitli",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning);
                if (!string.IsNullOrWhiteSpace(lockedName)) _firmName.Text = lockedName;
                if (!string.IsNullOrWhiteSpace(lockedCode)) _firmCode.Text = lockedCode;
                ApplyFirmIdentityLock(fromMerkez: existingProfile?.MerkezSynced == true);
                return;
            }
            firmCode = lockedCode;
            firmName = lockedName;
        }

        if (_connections.Count == 0)
        {
            MessageBox.Show(
                "En az bir entegrasyon / dataset ekleyin (sekme 2. Entegrasyonlar → Ekle).",
                "Eksik",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning);
            return;
        }
        SyncDefaultFieldsToMssqlBoxes();
        if (string.IsNullOrWhiteSpace(_mssqlHost.Text) || string.IsNullOrWhiteSpace(_mssqlDb.Text))
        {
            MessageBox.Show("Varsayilan dataset: MSSQL host ve database zorunlu.", "Eksik", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        if (string.IsNullOrWhiteSpace(_mssqlUser.Text))
        {
            MessageBox.Show("Varsayilan dataset: MSSQL kullanici zorunlu.", "Eksik", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        if (_objEnabled.Checked)
        {
            if (string.IsNullOrWhiteSpace(_logoUser.Text) || string.IsNullOrEmpty(_logoPass.Text))
            {
                MessageBox.Show(
                    "Logo Object etkin: Logo kullanici ve sifre zorunlu (1. Firma sekmesi).",
                    "Logo Object",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning);
                return;
            }

            _dllPath.Text = EnvWriter.NormalizeWindowsPath(_dllPath.Text);
            _exePath.Text = EnvWriter.NormalizeWindowsPath(_exePath.Text);
            var dll = _dllPath.Text.Trim();
            if (string.IsNullOrEmpty(dll) && string.IsNullOrEmpty(_exePath.Text.Trim()))
            {
                if (MessageBox.Show(
                        "Object acik ama DLL/EXE bos. Yalnizca ProgID ile devam?",
                        "Object",
                        MessageBoxButtons.YesNo,
                        MessageBoxIcon.Question) != DialogResult.Yes)
                    return;
            }
            else if (!string.IsNullOrEmpty(dll) && !File.Exists(dll))
            {
                if (MessageBox.Show($"DLL bulunamadi:\n{dll}\nYine de kaydet?", "DLL",
                        MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes)
                    return;
            }
        }

        if (!int.TryParse(_apiPort.Text.Trim(), out var apiPort)) apiPort = 8000;
        if (!int.TryParse(_mssqlPort.Text.Trim(), out var mssqlPort)) mssqlPort = 1433;

        // Tum dataset'ler dogrulanir — biri hataliysa kayit yok
        _status.Text = "MSSQL dataset'ler dogrulaniyor...";
        Application.DoEvents();
        foreach (var conn in _connections)
        {
            var (sqlOk, sqlMsg) = ServiceHelper.TestMssql(
                conn.MssqlHost,
                conn.MssqlPort > 0 ? conn.MssqlPort : 1433,
                conn.MssqlDatabase,
                conn.MssqlUser,
                conn.MssqlPassword,
                conn.MssqlDriver);
            conn.LastTestAt = DateTimeOffset.UtcNow.ToString("O");
            conn.LastTestStatus = sqlOk ? "ok" : "fail";
            if (!sqlOk)
            {
                RefreshIntegrationsList();
                _status.Text = sqlMsg;
                MessageBox.Show(
                    $"'{conn.Name}' SQL dogru degil — kayit yapilmaz.\n\n" + sqlMsg,
                    "MSSQL",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return;
            }
        }
        RefreshIntegrationsList();
        SyncDefaultFieldsToMssqlBoxes();
        if (!int.TryParse(_mssqlPort.Text.Trim(), out mssqlPort)) mssqlPort = 1433;

        var firmNo = string.IsNullOrWhiteSpace(_firm.Text) ? "001" : _firm.Text.Trim();
        var period = string.IsNullOrWhiteSpace(_period.Text) ? "01" : _period.Text.Trim();
        string logoUsername;
        string logoPassword;
        if (_objEnabled.Checked)
        {
            logoUsername = _logoUser.Text.Trim();
            logoPassword = _logoPass.Text;
        }
        else
        {
            logoUsername = string.IsNullOrWhiteSpace(_logoUser.Text)
                ? DefaultLoginCredentials.LogoUsername
                : _logoUser.Text.Trim();
            logoPassword = string.IsNullOrEmpty(_logoPass.Text)
                ? DefaultLoginCredentials.LogoPassword
                : _logoPass.Text;
        }

        var installDir = ServiceHelper.InstallDir;
        var envPath = Path.Combine(installDir, ".env");
        var jwtSecret = NewJwtSecret();

        var redisUrl = _useRedis.Checked ? _redisUrl.Text.Trim() : "";
        var rabbitUrl = _useRabbit.Checked ? _rabbitUrl.Text.Trim() : "";
        var dokployUrl = _triggerDokploy.Checked ? _dokployWebhook.Text.Trim() : "";
        var githubToken = _useGithubQueries.Checked ? _githubToken.Text.Trim() : "";

        var updates = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["SETUP_COMPLETED"] = "true",
            ["TENANT_CODE"] = firmCode,
            ["TENANT_NAME"] = firmName,
            ["API_HOST"] = "0.0.0.0",
            ["API_PORT"] = apiPort.ToString(),
            ["PORT"] = apiPort.ToString(),
            ["MSSQL_HOST"] = _mssqlHost.Text.Trim(),
            ["MSSQL_PORT"] = mssqlPort.ToString(),
            ["MSSQL_DATABASE"] = _mssqlDb.Text.Trim(),
            ["MSSQL_USER"] = _mssqlUser.Text.Trim(),
            ["MSSQL_PASSWORD"] = _mssqlPass.Text,
            ["MSSQL_DRIVER"] = _driver.Text.Trim(),
            ["MSSQL_ENCRYPT"] = "false",
            ["MSSQL_TRUST_SERVER_CERTIFICATE"] = "true",
            ["LOGO_OBJECT_ENABLED"] = _objEnabled.Checked ? "true" : "false",
            ["LOGO_OBJECT_WRITE_ENABLED"] = (_objEnabled.Checked && _objWriteEnabled.Checked) ? "true" : "false",
            ["LOGO_OBJECT_READ_VIA_OBJECT"] = (_objEnabled.Checked && _objReadViaObject.Checked) ? "true" : "false",
            ["LOGO_OBJECT_IDLE_POLICY"] = _objIdlePolicy.SelectedItem?.ToString() ?? "serialize",
            ["LOGO_OBJECT_MAX_CONCURRENT"] = ((int)_objMaxConcurrent.Value).ToString(),
            ["LOGO_OBJECT_WRITE_QUEUE"] = "exfin.object.writes",
            ["LOGO_OBJECT_DLL_PATH"] = EnvWriter.NormalizeWindowsPath(_dllPath.Text),
            ["LOGO_OBJECT_EXE_PATH"] = EnvWriter.NormalizeWindowsPath(_exePath.Text),
            ["LOGO_OBJECT_PROGID"] = string.IsNullOrWhiteSpace(_progId.Text)
                ? "UnityObjects.UnityApplication"
                : _progId.Text.Trim(),
            ["LOGO_OBJECT_MODE"] = "auto",
            ["LOGO_OBJECT_CUSTOM_METHODS"] = "",
            ["LOGO_OBJECT_TIMEOUT_SEC"] = ((int)_objTimeoutSec.Value).ToString(),
            ["LOGO_OBJECT_SESSION_HOURS"] = ((int)_objSessionHours.Value).ToString(),
            ["LOGO_OBJECT_MAX_MEMORY_MB"] = ((int)_objMaxMemoryMb.Value).ToString(),
            ["DATA_SYNC_INTERVAL_MINUTES"] = ((int)_dataSyncMinutes.Value).ToString(),
            ["QUERY_CACHE_TTL_SEC"] = ((int)_queryCacheTtlSec.Value).ToString(),
            ["QUERIES_GITHUB_SYNC_INTERVAL_MINUTES"] = ((int)_githubSyncMinutes.Value).ToString(),
            ["LOGO_OBJECT_USERNAME"] = logoUsername,
            ["LOGO_OBJECT_PASSWORD"] = logoPassword,
            ["LOGO_REST_USERNAME"] = logoUsername,
            ["LOGO_REST_PASSWORD"] = logoPassword,
            ["DEFAULT_FIRM_NO"] = firmNo,
            ["DEFAULT_PERIOD"] = period,
            ["FIRM_NO"] = firmNo,
            ["PERIOD"] = period,
            ["ALLOW_ENV_CONNECTION_FALLBACK"] = "true",
            ["AUTH_REQUIRED"] = _authRequired.Checked ? "true" : "false",
            ["JWT_SECRET"] = jwtSecret,
            ["CORS_ORIGINS"] = "*",
            ["REDIS_URL"] = redisUrl,
            // Opsiyonel ağır rapor job; realtime SSE+Redis kalır
            ["RABBITMQ_URL"] = rabbitUrl,
            ["RABBITMQ_REPORT_QUEUE"] = "exfin.report.jobs",
            ["DOKPLOY_WEBHOOK_URL"] = dokployUrl,
            ["QUERIES_GITHUB_TOKEN"] = githubToken,
            ["QUERIES_GITHUB_OWNER"] = "ferhatdeveloper",
            ["QUERIES_GITHUB_REPO"] = "Exfininsight",
            ["QUERIES_GITHUB_PATH"] = "services/exfin-api/config/queries",
            ["QUERIES_GITHUB_REF"] = "main",
            ["QUERIES_GITHUB_SYNC_ON_START"] =
                (_useGithubQueries.Checked && _githubSyncOnStart.Checked) ? "true" : "false",
            ["REALTIME_POLLER_ENABLED"] = "false",
            ["MERKEZ_REST_URL"] = MerkezTenantClient.DefaultRestBase,
            ["MERKEZ_BRIDGE_URL"] = MerkezClient.DefaultBridgeBase,
            ["MERKEZ_REGISTER_TOKEN"] = MerkezTenantClient.DefaultRegisterToken,
            ["MERKEZ_LICENSE_ENFORCED"] = "true",
        };

        _status.Text = "BI istemci adresi (lanly.app / kamu IP) cozuluyor...";
        Application.DoEvents();
        var clientUrl = ServiceHelper.FormatClientApiUrl(apiPort, firmCode);
        if (!string.IsNullOrWhiteSpace(_publicApiUrl.Text)
            && _publicApiUrl.Text.StartsWith("https://", StringComparison.OrdinalIgnoreCase)
            && _publicApiUrl.Text.Contains(".lanly.app", StringComparison.OrdinalIgnoreCase))
        {
            clientUrl = _publicApiUrl.Text.Trim().TrimEnd('/');
        }

        // Cloudflare: named lanly.app ve/veya opt-in quick tunnel (Public IP gerekmez)
        var lanlyMsg = "";
        if (_cfTunnelExpose.Checked)
        {
            try
            {
                _status.Text = "lanly.app hostname (Cloudflare DNS + tunnel)...";
                Application.DoEvents();
                // Kiracı tüneli bu API makinesinde; origin loopback. Sabit IP gerekmez.
                var lanly = LanlyHostnameClient.ProvisionAsync(firmCode, apiPort, firmName)
                    .GetAwaiter()
                    .GetResult();
                if (lanly.Ok && !string.IsNullOrWhiteSpace(lanly.Url))
                {
                    clientUrl = lanly.Url.TrimEnd('/');
                    _publicApiUrl.Text = clientUrl;
                    var named = CloudflareTunnelHelper.StartNamed(
                        lanly.TunnelToken ?? "",
                        apiPort,
                        clientUrl);
                    if (!named.Ok)
                    {
                        lanlyMsg =
                            $"lanly.app DNS hazir ama cloudflared baslamadi: {named.Error}";
                        _lanlyHint.Text = TruncUi(lanlyMsg, 120);
                    }
                    else
                    {
                        for (var wait = 0; wait < 10; wait++)
                        {
                            Thread.Sleep(1500);
                            var again = LanlyHostnameClient.ProvisionAsync(firmCode, apiPort, firmName)
                                .GetAwaiter()
                                .GetResult();
                            if (again.Ok && !again.DnsPending) break;
                        }
                        _lanlyHint.Text = $"lanly.app hazir: {clientUrl} → {lanly.Origin}";
                        lanlyMsg = $"lanly.app: {clientUrl} → {lanly.Origin} (bu sunucu)";
                    }
                }
                else
                {
                    _status.Text = "Quick tunnel (cloudflared trycloudflare.com)...";
                    Application.DoEvents();
                    var qt = CloudflareTunnelHelper.Start(
                        apiPort,
                        namedLanlyUrl: clientUrl,
                        preferNamed: false,
                        forceQuick: true);
                    if (qt.Ok && !string.IsNullOrWhiteSpace(qt.PublicUrl))
                    {
                        clientUrl = qt.PublicUrl!.TrimEnd('/');
                        _publicApiUrl.Text = clientUrl;
                        _lanlyHint.Text = $"Quick tunnel: {clientUrl}";
                        lanlyMsg =
                            $"lanly.app uyarisi: {lanly.Error ?? "basarisiz"} — quick tunnel: {clientUrl}";
                    }
                    else
                    {
                        _publicApiUrl.Text = clientUrl;
                        lanlyMsg =
                            $"lanly.app uyarisi: {lanly.Error ?? "basarisiz"} — {lanly.Message ?? ""}\n" +
                            $"Quick tunnel: {qt.Error ?? "basarisiz"}\n" +
                            $"Hedef URL: {clientUrl}";
                        _lanlyHint.Text = TruncUi(lanlyMsg, 120);
                    }
                }
            }
            catch (Exception ex)
            {
                _publicApiUrl.Text = clientUrl;
                lanlyMsg = "Cloudflare tunnel atlandi: " + ex.Message;
                _lanlyHint.Text = TruncUi(lanlyMsg, 120);
            }
        }
        else
        {
            CloudflareTunnelHelper.StopQuickTunnelQuiet();
            _publicApiUrl.Text = clientUrl;
            lanlyMsg = "Cloudflare Tunnel opt-in kapali (checkbox).";
            _lanlyHint.Text = TruncUi(lanlyMsg, 120);
        }

        updates["PUBLIC_API_URL"] = clientUrl;
        updates["EXFIN_PUBLIC_API_URL"] = clientUrl;

        // Merkez tenant_registry: bridge DDL/RPC → PostgREST RPC → bridge upsert
        _status.Text = "Merkez DB kaydi (tenant_registry)...";
        Application.DoEvents();
        var merkezSynced = false;
        string? licenseExpiry = null;
        int? maxUsers = null;
        var merkezMsg = "";

        try
        {
            // RetailEX bridge: kolon + register_exfin_insight_tenant RPC (idempotent)
            try
            {
                _ = MerkezClient.EnsureExfinSchemaAsync().GetAwaiter().GetResult();
            }
            catch
            {
                // RPC henüz yoksa / bridge eski sürüm — aşağıda fallback
            }

            var rpc = MerkezTenantClient.EnsureRegistered(
                MerkezTenantClient.DefaultRestBase,
                MerkezTenantClient.DefaultRegisterToken,
                firmCode,
                firmName,
                clientUrl,
                notes: "EXFIN API Setup");

            if (rpc.Ok)
            {
                merkezSynced = true;
                maxUsers = rpc.MaxUsers;
                licenseExpiry = rpc.LicenseExpiry?.ToString("yyyy-MM-dd");
                merkezMsg = rpc.AlreadyExists
                    ? $"Merkez: zaten kayitli / kilitli ({rpc.Code})"
                    : $"Merkez: yeni kayit ({rpc.Code}) — Server Code = {rpc.Code}";
                if (!string.IsNullOrWhiteSpace(rpc.DisplayName))
                    firmName = rpc.DisplayName;
                TryUpsertMerkezLogoSecrets(firmCode, logoUsername, logoPassword, firmNo, period);
            }
            else if (rpc.Error is "rpc_missing" or "permission" or "network"
                     || (rpc.Error?.StartsWith("http_") ?? false))
            {
                // Bridge: kolon DDL + upsert (RetailEX Dokploy redeploy sonrasi)
                var bridge = MerkezClient.UpsertTenantAsync(
                        firmCode,
                        firmName,
                        clientUrl,
                        firmNo,
                        period,
                        _mssqlDb.Text.Trim(),
                        logoUsername)
                    .GetAwaiter()
                    .GetResult();

                if (bridge.Ok)
                {
                    merkezSynced = true;
                    maxUsers = bridge.Row?.MaxUsers;
                    licenseExpiry = bridge.Row?.LicenseExpiry;
                    if (!string.IsNullOrWhiteSpace(licenseExpiry) && licenseExpiry.Length >= 10)
                        licenseExpiry = licenseExpiry[..10];
                    merkezMsg = bridge.Created
                        ? $"Merkez (bridge): yeni kayit ({firmCode.ToLowerInvariant()})"
                        : $"Merkez (bridge): guncellendi / kilitli ({firmCode})";
                    TryUpsertMerkezLogoSecrets(firmCode, logoUsername, logoPassword, firmNo, period);
                }
                else if (bridge.Locked)
                {
                    MessageBox.Show(
                        bridge.Error ?? "Firma merkezde kilitli.",
                        "Merkez kilit",
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Warning);
                    if (bridge.Row is not null)
                    {
                        if (!string.IsNullOrWhiteSpace(bridge.Row.DisplayName))
                            _firmName.Text = bridge.Row.DisplayName;
                        if (!string.IsNullOrWhiteSpace(bridge.Row.Code))
                            _firmCode.Text = FirmRegistry.NormalizeFirmCode(bridge.Row.Code);
                        maxUsers = bridge.Row.MaxUsers;
                        licenseExpiry = bridge.Row.LicenseExpiry;
                    }
                    ApplyFirmIdentityLock(fromMerkez: true);
                    TryUpsertMerkezLogoSecrets(firmCode, logoUsername, logoPassword, firmNo, period);
                    var sameIdentity = string.Equals(
                        FirmRegistry.NormalizeFirmCode(_firmCode.Text),
                        firmCode,
                        StringComparison.OrdinalIgnoreCase);
                    if (!sameIdentity) return;
                    merkezSynced = true;
                    merkezMsg = "Merkez: kilitli (mevcut kayit)";
                }
                else
                {
                    merkezMsg = $"Merkez yazilamadi — RPC: {rpc.Message}; bridge: {bridge.Error}";
                    var cont = MessageBox.Show(
                        merkezMsg +
                        "\n\nYerel kuruluma devam edilsin mi?\n" +
                        "(Ops: db/seed/merkez/011_exfin_tenant_registry_license.sql + RetailEX Dokploy Redeploy)",
                        "Merkez uyarisi",
                        MessageBoxButtons.YesNo,
                        MessageBoxIcon.Warning);
                    if (cont != DialogResult.Yes) return;
                }
            }
            else
            {
                merkezMsg = rpc.Message;
                var cont = MessageBox.Show(
                    "Merkez kaydi: " + rpc.Message +
                    "\n\nYerel kuruluma devam edilsin mi?",
                    "Merkez uyarisi",
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Warning);
                if (cont != DialogResult.Yes) return;
            }
        }
        catch (Exception ex)
        {
            merkezMsg = "Merkez: " + ex.Message;
            var cont = MessageBox.Show(
                merkezMsg + "\n\nYerel kuruluma devam edilsin mi?",
                "Merkez uyarisi",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Warning);
            if (cont != DialogResult.Yes) return;
        }

        if (!string.IsNullOrWhiteSpace(licenseExpiry))
            _licenseExpiry.Text = licenseExpiry.Length >= 10 ? licenseExpiry[..10] : licenseExpiry;
        if (maxUsers is > 0)
            _maxUsers.Text = maxUsers.Value.ToString();
        _publicApiUrl.Text = clientUrl;
        _firmName.Text = firmName;
        _firmCode.Text = firmCode;
        _lanlyHint.Text = string.IsNullOrWhiteSpace(lanlyMsg)
            ? $"BI / Server Code: {clientUrl}"
            : TruncUi(lanlyMsg.Replace("\n", " · "), 140);

        try
        {
            EnvWriter.Merge(envPath, updates);
            Directory.CreateDirectory(Path.Combine(installDir, "data"));
            Directory.CreateDirectory(Path.Combine(installDir, "logs"));

            var profile = new FirmProfile
            {
                FirmName = firmName,
                FirmCode = firmCode,
                FirmNo = firmNo,
                Period = period,
                FirmLocked = true,
                MerkezSynced = merkezSynced,
                LicenseExpiry = licenseExpiry,
                MaxUsers = maxUsers,
                ExfinApiUrl = clientUrl,
            };
            FirmRegistry.MarkSetupCompleted(profile);
            // Hub kimligi + tum dataset'ler (LOGO2026, LOGO2025, …)
            foreach (var conn in _connections)
            {
                if (string.IsNullOrWhiteSpace(conn.LogoUsername))
                    conn.LogoUsername = logoUsername;
                if (string.IsNullOrEmpty(conn.LogoPassword))
                    conn.LogoPassword = logoPassword;
                // Hub ADMIN ile uyum: bos kalanlar varsayilan auth
                if (string.IsNullOrWhiteSpace(conn.LogoUsername))
                    conn.LogoUsername = DefaultLoginCredentials.LogoUsername;
                if (string.IsNullOrEmpty(conn.LogoPassword))
                    conn.LogoPassword = DefaultLoginCredentials.LogoPassword;
            }
            if (!_connections.Any(c => c.IsDefault))
            {
                var hubMatch = _connections.FirstOrDefault(c =>
                    string.Equals(c.TenantCode, firmCode, StringComparison.OrdinalIgnoreCase));
                if (hubMatch is not null) hubMatch.IsDefault = true;
                else _connections[0].IsDefault = true;
            }
            FirmRegistry.SaveLocalConnections(_connections);
            ApplyFirmIdentityLock(fromMerkez: merkezSynced);
        }
        catch (Exception ex)
        {
            MessageBox.Show("env / firma kaydi yazilamadi: " + ex.Message, "Hata",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        var hostNote = ServiceHelper.LastHostWasLanly
            ? $"Cloudflare HTTPS: https://{firmCode.ToLowerInvariant()}.lanly.app (IP bagimsiz; tunnel/DNS gerekir)."
            : ServiceHelper.LastHostWasPublic
            ? "Kamu IP kullanildi."
            : "Kamu IP alinamadi; yerel IPv4 kullanildi.";
        var firewallNote = _openFirewall.Checked
            ? "Firewall: tum inbound TCP/UDP + RDP + API portu acilacak."
            : $"Not: Dis erisim icin Windows Firewall / router'da {apiPort} portunun acik olmasi gerekebilir.";
        var redisNote = _useRedis.Checked && !string.IsNullOrWhiteSpace(redisUrl)
            ? $"Redis: {redisUrl}"
            : "Redis: kapali (bellek TTL).";
        var rabbitNote = _useRabbit.Checked && !string.IsNullOrWhiteSpace(rabbitUrl)
            ? $"RabbitMQ: {rabbitUrl} + ExfinApiWorker"
            : "RabbitMQ: kapali (graceful).";
        var dokployNote = !string.IsNullOrWhiteSpace(dokployUrl)
            ? "Dokploy: webhook cagrilacak (uzak query pool redeploy)."
            : "Dokploy: webhook yok — UI'da Redeploy API (query pool) veya scripts/trigger-dokploy-redeploy.sh";
        var merkezNote = string.IsNullOrWhiteSpace(merkezMsg)
            ? (merkezSynced ? "Merkez: OK" : "Merkez: atlandi")
            : merkezMsg;
        var licenseNote = !string.IsNullOrWhiteSpace(licenseExpiry) || maxUsers is > 0
            ? $"Lisans: bitis={licenseExpiry ?? "-"} / max_users={maxUsers?.ToString() ?? "-"}"
            : "Lisans: merkezden sonra okunur.";
        var lanlyNote = string.IsNullOrWhiteSpace(lanlyMsg) ? "" : lanlyMsg.Trim() + "\n\n";
        var msg =
            $".env + firma kaydedildi:\n{envPath}\n\nFirma: {firmName} ({firmCode})\n{merkezNote}\n{licenseNote}\n\n" +
            $"{lanlyNote}" +
            $"BI istemci:\nVITE_EXFIN_API_URL={clientUrl}\n({hostNote})\n\n{firewallNote}\n" +
            $"{redisNote}\n{rabbitNote}\n{dokployNote}\n" +
            "Realtime: SSE + Redis (opsiyonel). Agir rapor: opsiyonel RabbitMQ.\n" +
            $"Varsayilan auth: {DefaultLoginCredentials.LogoUsername} (UI bos; hub ile eslesir).\n";

        var installWorker = _useRabbit.Checked && !string.IsNullOrWhiteSpace(rabbitUrl);
        var svcOk = true;

        if (_installSvc.Checked)
        {
            _status.Text = "Windows Service kuruluyor...";
            Application.DoEvents();
            var (ok, detail) = ServiceHelper.InstallAndStart(
                apiPort,
                openFirewall: _openFirewall.Checked,
                installWorker: installWorker);
            svcOk = ok;
            // MessageBox ~1KB keser; uzun nssm logunu dosyaya yaz, diyalogda ozet
            var logPath = Path.Combine(installDir, "logs", "install-service.log");
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(logPath)!);
                File.WriteAllText(logPath, detail ?? "");
            }
            catch { /* ignore */ }
            var detailShort = TruncUi(detail, 280);
            if (ok)
                msg += "\nServis: OK (EXFIN API)\n" + detailShort;
            else
                msg += "\nServis HATA:\n" + detailShort +
                       $"\n\nTam log: {logPath}";
            _status.Text = ok
                ? $"Servis kuruldu. Firma={firmCode} URL={clientUrl}"
                : $"Servis uyarisi - kayit tamam. URL={clientUrl}";

            if (ok && clientUrl.Contains(".lanly.app", StringComparison.OrdinalIgnoreCase))
            {
                _status.Text = "Public URL dogrulaniyor: " + clientUrl;
                Application.DoEvents();
                var verify = LanlyHostnameClient.VerifyPublicHealthAsync(clientUrl)
                    .GetAwaiter()
                    .GetResult();
                if (!verify.Ok)
                {
                    var again = LanlyHostnameClient.ProvisionAsync(firmCode, apiPort, firmName)
                        .GetAwaiter()
                        .GetResult();
                    if (again.Ok)
                    {
                        CloudflareTunnelHelper.StartNamed(
                            again.TunnelToken ?? "",
                            apiPort,
                            clientUrl);
                    }
                    verify = LanlyHostnameClient.VerifyPublicHealthAsync(clientUrl)
                        .GetAwaiter()
                        .GetResult();
                }
                if (verify.Ok)
                {
                    msg += "\nPublic URL: OK " + clientUrl;
                    lanlyMsg = (lanlyMsg + " · public health OK").Trim(' ', '·');
                }
                else
                {
                    svcOk = false;
                    msg += "\nPublic URL HATA: " + clientUrl + "\n" + verify.Message +
                           "\nAPI sunucusunda cloudflared servisinin çalıştığını kontrol edin.";
                    _status.Text = "Public URL yanit vermiyor: " + clientUrl;
                }
            }
        }
        else
        {
            if (_openFirewall.Checked)
            {
                var (fwOk, fwMsg) = ServiceHelper.EnsureFirewallRule(apiPort);
                msg += "\nFirewall: " + fwMsg;
                if (!fwOk) svcOk = false;
            }
            msg += "\nServis atlandi. Elle: install-service.ps1 veya python run.py";
            _status.Text = $".env kaydedildi (servis atlandi). URL={clientUrl}";
        }

        if (!string.IsNullOrWhiteSpace(dokployUrl))
        {
            _status.Text = "Dokploy webhook cagriliyor...";
            Application.DoEvents();
            var (dOk, dMsg) = ServiceHelper.TriggerDokployWebhook(dokployUrl);
            msg += "\n" + dMsg;
            if (!dOk) svcOk = false;
        }
        else
        {
            msg += "\nUzak havuz: Dokploy → Application → Redeploy (API / query pool).";
        }

        MessageBox.Show(msg, svcOk ? "Kurulum tamam" : "Kurulum (uyari)", MessageBoxButtons.OK,
            svcOk ? MessageBoxIcon.Information : MessageBoxIcon.Warning);

        if (!_forceSetup)
        {
            // Kurulum bitti → login ekranına geç
            Hide();
            using var login = new LoginForm();
            login.ShowDialog(this);
            Close();
        }
    }
}
