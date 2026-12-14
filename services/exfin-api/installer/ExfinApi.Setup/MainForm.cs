using System.Drawing;
using System.Windows.Forms;

namespace ExfinApi.Setup;

public sealed class MainForm : Form
{
    private readonly TextBox _mssqlHost = new();
    private readonly TextBox _mssqlPort = new();
    private readonly TextBox _mssqlDb = new();
    private readonly TextBox _mssqlUser = new();
    private readonly TextBox _mssqlPass = new();
    private readonly TextBox _driver = new();
    private readonly CheckBox _objEnabled = new();
    private readonly TextBox _dllPath = new();
    private readonly TextBox _exePath = new();
    private readonly TextBox _progId = new();
    private readonly TextBox _apiPort = new();
    private readonly TextBox _firm = new();
    private readonly TextBox _period = new();
    private readonly CheckBox _installSvc = new();
    private readonly Label _status = new();

    public MainForm()
    {
        Text = "EXFIN Insight API — Veri sunucusu kurulumu";
        Size = new Size(720, 640);
        MinimumSize = new Size(640, 560);
        StartPosition = FormStartPosition.CenterScreen;
        UiTheme.ApplyForm(this);

        var header = new Panel { Dock = DockStyle.Top, Height = 78 };
        UiTheme.StylePanel(header);
        var title = new Label
        {
            Text = "EXFIN Insight API Setup",
            Font = new Font("Segoe UI Semibold", 14F, FontStyle.Bold),
            AutoSize = true,
            Location = new Point(20, 14),
        };
        UiTheme.StyleLabel(title);
        var sub = new Label
        {
            Text = "Bu paket ERP / MSSQL sunucusuna kurulur. BI istemcisi ayri makinede API URL ile baglanir.",
            AutoSize = false,
            Size = new Size(660, 32),
            Location = new Point(20, 42),
        };
        UiTheme.StyleLabel(sub, muted: true);
        header.Controls.Add(title);
        header.Controls.Add(sub);

        var tabs = new TabControl { Dock = DockStyle.Fill, Padding = new Point(12, 8) };
        tabs.TabPages.Add(BuildMssqlTab());
        tabs.TabPages.Add(BuildObjectTab());
        tabs.TabPages.Add(BuildApiTab());

        var footer = new Panel { Dock = DockStyle.Bottom, Height = 72 };
        UiTheme.StylePanel(footer);
        _status.AutoSize = false;
        _status.Location = new Point(16, 12);
        _status.Size = new Size(440, 48);
        UiTheme.StyleLabel(_status, muted: true);
        var detectedIp = ServiceHelper.GetPreferredIPv4();
        _status.Text = $"Kurulum dizini: {ServiceHelper.InstallDir}\nAlgilanan IP: {detectedIp}";

        var btnSave = new Button { Text = "Kaydet ve kur", Width = 140, Location = new Point(540, 18) };
        UiTheme.StylePrimaryButton(btnSave);
        btnSave.Click += (_, _) => SaveAndInstall();

        var btnTest = new Button { Text = "MSSQL test", Width = 110, Location = new Point(420, 18) };
        UiTheme.StyleSecondaryButton(btnTest);
        btnTest.Click += (_, _) => TestMssql();

        footer.Controls.Add(_status);
        footer.Controls.Add(btnTest);
        footer.Controls.Add(btnSave);

        Controls.Add(tabs);
        Controls.Add(footer);
        Controls.Add(header);

        // Defaults
        _mssqlHost.Text = "127.0.0.1";
        _mssqlPort.Text = "1433";
        _mssqlUser.Text = "sa";
        _driver.Text = "ODBC Driver 17 for SQL Server";
        _progId.Text = "Logo.Object";
        _apiPort.Text = "8000";
        _firm.Text = "001";
        _period.Text = "01";
        _installSvc.Checked = true;
    }

    private TabPage BuildMssqlTab()
    {
        var page = new TabPage("1. MSSQL");
        page.BackColor = UiTheme.Background;
        var panel = new Panel { Dock = DockStyle.Fill, Padding = new Padding(16) };
        var y = 8;
        y = AddField(panel, "Host", _mssqlHost, y);
        y = AddField(panel, "Port", _mssqlPort, y);
        y = AddField(panel, "Database", _mssqlDb, y);
        y = AddField(panel, "Kullanici", _mssqlUser, y);
        y = AddField(panel, "Sifre", _mssqlPass, y, password: true);
        y = AddField(panel, "ODBC Driver", _driver, y);
        page.Controls.Add(panel);
        return page;
    }

