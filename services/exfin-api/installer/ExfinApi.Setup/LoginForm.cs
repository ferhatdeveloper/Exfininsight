using System.Drawing;
using System.Windows.Forms;

namespace ExfinApi.Setup;

/// <summary>
/// Kurulum sonrası giriş:
/// 1) Logo kullanıcı + şifre
/// 2) Erişilebilir firma/şube seçimi (multi-API)
/// 3) Seçilen API'ye JWT oturumu
/// </summary>
public sealed class LoginForm : Form
{
    private readonly TextBox _username = new();
    private readonly TextBox _password = new();
    private readonly TextBox _apiPort = new();
    private readonly ListBox _firms = new();
    private readonly Label _status = new();
    private readonly Label _hint = new();
    private readonly Panel _stepCredentials = new();
    private readonly Panel _stepFirms = new();
    private readonly Button _btnPrimary = new();
    private readonly Button _btnBack = new();

    private string _pendingUser = "";
    private string _pendingPass = "";
    private string _hubBaseUrl = "";
    private LogoIdentifyResult? _identify;

    public LoginForm()
    {
        Text = "EXFIN Insight — Giris";
        Size = new Size(860, 500);
        MinimumSize = new Size(820, 460);
        StartPosition = FormStartPosition.CenterScreen;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        UiTheme.ApplyForm(this);

        var header = UiTheme.CreateHeader(
            "Kullanici girisi",
            "Logo ERP kullanici ve sifre dogrulanir; sonra firma / sube secilir.",
            ClientSize.Width,
            subtitleLabel: _hint);

        var body = new Panel
        {
            Dock = DockStyle.Fill,
            Padding = new Padding(24, 16, 24, 8),
            BackColor = UiTheme.Background,
        };

        var card = new Panel
        {
            Dock = DockStyle.Fill,
            BackColor = UiTheme.Surface,
            Padding = new Padding(20),
        };

        // --- Adım 1: kimlik ---
        _stepCredentials.Dock = DockStyle.Fill;
        _stepCredentials.BackColor = UiTheme.Surface;
        var y = 8;
        y = AddField(_stepCredentials, "Logo kullanici", _username, y);
        y = AddField(_stepCredentials, "Sifre", _password, y, password: true);
        y = AddField(_stepCredentials, "Hub API port", _apiPort, y);
        var credNote = UiTheme.CreateSectionHint(
            "Logo kullanici kodu + Logo sifresi. Bos birakilirsa kurulumdaki servis hesabi kullanilir.",
            440);
        credNote.Location = new Point(0, y + 8);
        credNote.Size = new Size(440, 40);
        _stepCredentials.Controls.Add(credNote);

        // --- Adım 2: firma seç ---
        _stepFirms.Dock = DockStyle.Fill;
        _stepFirms.Visible = false;
        _stepFirms.BackColor = UiTheme.Surface;
        var firmLbl = new Label
        {
            Text = "Dataset / sube secin (ayri DB veya ayri Hub API)",
            Location = new Point(0, 4),
            Size = new Size(440, 22),
        };
        UiTheme.StyleLabel(firmLbl, muted: true);
        _firms.Location = new Point(0, 30);
        _firms.Size = new Size(440, 220);
        _firms.IntegralHeight = false;
        UiTheme.StyleListBox(_firms);
        _stepFirms.Controls.Add(firmLbl);
        _stepFirms.Controls.Add(_firms);

        _status.Location = new Point(20, 0);
        _status.Size = new Size(400, 28);
        _status.Dock = DockStyle.Bottom;
        UiTheme.StyleLabel(_status, muted: true);

        card.Controls.Add(_stepCredentials);
        card.Controls.Add(_stepFirms);
        body.Controls.Add(card);
        body.Controls.Add(_status);

        var footer = UiTheme.CreateFooter(68);

        _btnPrimary.Text = "Devam";
        _btnPrimary.Width = 120;
        _btnPrimary.Location = new Point(710, 16);
        UiTheme.StylePrimaryButton(_btnPrimary);
        _btnPrimary.Click += async (_, _) => await OnPrimaryAsync();

        _btnBack.Text = "Geri";
        _btnBack.Width = 90;
        _btnBack.Location = new Point(612, 16);
        _btnBack.Visible = false;
        UiTheme.StyleSecondaryButton(_btnBack);
        _btnBack.Click += (_, _) => ShowCredentialsStep();

        var btnSetup = new Button { Text = "Kurulumu ac", Width = 110, Location = new Point(20, 16) };
        UiTheme.StyleSecondaryButton(btnSetup);
        btnSetup.Click += (_, _) =>
        {
            Hide();
            using var setup = new MainForm(forceSetup: true);
            setup.ShowDialog(this);
            ReloadHints();
            Show();
        };

        var btnObjLog = new Button { Text = "Object log", Width = 100, Location = new Point(138, 16) };
        UiTheme.StyleSecondaryButton(btnObjLog);
        btnObjLog.Click += (_, _) =>
        {
            using var f = new ObjectLogForm();
            f.ShowDialog(this);
        };

        var btnData = new Button { Text = "Veri guncelle", Width = 118, Location = new Point(246, 16) };
        UiTheme.StyleSecondaryButton(btnData);
        btnData.Click += async (_, _) =>
        {
            btnData.Enabled = false;
            try
            {
                if (!int.TryParse(_apiPort.Text.Trim(), out var port)) port = 8000;
                await DataRefreshHelper.RunInteractiveAsync(this, s => _status.Text = s, port);
            }
            finally
            {
                btnData.Enabled = true;
            }
        };

        var btnUpdate = new Button { Text = "Surum", Width = 72, Location = new Point(372, 16) };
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

        var btnHost = new Button { Text = "Sunucu", Width = 80, Location = new Point(524, 16) };
        UiTheme.StyleSecondaryButton(btnHost);
        btnHost.Click += (_, _) =>
        {
            using var f = new HostAdminForm();
            f.ShowDialog(this);
        };

        footer.Controls.Add(btnSetup);
        footer.Controls.Add(btnObjLog);
        footer.Controls.Add(btnData);
        footer.Controls.Add(btnUpdate);
        footer.Controls.Add(btnHost);
        footer.Controls.Add(_btnBack);
        footer.Controls.Add(_btnPrimary);

        Controls.Add(body);
        Controls.Add(footer);
        Controls.Add(header);

        // Kimlik alanlari bos — varsayilan auth .env/connection'da; kullanici yazar
        _username.Text = "";
        _password.Text = "";
        _username.PlaceholderText = $"Logo kullanici (or. {DefaultLoginCredentials.LogoUsername})";
        _password.PlaceholderText = "Sifre";
        _apiPort.Text = "8000";
        ReloadHints();
        AcceptButton = _btnPrimary;
    }

