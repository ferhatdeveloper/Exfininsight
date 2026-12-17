using System.Drawing;
using System.Windows.Forms;

namespace ExfinApi.Setup;

/// <summary>
/// Tek dataset / entegrasyon kaydı (Integrations → Add / Edit benzeri).
/// </summary>
public sealed class ConnectionEditForm : Form
{
    private readonly TextBox _name = new();
    private readonly TextBox _code = new();
    private readonly TextBox _host = new();
    private readonly TextBox _port = new();
    private readonly TextBox _database = new();
    private readonly TextBox _user = new();
    private readonly TextBox _pass = new();
    private readonly TextBox _driver = new();
    private readonly TextBox _firmNo = new();
    private readonly TextBox _period = new();
    private readonly TextBox _logoUser = new();
    private readonly TextBox _logoPass = new();
    private readonly TextBox _apiBase = new();
    private readonly CheckBox _isDefault = new();
    private readonly ComboBox _type = new();
    private readonly Label _status = new();
    private readonly LocalConnection _draft;
    private readonly bool _codeLocked;

    public LocalConnection? Result { get; private set; }

    public ConnectionEditForm(LocalConnection? existing = null, bool lockTenantCode = false)
    {
        _draft = existing is null
            ? new LocalConnection()
            : Clone(existing);
        _codeLocked = lockTenantCode && !string.IsNullOrWhiteSpace(_draft.TenantCode);

        Text = existing is null ? "Entegrasyon ekle" : "Entegrasyon duzenle";
        Size = new Size(560, 640);
        MinimumSize = new Size(520, 580);
        StartPosition = FormStartPosition.CenterParent;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        MinimizeBox = false;
        UiTheme.ApplyForm(this);

        var header = UiTheme.CreateHeader(
            "Entegrasyon bilgisi",
            "Tek Hub API altinda ayri MSSQL dataset (LOGO2026 / LOGO2025). Farkli host = yeni satir.",
            ClientSize.Width);

        var body = new Panel
        {
            Dock = DockStyle.Fill,
            Padding = new Padding(16, 8, 16, 8),
            AutoScroll = true,
            BackColor = UiTheme.Background,
        };

        var group = UiTheme.CreateGroup("Baglanti");
        group.Dock = DockStyle.Top;
        group.Height = 480;
        group.Padding = new Padding(12, 20, 12, 12);

        var y = 28;
        y = AddField(group, "Ad", _name, y);
        y = AddField(group, "Kod (tenant)", _code, y);
        _type.DropDownStyle = ComboBoxStyle.DropDownList;
        _type.Items.AddRange(new object[] { "TigerWings", "Tiger", "GO", "Other" });
        _type.SelectedIndex = 0;
        y = AddCombo(group, "Tip", _type, y);
        y = AddField(group, "Sunucu", _host, y);
        _host.PlaceholderText = "127.0.0.1 veya 192.168.1.10";
        y = AddField(group, "Port", _port, y);
        y = AddField(group, "Veritabani", _database, y);
        _database.PlaceholderText = "LOGO2026 veya LOGO2025";
        y = AddField(group, "SQL kullanici", _user, y);
        y = AddField(group, "SQL sifre", _pass, y, password: true);
        y = AddField(group, "ODBC Driver", _driver, y);
        y = AddField(group, "Firma no", _firmNo, y);
        y = AddField(group, "Donem", _period, y);
        y = AddField(group, "Logo kullanici", _logoUser, y);
        y = AddField(group, "Logo sifre", _logoPass, y, password: true);
        y = AddField(group, "API URL (opsiyonel)", _apiBase, y);

        _isDefault.Text = "Varsayilan dataset (.env MSSQL_*)";
        _isDefault.Location = new Point(134, y);
        _isDefault.AutoSize = true;
        UiTheme.StyleCheckBox(_isDefault);
        group.Controls.Add(_isDefault);

        body.Controls.Add(group);

        var footer = UiTheme.CreateFooter(72);
        _status.Location = new Point(16, 20);
        _status.Size = new Size(220, 36);
        UiTheme.StyleLabel(_status, muted: true);

        var btnTest = new Button { Text = "Baglantiyi test et", Width = 130, Location = new Point(240, 18) };
        UiTheme.StyleSecondaryButton(btnTest);
        btnTest.Click += (_, _) => TestConnection();

        var btnCancel = new Button { Text = "Iptal", Width = 80, Location = new Point(378, 18), DialogResult = DialogResult.Cancel };
        UiTheme.StyleSecondaryButton(btnCancel);

        var btnSave = new Button { Text = "Kaydet", Width = 90, Location = new Point(466, 18) };
        UiTheme.StylePrimaryButton(btnSave);
        btnSave.Click += (_, _) => Save();

        footer.Controls.Add(_status);
        footer.Controls.Add(btnTest);
        footer.Controls.Add(btnCancel);
        footer.Controls.Add(btnSave);

        Controls.Add(body);
        Controls.Add(footer);
        Controls.Add(header);
        AcceptButton = btnSave;
        CancelButton = btnCancel;

        LoadDraft();
        if (!_codeLocked)
        {
            _name.TextChanged += (_, _) =>
            {
                if (_code.Tag as string == "manual") return;
                _code.Text = FirmRegistry.SuggestCodeFromName(_name.Text);
            };
            _code.TextChanged += (_, _) =>
            {
                if (_code.Focused) _code.Tag = "manual";
            };
        }
        else
        {
            _code.ReadOnly = true;
            _code.BackColor = UiTheme.Panel;
        }
    }