    private TabPage BuildObjectTab()
    {
        var page = new TabPage("2. Object DLL");
        page.BackColor = UiTheme.Background;
        var panel = new Panel { Dock = DockStyle.Fill, Padding = new Padding(16) };

        _objEnabled.Text = "Logo Object etkin (opsiyonel)";
        _objEnabled.Location = new Point(8, 8);
        _objEnabled.AutoSize = true;
        UiTheme.StyleCheckBox(_objEnabled);
        panel.Controls.Add(_objEnabled);

        var y = 40;
        y = AddPathField(panel, "DLL yolu", _dllPath, y, "DLL|*.dll|Tum|*.*", "Logo Object DLL secin");
        y = AddPathField(panel, "EXE yolu", _exePath, y, "EXE|*.exe|Tum|*.*", "Logo Object EXE secin");
        y = AddField(panel, "ProgID", _progId, y);

        var hint = new Label
        {
            Text = "Ornek: C:\\Logo\\Objects\\LogoObjects.dll  — API havuz sorgulari yine MSSQL kullanir.",
            Location = new Point(8, y + 8),
            Size = new Size(640, 40),
        };
        UiTheme.StyleLabel(hint, muted: true);
        panel.Controls.Add(hint);

        page.Controls.Add(panel);
        return page;
    }

    private TabPage BuildApiTab()
    {
        var page = new TabPage("3. API & servis");
        page.BackColor = UiTheme.Background;
        var panel = new Panel { Dock = DockStyle.Fill, Padding = new Padding(16) };
        var y = 8;
        y = AddField(panel, "API port", _apiPort, y);
        y = AddField(panel, "Firma no", _firm, y);
        y = AddField(panel, "Donem", _period, y);

        _installSvc.Text = "Windows Service kur (ExfinApi / NSSM veya sc)";
        _installSvc.Location = new Point(8, y + 12);
        _installSvc.AutoSize = true;
        UiTheme.StyleCheckBox(_installSvc);
        panel.Controls.Add(_installSvc);

        var tipUrl = ServiceHelper.FormatClientApiUrl(8000);
        var tip = new Label
        {
            Text = $"Kurulum sonrasi BI istemci:\nVITE_EXFIN_API_URL={tipUrl}",
            Location = new Point(8, y + 48),
            Size = new Size(640, 48),
        };
        UiTheme.StyleLabel(tip, muted: true);
        panel.Controls.Add(tip);

        page.Controls.Add(panel);
        return page;
    }

    private static int AddField(Panel panel, string label, TextBox box, int y, bool password = false)
    {
        var lbl = new Label { Text = label, Location = new Point(8, y + 4), Size = new Size(110, 22) };
        UiTheme.StyleLabel(lbl, muted: true);
        box.Location = new Point(120, y);
        box.Width = 480;
        if (password) box.UseSystemPasswordChar = true;
        UiTheme.StyleTextBox(box);
        panel.Controls.Add(lbl);
        panel.Controls.Add(box);
        return y + 36;
    }

    private static int AddPathField(Panel panel, string label, TextBox box, int y, string filter, string title)
    {
        var lbl = new Label { Text = label, Location = new Point(8, y + 4), Size = new Size(110, 22) };
        UiTheme.StyleLabel(lbl, muted: true);
        box.Location = new Point(120, y);
        box.Width = 400;
        UiTheme.StyleTextBox(box);

        var browse = new Button { Text = "Gozat…", Location = new Point(530, y), Width = 70, Height = 28 };
        UiTheme.StyleSecondaryButton(browse);
        browse.Height = 28;
        browse.Click += (_, _) =>
        {
            using var dlg = new OpenFileDialog { Title = title, Filter = filter };
            if (dlg.ShowDialog() == DialogResult.OK)
                box.Text = dlg.FileName;
        };

        panel.Controls.Add(lbl);
        panel.Controls.Add(box);
        panel.Controls.Add(browse);
        return y + 36;
    }