    private void ReloadHints()
    {
        var profile = FirmRegistry.LoadProfile();
        if (profile is not null)
        {
            var apiNote = !string.IsNullOrWhiteSpace(profile.ExfinApiUrl)
                ? $" · {profile.ExfinApiUrl}"
                : "";
            _hint.Text = string.IsNullOrWhiteSpace(profile.FirmName)
                ? $"Yerel kayit: {profile.FirmCode} — giris sonrasi firma secilir{apiNote}"
                : $"{profile.FirmName} ({profile.FirmCode}) — Logo ile giris{apiNote}";
        }
        else
        {
            _hint.Text = "Once kurulum tamamlanmali (firma + merkez DB).";
        }

        var envPort = TryReadApiPortFromEnv();
        if (envPort is not null)
            _apiPort.Text = envPort;
    }

    private void ShowCredentialsStep()
    {
        _stepFirms.Visible = false;
        _stepCredentials.Visible = true;
        _btnBack.Visible = false;
        _btnPrimary.Text = "Devam";
        _status.Text = "";
        _firms.Items.Clear();
        _identify = null;
    }

    private void ShowFirmsStep(LogoIdentifyResult result)
    {
        _identify = result;
        _stepCredentials.Visible = false;
        _stepFirms.Visible = true;
        _btnBack.Visible = true;
        _btnPrimary.Text = "Baglan";
        _firms.Items.Clear();
        var defaultIdx = 0;
        for (var i = 0; i < result.Firms.Count; i++)
        {
            var f = result.Firms[i];
            _firms.Items.Add(f);
            if (f.IsDefault) defaultIdx = i;
        }
        if (_firms.Items.Count > 0)
            _firms.SelectedIndex = defaultIdx;
        _hint.Text = $"{result.DisplayName ?? result.Username} — {result.Firms.Count} firma/sube";
        _status.Text = "Firma secip Baglan'a tiklayin.";
    }