    private void LoadDraft()
    {
        _name.Text = _draft.Name;
        _code.Text = _draft.TenantCode;
        var tip = string.IsNullOrWhiteSpace(_draft.IntegrationType) ? "TigerWings" : _draft.IntegrationType;
        var idx = _type.Items.IndexOf(tip);
        _type.SelectedIndex = idx >= 0 ? idx : 0;
        _host.Text = string.IsNullOrWhiteSpace(_draft.MssqlHost) ? "127.0.0.1" : _draft.MssqlHost;
        _port.Text = _draft.MssqlPort > 0 ? _draft.MssqlPort.ToString() : "1433";
        _database.Text = _draft.MssqlDatabase;
        _user.Text = string.IsNullOrWhiteSpace(_draft.MssqlUser) ? "sa" : _draft.MssqlUser;
        _pass.Text = _draft.MssqlPassword;
        _driver.Text = string.IsNullOrWhiteSpace(_draft.MssqlDriver)
            ? "ODBC Driver 17 for SQL Server"
            : _draft.MssqlDriver;
        _firmNo.Text = string.IsNullOrWhiteSpace(_draft.FirmNo) ? "001" : _draft.FirmNo;
        _period.Text = string.IsNullOrWhiteSpace(_draft.Period) ? "01" : _draft.Period;
        _logoUser.Text = string.IsNullOrWhiteSpace(_draft.LogoUsername)
            ? DefaultLoginCredentials.LogoUsername
            : _draft.LogoUsername;
        _logoPass.Text = string.IsNullOrEmpty(_draft.LogoPassword)
            ? DefaultLoginCredentials.LogoPassword
            : _draft.LogoPassword;
        _apiBase.Text = _draft.ApiBaseUrl;
        _isDefault.Checked = _draft.IsDefault;
    }

    private LocalConnection BuildFromForm()
    {
        if (!int.TryParse(_port.Text.Trim(), out var port)) port = 1433;
        var code = FirmRegistry.NormalizeFirmCode(_code.Text);
        if (code.Length < 2)
            code = FirmRegistry.SuggestCodeFromName(_name.Text);
        return new LocalConnection
        {
            Id = string.IsNullOrWhiteSpace(_draft.Id) ? Guid.NewGuid().ToString("D") : _draft.Id,
            TenantCode = code,
            Name = _name.Text.Trim(),
            FirmNo = string.IsNullOrWhiteSpace(_firmNo.Text) ? "001" : _firmNo.Text.Trim(),
            Period = string.IsNullOrWhiteSpace(_period.Text) ? "01" : _period.Text.Trim(),
            MssqlHost = _host.Text.Trim(),
            MssqlPort = port,
            MssqlDatabase = _database.Text.Trim(),
            MssqlUser = _user.Text.Trim(),
            MssqlPassword = _pass.Text,
            MssqlDriver = string.IsNullOrWhiteSpace(_driver.Text)
                ? "ODBC Driver 17 for SQL Server"
                : _driver.Text.Trim(),
            LogoUsername = string.IsNullOrWhiteSpace(_logoUser.Text)
                ? DefaultLoginCredentials.LogoUsername
                : _logoUser.Text.Trim(),
            LogoPassword = string.IsNullOrEmpty(_logoPass.Text)
                ? DefaultLoginCredentials.LogoPassword
                : _logoPass.Text,
            ApiBaseUrl = _apiBase.Text.Trim().TrimEnd('/'),
            IntegrationType = _type.SelectedItem?.ToString() ?? "TigerWings",
            IsActive = true,
            IsDefault = _isDefault.Checked,
            LastTestAt = _draft.LastTestAt,
            LastTestStatus = _draft.LastTestStatus,
        };
    }