    private void TestMssql()
    {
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

    private void SaveAndInstall()
    {
        if (string.IsNullOrWhiteSpace(_mssqlHost.Text) || string.IsNullOrWhiteSpace(_mssqlDb.Text))
        {
            MessageBox.Show("MSSQL host ve database zorunlu.", "Eksik", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        if (_objEnabled.Checked)
        {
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

        var installDir = ServiceHelper.InstallDir;
        var envPath = Path.Combine(installDir, ".env");
        var updates = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["SETUP_COMPLETED"] = "true",
            ["API_HOST"] = "0.0.0.0",
            ["API_PORT"] = apiPort.ToString(),
            ["PORT"] = apiPort.ToString(),
            ["MSSQL_HOST"] = _mssqlHost.Text.Trim(),
            ["MSSQL_PORT"] = string.IsNullOrWhiteSpace(_mssqlPort.Text) ? "1433" : _mssqlPort.Text.Trim(),
            ["MSSQL_DATABASE"] = _mssqlDb.Text.Trim(),
            ["MSSQL_USER"] = _mssqlUser.Text.Trim(),
            ["MSSQL_PASSWORD"] = _mssqlPass.Text,
            ["MSSQL_DRIVER"] = _driver.Text.Trim(),
            ["MSSQL_ENCRYPT"] = "false",
            ["MSSQL_TRUST_SERVER_CERTIFICATE"] = "true",
            ["LOGO_OBJECT_ENABLED"] = _objEnabled.Checked ? "true" : "false",
            ["LOGO_OBJECT_DLL_PATH"] = _dllPath.Text.Trim(),
            ["LOGO_OBJECT_EXE_PATH"] = _exePath.Text.Trim(),
            ["LOGO_OBJECT_PROGID"] = string.IsNullOrWhiteSpace(_progId.Text) ? "Logo.Object" : _progId.Text.Trim(),
            ["LOGO_OBJECT_MODE"] = "auto",
            ["DEFAULT_FIRM_NO"] = string.IsNullOrWhiteSpace(_firm.Text) ? "001" : _firm.Text.Trim(),
            ["DEFAULT_PERIOD"] = string.IsNullOrWhiteSpace(_period.Text) ? "01" : _period.Text.Trim(),
            ["FIRM_NO"] = string.IsNullOrWhiteSpace(_firm.Text) ? "001" : _firm.Text.Trim(),
            ["PERIOD"] = string.IsNullOrWhiteSpace(_period.Text) ? "01" : _period.Text.Trim(),
            ["ALLOW_ENV_CONNECTION_FALLBACK"] = "true",
            ["CORS_ORIGINS"] = "*",
        };

        try
        {
            EnvWriter.Merge(envPath, updates);
            Directory.CreateDirectory(Path.Combine(installDir, "data"));
            Directory.CreateDirectory(Path.Combine(installDir, "logs"));
            File.WriteAllText(Path.Combine(installDir, "data", "setup.completed"), "ok\n");
        }
        catch (Exception ex)
        {
            MessageBox.Show("env yazilamadi: " + ex.Message, "Hata", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }

        _status.Text = "BI istemci adresi (kamu IP) cozuluyor...";
        Application.DoEvents();
        var clientUrl = ServiceHelper.FormatClientApiUrl(apiPort);
        var hostNote = ServiceHelper.LastHostWasPublic
            ? "Kamu IP kullanildi."
            : "Kamu IP alinamadi; yerel IPv4 kullanildi.";
        var firewallNote =
            $"Not: Dis erisim icin Windows Firewall / router'da {apiPort} portunun acik olmasi gerekebilir.";
        var msg =
            $".env kaydedildi:\n{envPath}\n\nBI istemci:\nVITE_EXFIN_API_URL={clientUrl}\n({hostNote})\n\n{firewallNote}\n";

        if (_installSvc.Checked)
        {
            _status.Text = "Windows Service kuruluyor...";
            Application.DoEvents();
            var (ok, detail) = ServiceHelper.InstallAndStart(apiPort);
            msg += "\n" + detail;
            _status.Text = ok
                ? $"Servis kuruldu. VITE_EXFIN_API_URL={clientUrl}"
                : $"Servis uyarisi - .env kayitli. VITE_EXFIN_API_URL={clientUrl}";
            MessageBox.Show(msg, ok ? "Kurulum tamam" : "Kurulum (uyari)", MessageBoxButtons.OK,
                ok ? MessageBoxIcon.Information : MessageBoxIcon.Warning);
        }
        else
        {
            _status.Text = $".env kaydedildi (servis atlandi). VITE_EXFIN_API_URL={clientUrl}";
            MessageBox.Show(msg + "\nServis atlandi. Elle: install-service.ps1 veya python run.py",
                "Kaydedildi", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
    }
}