    private async Task OnPrimaryAsync()
    {
        if (_stepFirms.Visible)
            await DoSelectFirmAsync().ConfigureAwait(true);
        else
            await DoIdentifyAsync().ConfigureAwait(true);
    }

    private async Task DoIdentifyAsync()
    {
        // Bos birakilirsa hub varsayilan auth (kurulumda .env'e yazilan ile ayni)
        var user = string.IsNullOrWhiteSpace(_username.Text)
            ? DefaultLoginCredentials.LogoUsername
            : _username.Text.Trim();
        var pass = string.IsNullOrEmpty(_password.Text)
            ? DefaultLoginCredentials.LogoPassword
            : _password.Text;
        if (string.IsNullOrEmpty(user) || string.IsNullOrEmpty(pass))
        {
            MessageBox.Show("Logo kullanici ve sifre gerekli.", "Eksik",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        if (!int.TryParse(_apiPort.Text.Trim(), out var port)) port = 8000;
        // Yerel servis once; dusmezse PUBLIC_API_URL / lanly.app
        var candidates = HubBaseCandidates(port);

        _status.Text = "API kontrol ediliyor...";
        UseWaitCursor = true;
        try
        {
            string healthMsg = "";
            var ok = false;
            foreach (var candidate in candidates)
            {
                (ok, healthMsg) = await ApiClient.HealthAtAsync(candidate).ConfigureAwait(true);
                if (ok)
                {
                    _hubBaseUrl = candidate;
                    break;
                }
            }
            if (!ok)
            {
                _status.Text = healthMsg;
                var errTail = ServiceHelper.ReadServiceErrLogTail(24);
                var body =
                    healthMsg + "\n\nServisin calistigindan emin olun (EXFIN API / ExfinApi).\n" +
                    "Denenen: " + string.Join(", ", candidates);
                if (!string.IsNullOrWhiteSpace(errTail))
                    body += "\n\n--- logs\\service.err.log (son) ---\n" + errTail;
                else
                    body +=
                        "\n\nPowerShell (yonetici):\n" +
                        "  nssm status ExfinApi\n" +
                        "  nssm get ExfinApi Application\n" +
                        "  Get-Content 'C:\\Program Files\\EXFIN\\API\\logs\\service.err.log' -Tail 40";
                MessageBox.Show(body, "API yok", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            _status.Text = "Kimlik dogrulaniyor (" + _hubBaseUrl + ")...";
            var result = await ApiClient.LogoIdentifyAsync(_hubBaseUrl, user, pass).ConfigureAwait(true);
            if (!result.Success || result.Firms.Count == 0)
            {
                _status.Text = result.Error ?? "Giris basarisiz";
                MessageBox.Show(result.Error ?? "Giris basarisiz", "Giris",
                    MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            _pendingUser = user;
            _pendingPass = pass;

            // Tek firma ise doğrudan bağlan
            if (result.Firms.Count == 1)
            {
                _identify = result;
                _firms.Items.Clear();
                _firms.Items.Add(result.Firms[0]);
                _firms.SelectedIndex = 0;
                await DoSelectFirmAsync().ConfigureAwait(true);
                return;
            }

            ShowFirmsStep(result);
        }
        finally
        {
            UseWaitCursor = false;
        }
    }

    private async Task DoSelectFirmAsync()
    {
        if (_firms.SelectedItem is not FirmChoice firm)
        {
            MessageBox.Show("Lutfen bir firma/sube secin.", "Secim",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        var hubPort = int.TryParse(_apiPort.Text.Trim(), out var p) ? p : 8000;
        var targetBase = ApiClient.NormalizeBaseUrl(firm.ApiBaseUrl, hubPort);

        _status.Text = $"Baglaniyor: {firm.FirmCode}...";
        UseWaitCursor = true;
        try
        {
            var (ok, healthMsg) = await ApiClient.HealthAtAsync(targetBase).ConfigureAwait(true);
            if (!ok)
            {
                _status.Text = healthMsg;
                MessageBox.Show(
                    $"Secilen API yanit vermiyor:\n{targetBase}\n\n{healthMsg}",
                    "API yok",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning);
                return;
            }

            var result = await ApiClient.LogoLoginAtAsync(
                    targetBase,
                    firm.FirmCode,
                    _pendingUser,
                    _pendingPass,
                    firm.FirmNo,
                    firm.Period)
                .ConfigureAwait(true);

            if (!result.Success || string.IsNullOrWhiteSpace(result.AccessToken))
            {
                _status.Text = result.Error ?? "Baglanti basarisiz";
                MessageBox.Show(result.Error ?? "Baglanti basarisiz", "Giris",
                    MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            FirmRegistry.SaveSession(new UserSession
            {
                AccessToken = result.AccessToken!,
                FirmCode = result.FirmCode ?? firm.FirmCode,
                Username = result.Username ?? _pendingUser,
                DisplayName = result.DisplayName ?? _pendingUser,
                ApiBaseUrl = result.ApiBaseUrl ?? targetBase,
                LoggedInAt = DateTimeOffset.UtcNow,
            });

            var method = string.IsNullOrWhiteSpace(result.AuthMethod) ? "" : $" ({result.AuthMethod})";
            _status.Text = $"Oturum acildi{method}";
            MessageBox.Show(
                $"Giris basarili.\n\nFirma: {result.FirmName ?? result.FirmCode}\n" +
                $"API: {result.ApiBaseUrl ?? targetBase}\n" +
                $"Kullanici: {result.DisplayName}\n\n" +
                "JWT yerel oturuma kaydedildi.",
                "Oturum",
                MessageBoxButtons.OK,
                MessageBoxIcon.Information);
        }
        finally
        {
            UseWaitCursor = false;
        }
    }

    /// <summary>Yerel :port once; sonra profil / .env PUBLIC_API_URL (lanly.app).</summary>
    private static List<string> HubBaseCandidates(int port)
    {
        var list = new List<string>();
        void Add(string? u)
        {
            var s = (u ?? "").Trim().TrimEnd('/');
            if (string.IsNullOrWhiteSpace(s)) return;
            if (!s.StartsWith("http", StringComparison.OrdinalIgnoreCase)) return;
            if (list.Any(x => string.Equals(x, s, StringComparison.OrdinalIgnoreCase))) return;
            list.Add(s);
        }

        Add(ApiClient.LocalBaseUrl(port));
        try
        {
            var profile = FirmRegistry.LoadProfile();
            Add(profile?.ExfinApiUrl);
            var envPath = Path.Combine(ServiceHelper.InstallDir, ".env");
            if (File.Exists(envPath))
            {
                foreach (var line in File.ReadAllLines(envPath))
                {
                    var t = line.Trim();
                    foreach (var key in new[] { "PUBLIC_API_URL=", "EXFIN_PUBLIC_API_URL=" })
                    {
                        if (!t.StartsWith(key, StringComparison.OrdinalIgnoreCase)) continue;
                        Add(t[key.Length..].Trim().Trim('"'));
                    }
                }
            }
        }
        catch
        {
            // ignore
        }
        return list;
    }

    private static string? TryReadApiPortFromEnv()
    {
        try
        {
            var envPath = Path.Combine(ServiceHelper.InstallDir, ".env");
            if (!File.Exists(envPath)) return null;
            foreach (var line in File.ReadAllLines(envPath))
            {
                var t = line.Trim();
                if (t.StartsWith("API_PORT=", StringComparison.OrdinalIgnoreCase))
                    return t["API_PORT=".Length..].Trim().Trim('"');
                if (t.StartsWith("PORT=", StringComparison.OrdinalIgnoreCase))
                    return t["PORT=".Length..].Trim().Trim('"');
            }
        }
        catch
        {
            // ignore
        }
        return null;
    }

    private static int AddField(Panel panel, string label, TextBox box, int y, bool password = false)
    {
        var lbl = new Label { Text = label, Location = new Point(0, y + 5), Size = new Size(130, 22) };
        UiTheme.StyleLabel(lbl, muted: true);
        box.Location = new Point(140, y);
        box.Width = 300;
        if (password) box.UseSystemPasswordChar = true;
        UiTheme.StyleTextBox(box);
        panel.Controls.Add(lbl);
        panel.Controls.Add(box);
        return y + 42;
    }
}