    private void TestConnection()
    {
        var c = BuildFromForm();
        if (string.IsNullOrWhiteSpace(c.MssqlHost) || string.IsNullOrWhiteSpace(c.MssqlDatabase))
        {
            MessageBox.Show("Host ve veritabani zorunlu.", "Eksik", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        Cursor = Cursors.WaitCursor;
        _status.Text = "Test ediliyor...";
        try
        {
            var (ok, msg) = ServiceHelper.TestMssql(
                c.MssqlHost, c.MssqlPort, c.MssqlDatabase, c.MssqlUser, c.MssqlPassword, c.MssqlDriver);
            _status.Text = ok ? "Baglanti OK" : Trunc(msg, 80);
            MessageBox.Show(msg, ok ? "Test OK" : "Test basarisiz", MessageBoxButtons.OK,
                ok ? MessageBoxIcon.Information : MessageBoxIcon.Warning);
        }
        finally
        {
            Cursor = Cursors.Default;
        }
    }

    private void Save()
    {
        var c = BuildFromForm();
        if (string.IsNullOrWhiteSpace(c.Name))
        {
            MessageBox.Show("Ad zorunlu.", "Eksik", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        if (c.TenantCode.Length < 2)
        {
            MessageBox.Show("Kod en az 2 karakter olmali.", "Eksik", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        if (string.IsNullOrWhiteSpace(c.MssqlHost) || string.IsNullOrWhiteSpace(c.MssqlDatabase))
        {
            MessageBox.Show("Host ve veritabani zorunlu.", "Eksik", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        if (string.IsNullOrWhiteSpace(c.MssqlUser))
        {
            MessageBox.Show("SQL kullanici zorunlu.", "Eksik", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        Cursor = Cursors.WaitCursor;
        try
        {
            var (ok, msg) = ServiceHelper.TestMssql(
                c.MssqlHost, c.MssqlPort, c.MssqlDatabase, c.MssqlUser, c.MssqlPassword, c.MssqlDriver);
            if (!ok)
            {
                MessageBox.Show(
                    "SQL dogru degil — kayit yok.\n\n" + msg,
                    "MSSQL",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
                return;
            }
            c.LastTestAt = DateTimeOffset.UtcNow.ToString("O");
            c.LastTestStatus = "ok";
            Result = c;
            DialogResult = DialogResult.OK;
            Close();
        }
        finally
        {
            Cursor = Cursors.Default;
        }
    }

    private static LocalConnection Clone(LocalConnection c) => new()
    {
        Id = c.Id,
        TenantCode = c.TenantCode,
        Name = c.Name,
        FirmNo = c.FirmNo,
        Period = c.Period,
        MssqlHost = c.MssqlHost,
        MssqlPort = c.MssqlPort,
        MssqlDatabase = c.MssqlDatabase,
        MssqlUser = c.MssqlUser,
        MssqlPassword = c.MssqlPassword,
        MssqlDriver = c.MssqlDriver,
        LogoUsername = c.LogoUsername,
        LogoPassword = c.LogoPassword,
        ApiBaseUrl = c.ApiBaseUrl,
        IntegrationType = c.IntegrationType,
        IsActive = c.IsActive,
        IsDefault = c.IsDefault,
        LastTestAt = c.LastTestAt,
        LastTestStatus = c.LastTestStatus,
    };

    private static int AddField(Control parent, string label, TextBox box, int y, bool password = false)
    {
        var lbl = new Label { Text = label, Location = new Point(16, y + 4), AutoSize = true };
        UiTheme.StyleLabel(lbl, muted: true);
        box.Location = new Point(134, y);
        box.Width = 340;
        if (password) box.UseSystemPasswordChar = true;
        UiTheme.StyleTextBox(box);
        parent.Controls.Add(lbl);
        parent.Controls.Add(box);
        return y + 36;
    }

    private static int AddCombo(Control parent, string label, ComboBox box, int y)
    {
        var lbl = new Label { Text = label, Location = new Point(16, y + 4), AutoSize = true };
        UiTheme.StyleLabel(lbl, muted: true);
        box.Location = new Point(134, y);
        box.Width = 200;
        UiTheme.StyleComboBox(box);
        parent.Controls.Add(lbl);
        parent.Controls.Add(box);
        return y + 36;
    }

    private static string Trunc(string s, int n) =>
        string.IsNullOrEmpty(s) ? "" : (s.Length <= n ? s : s[..n] + "…");
}
