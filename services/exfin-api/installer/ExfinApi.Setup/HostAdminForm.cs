using System.Drawing;
using System.Text.Json;
using System.Windows.Forms;

namespace ExfinApi.Setup;

/// <summary>
/// Windows sunucu yonetimi: oturum, servis, yeniden baslatma, sifre, programlar, performans.
/// Yikici islemler onay ister. API tarafinda admin JWT / API_KEY zorunlu.
/// </summary>
public sealed class HostAdminForm : Form
{
    private readonly Label _authHint = new();
    private readonly Label _status = new();
    private readonly ListView _sessions = new();
    private readonly ListView _programs = new();
    private readonly ListView _services = new();
    private readonly ListView _procs = new();
    private readonly TextBox _progFilter = new();
    private readonly TextBox _svcFilter = new();
    private List<ServiceRow> _allServices = new();
    private readonly Label _perfCpu = new();
    private readonly Label _perfRam = new();
    private readonly Label _perfDisk = new();
    private readonly Label _perfUp = new();
    private readonly ComboBox _users = new();
    private readonly TextBox _newPass = new();
    private readonly TextBox _newPass2 = new();
    private HostAdminClient.Auth _auth;
    private List<ProgramRow> _allPrograms = new();

    private sealed class ProgramRow
    {
        public string Name { get; set; } = "";
        public string Version { get; set; } = "";
        public string Publisher { get; set; } = "";
        public string Arch { get; set; } = "";
        public string InstallDate { get; set; } = "";
    }

    private sealed class ServiceRow
    {
        public string Name { get; set; } = "";
        public string DisplayName { get; set; } = "";
        public string Status { get; set; } = "";
        public string StartType { get; set; } = "";
        public bool Critical { get; set; }
        public bool ApiSelf { get; set; }
    }

    public HostAdminForm()
    {
        _auth = HostAdminClient.ResolveLocalAuth();
        Text = "EXFIN API — Sunucu yonetimi";
        Size = new Size(980, 720);
        MinimumSize = new Size(900, 640);
        StartPosition = FormStartPosition.CenterParent;
        UiTheme.ApplyForm(this);

        var header = UiTheme.CreateHeader(
            "Windows sunucu yonetimi",
            "Oturum, servis restart, sunucu restart, yerel sifre, programlar, performans. Admin kimligi zorunlu.",
            ClientSize.Width);

        var tabs = new TabControl { Dock = DockStyle.Fill };
        UiTheme.StyleTab(tabs);
        tabs.TabPages.Add(BuildSessionTab());
        tabs.TabPages.Add(BuildServiceTab());
        tabs.TabPages.Add(BuildPerfTab());
        tabs.TabPages.Add(BuildProgramTab());
        tabs.TabPages.Add(BuildMaintainTab());

        var footer = UiTheme.CreateFooter(64);
        _status.Location = new Point(20, 18);
        _status.Size = new Size(620, 32);
        UiTheme.StyleLabel(_status, muted: true);
        var btnClose = new Button { Text = "Kapat", Width = 90, Location = new Point(850, 14) };
        UiTheme.StyleSecondaryButton(btnClose);
        btnClose.Click += (_, _) => Close();
        footer.Controls.Add(_status);
        footer.Controls.Add(btnClose);

        Controls.Add(tabs);
        Controls.Add(footer);
        Controls.Add(header);

        Shown += async (_, _) =>
        {
            await EnsureAuthAsync().ConfigureAwait(true);
            await RefreshSessionsAsync().ConfigureAwait(true);
        };
    }

    private TabPage BuildSessionTab()
    {
        var page = new TabPage("Oturumlar");
        UiTheme.StyleTabPage(page);
        var hint = UiTheme.CreateSectionHint(
            "Task Manager benzeri: bagli Windows kullanicilari. Oturum 0 (servisler) korunur. Kes = RDP baglantisini kopar; Kapat = sign out.",
            900);
        hint.Location = new Point(12, 8);
        hint.Size = new Size(920, 36);

        _sessions.Location = new Point(12, 48);
        _sessions.Size = new Size(920, 430);
        _sessions.View = View.Details;
        _sessions.FullRowSelect = true;
        _sessions.GridLines = true;
        _sessions.HideSelection = false;
        _sessions.Columns.Add("ID", 50);
        _sessions.Columns.Add("Kullanici", 220);
        _sessions.Columns.Add("Oturum", 160);
        _sessions.Columns.Add("Durum", 110);
        _sessions.Columns.Add("Koruma", 90);

        var btnRefresh = MakeBtn("Yenile", 12, 490, 100);
        btnRefresh.Click += async (_, _) => await RefreshSessionsAsync().ConfigureAwait(true);
        var btnKick = MakeBtn("Baglantiyi kes", 120, 490, 130);
        btnKick.Click += async (_, _) => await SessionActionAsync("disconnect").ConfigureAwait(true);
        var btnLogoff = MakeBtn("Oturumu kapat", 258, 490, 130);
        btnLogoff.Click += async (_, _) => await SessionActionAsync("logoff").ConfigureAwait(true);

        page.Controls.Add(hint);
        page.Controls.Add(_sessions);
        page.Controls.Add(btnRefresh);
        page.Controls.Add(btnKick);
        page.Controls.Add(btnLogoff);
        return page;
    }

    private TabPage BuildServiceTab()
    {
        var page = new TabPage("Servisler");
        UiTheme.StyleTabPage(page);
        var hint = UiTheme.CreateSectionHint(
            "Windows hizmetleri: ad, gorunen ad, durum, baslatma tipi. Restart zorunlu; baslat/durdur ayni listeden. ExfinApi gecikmeli yenilenir. Kritik OS servisi ek onay ister.",
            900);
        hint.Location = new Point(12, 8);
        hint.Size = new Size(920, 36);

        _svcFilter.Location = new Point(12, 48);
        _svcFilter.Width = 360;
        UiTheme.StyleTextBox(_svcFilter);
        _svcFilter.PlaceholderText = "Servis adi / gorunen ad";
        _svcFilter.TextChanged += (_, _) => BindServices();

        _services.Location = new Point(12, 84);
        _services.Size = new Size(920, 394);
        _services.View = View.Details;
        _services.FullRowSelect = true;
        _services.GridLines = true;
        _services.HideSelection = false;
        _services.Columns.Add("Servis", 180);
        _services.Columns.Add("Gorunen ad", 280);
        _services.Columns.Add("Durum", 110);
        _services.Columns.Add("Baslatma", 90);
        _services.Columns.Add("Not", 120);

        var btnRefresh = MakeBtn("Yenile", 12, 490, 100);
        btnRefresh.Click += async (_, _) => await RefreshServicesAsync().ConfigureAwait(true);
        var btnStart = MakeBtn("Baslat", 120, 490, 90);
        btnStart.Click += async (_, _) => await ServiceActionAsync("start").ConfigureAwait(true);
        var btnStop = MakeBtn("Durdur", 218, 490, 90);
        btnStop.Click += async (_, _) => await ServiceActionAsync("stop").ConfigureAwait(true);
        var btnRestart = MakeBtn("Yeniden baslat", 316, 490, 140);
        btnRestart.Click += async (_, _) => await ServiceActionAsync("restart").ConfigureAwait(true);

        page.Controls.Add(hint);
        page.Controls.Add(_svcFilter);
        page.Controls.Add(_services);
        page.Controls.Add(btnRefresh);
        page.Controls.Add(btnStart);
        page.Controls.Add(btnStop);
        page.Controls.Add(btnRestart);
        return page;
    }

    private TabPage BuildPerfTab()
    {
        var page = new TabPage("Performans");
        UiTheme.StyleTabPage(page);
        foreach (var lbl in new[] { _perfCpu, _perfRam, _perfDisk, _perfUp })
        {
            lbl.AutoSize = false;
            lbl.Size = new Size(900, 22);
            UiTheme.StyleLabel(lbl);
        }
        _perfCpu.Location = new Point(12, 12);
        _perfRam.Location = new Point(12, 36);
        _perfDisk.Location = new Point(12, 60);
        _perfUp.Location = new Point(12, 84);
        _perfCpu.Text = "CPU: —";
        _perfRam.Text = "RAM: —";
        _perfDisk.Text = "Disk: —";
        _perfUp.Text = "Uptime: —";

        _procs.Location = new Point(12, 116);
        _procs.Size = new Size(920, 360);
        _procs.View = View.Details;
        _procs.FullRowSelect = true;
        _procs.GridLines = true;
        _procs.Columns.Add("PID", 70);
        _procs.Columns.Add("Islem", 280);
        _procs.Columns.Add("Bellek (MB)", 110);
        _procs.Columns.Add("Is parcacigi", 100);

        var btn = MakeBtn("Yenile", 12, 488, 100);
        btn.Click += async (_, _) => await RefreshPerfAsync().ConfigureAwait(true);

        page.Controls.Add(_perfCpu);
        page.Controls.Add(_perfRam);
        page.Controls.Add(_perfDisk);
        page.Controls.Add(_perfUp);
        page.Controls.Add(_procs);
        page.Controls.Add(btn);
        return page;
    }

    private TabPage BuildProgramTab()
    {
        var page = new TabPage("Programlar");
        UiTheme.StyleTabPage(page);
        var hint = UiTheme.CreateSectionHint(
            "Kayit defteri Uninstall (64-bit + 32-bit + kullanici). Filtre ile arayin.",
            900);
        hint.Location = new Point(12, 8);
        hint.Size = new Size(700, 24);

        _progFilter.Location = new Point(12, 36);
        _progFilter.Width = 360;
        UiTheme.StyleTextBox(_progFilter);
        _progFilter.PlaceholderText = "Program adi / yayinci";
        _progFilter.TextChanged += (_, _) => BindPrograms();

        _programs.Location = new Point(12, 72);
        _programs.Size = new Size(920, 406);
        _programs.View = View.Details;
        _programs.FullRowSelect = true;
        _programs.GridLines = true;
        _programs.Columns.Add("Program", 320);
        _programs.Columns.Add("Surum", 120);
        _programs.Columns.Add("Yayinci", 220);
        _programs.Columns.Add("Mimari", 70);
        _programs.Columns.Add("Kurulum", 90);

        var btn = MakeBtn("Yenile", 12, 488, 100);
        btn.Click += async (_, _) => await RefreshProgramsAsync().ConfigureAwait(true);

        page.Controls.Add(hint);
        page.Controls.Add(_progFilter);
        page.Controls.Add(_programs);
        page.Controls.Add(btn);
        return page;
    }

    private TabPage BuildMaintainTab()
    {
        var page = new TabPage("Bakim");
        UiTheme.StyleTabPage(page);

        _authHint.Location = new Point(12, 12);
        _authHint.Size = new Size(900, 40);
        UiTheme.StyleLabel(_authHint, muted: true);
        RefreshAuthHint();

        var btnLogin = MakeBtn("Admin giris", 12, 56, 120);
        btnLogin.Click += async (_, _) =>
        {
            await PromptAdminLoginAsync().ConfigureAwait(true);
            RefreshAuthHint();
        };

        var gPass = UiTheme.CreateGroup("Yerel Windows sifresi");
        gPass.Location = new Point(12, 108);
        gPass.Size = new Size(700, 180);

        var uLbl = new Label { Text = "Kullanici", Location = new Point(16, 36), Size = new Size(100, 22) };
        UiTheme.StyleLabel(uLbl, muted: true);
        _users.Location = new Point(130, 32);
        _users.Width = 260;
        _users.DropDownStyle = ComboBoxStyle.DropDown;
        UiTheme.StyleComboBox(_users);

        var p1 = new Label { Text = "Yeni sifre", Location = new Point(16, 76), Size = new Size(100, 22) };
        UiTheme.StyleLabel(p1, muted: true);
        _newPass.Location = new Point(130, 72);
        _newPass.Width = 260;
        _newPass.UseSystemPasswordChar = true;
        UiTheme.StyleTextBox(_newPass);

        var p2 = new Label { Text = "Tekrar", Location = new Point(16, 114), Size = new Size(100, 22) };
        UiTheme.StyleLabel(p2, muted: true);
        _newPass2.Location = new Point(130, 110);
        _newPass2.Width = 260;
        _newPass2.UseSystemPasswordChar = true;
        UiTheme.StyleTextBox(_newPass2);

        var btnUsers = MakeBtn("Kullanicilari yukle", 410, 30, 160);
        btnUsers.Click += async (_, _) => await RefreshUsersAsync().ConfigureAwait(true);
        var btnPass = MakeBtn("Sifreyi degistir", 410, 108, 160);
        btnPass.Click += async (_, _) => await ChangePasswordAsync().ConfigureAwait(true);

        gPass.Controls.Add(uLbl);
        gPass.Controls.Add(_users);
        gPass.Controls.Add(p1);
        gPass.Controls.Add(_newPass);
        gPass.Controls.Add(p2);
        gPass.Controls.Add(_newPass2);
        gPass.Controls.Add(btnUsers);
        gPass.Controls.Add(btnPass);

        var gRe = UiTheme.CreateGroup("Sunucuyu yeniden baslat");
        gRe.Location = new Point(12, 304);
        gRe.Size = new Size(700, 120);
        var reHint = UiTheme.CreateSectionHint(
            "Windows yeniden baslar. API ve Logo oturumlari kesilir. Onay olmadan calismaz. Gecikme 15 sn.",
            660);
        reHint.Location = new Point(16, 28);
        reHint.Size = new Size(660, 36);
        var btnRestart = MakeBtn("Sunucuyu yeniden baslat", 16, 70, 220);
        btnRestart.Click += async (_, _) => await RestartAsync().ConfigureAwait(true);
        gRe.Controls.Add(reHint);
        gRe.Controls.Add(btnRestart);

        page.Controls.Add(_authHint);
        page.Controls.Add(btnLogin);
        page.Controls.Add(gPass);
        page.Controls.Add(gRe);
        return page;
    }

    private static Button MakeBtn(string text, int x, int y, int w)
    {
        var b = new Button { Text = text, Location = new Point(x, y), Width = w };
        UiTheme.StyleSecondaryButton(b);
        return b;
    }

    private void RefreshAuthHint()
    {
        var hasJwt = !string.IsNullOrWhiteSpace(_auth.Bearer);
        var hasKey = !string.IsNullOrWhiteSpace(_auth.ApiKey);
        _authHint.Text =
            $"API: {_auth.BaseUrl}\n" +
            (hasJwt ? $"JWT: {_auth.Actor}" : "JWT: yok") +
            (hasKey ? "  ·  API_KEY: .env" : "  ·  API_KEY: yok") +
            "  —  Host uclari AUTH_REQUIRED kapali olsa da kimlik ister.";
    }

    private async Task EnsureAuthAsync()
    {
        _auth = HostAdminClient.ResolveLocalAuth();
        RefreshAuthHint();
        if (string.IsNullOrWhiteSpace(_auth.Bearer) && string.IsNullOrWhiteSpace(_auth.ApiKey))
            await PromptAdminLoginAsync().ConfigureAwait(true);
        RefreshAuthHint();
    }

    private async Task PromptAdminLoginAsync()
    {
        using var dlg = new Form
        {
            Text = "Admin giris",
            Size = new Size(420, 240),
            StartPosition = FormStartPosition.CenterParent,
            FormBorderStyle = FormBorderStyle.FixedDialog,
            MaximizeBox = false,
            MinimizeBox = false,
        };
        UiTheme.ApplyForm(dlg);
        var u = new TextBox { Location = new Point(120, 24), Width = 240 };
        var p = new TextBox { Location = new Point(120, 64), Width = 240, UseSystemPasswordChar = true };
        UiTheme.StyleTextBox(u);
        UiTheme.StyleTextBox(p);
        dlg.Controls.Add(new Label { Text = "Logo kullanici", Location = new Point(16, 28), AutoSize = true });
        dlg.Controls.Add(new Label { Text = "Sifre", Location = new Point(16, 68), AutoSize = true });
        dlg.Controls.Add(u);
        dlg.Controls.Add(p);
        var ok = new Button { Text = "Giris", DialogResult = DialogResult.OK, Location = new Point(200, 120), Width = 80 };
        var cancel = new Button { Text = "Iptal", DialogResult = DialogResult.Cancel, Location = new Point(290, 120), Width = 80 };
        UiTheme.StylePrimaryButton(ok);
        UiTheme.StyleSecondaryButton(cancel);
        dlg.Controls.Add(ok);
        dlg.Controls.Add(cancel);
        dlg.AcceptButton = ok;
        dlg.CancelButton = cancel;
        if (dlg.ShowDialog(this) != DialogResult.OK) return;

        var user = u.Text.Trim();
        var pass = p.Text;
        if (string.IsNullOrEmpty(user) || string.IsNullOrEmpty(pass))
        {
            MessageBox.Show("Kullanici ve sifre gerekli.", "Giris", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        var firm = FirmRegistry.LoadProfile()?.FirmCode
                   ?? HostAdminClient.ReadEnvValue("TENANT_CODE")
                   ?? "";
        if (string.IsNullOrWhiteSpace(firm))
        {
            MessageBox.Show("Firma kodu yok. Once kurulumu tamamlayin.", "Giris",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        _status.Text = "Admin dogrulaniyor...";
        var login = await ApiClient.LogoLoginAtAsync(_auth.BaseUrl, firm, user, pass).ConfigureAwait(true);
        if (!login.Success || string.IsNullOrWhiteSpace(login.AccessToken))
        {
            _status.Text = login.Error ?? "Giris basarisiz";
            MessageBox.Show(login.Error ?? "Giris basarisiz", "Giris",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }

        FirmRegistry.SaveSession(new UserSession
        {
            AccessToken = login.AccessToken!,
            FirmCode = login.FirmCode ?? firm,
            Username = login.Username ?? user,
            DisplayName = login.DisplayName ?? user,
            ApiBaseUrl = login.ApiBaseUrl ?? _auth.BaseUrl,
            LoggedInAt = DateTimeOffset.UtcNow,
        });
        _auth.Bearer = login.AccessToken;
        _auth.Actor = login.Username ?? user;
        _status.Text = "Admin oturumu acildi.";
    }

    private int? SelectedSessionId()
    {
        if (_sessions.SelectedItems.Count == 0) return null;
        if (int.TryParse(_sessions.SelectedItems[0].Text, out var id)) return id;
        return null;
    }

    private async Task RefreshSessionsAsync()
    {
        if (!await ProbeAsync().ConfigureAwait(true)) return;
        _status.Text = "Oturumlar aliniyor...";
        var (ok, body, status) = await HostAdminClient.SendAsync(_auth, HttpMethod.Get, "/api/v1/host/sessions")
            .ConfigureAwait(true);
        if (!ok)
        {
            _status.Text = HostAdminClient.ErrorMessage(body, status);
            return;
        }
        _sessions.Items.Clear();
        using var doc = HostAdminClient.Parse(body);
        if (doc is null) return;
        if (!doc.RootElement.TryGetProperty("sessions", out var arr) || arr.ValueKind != JsonValueKind.Array)
            return;
        foreach (var el in arr.EnumerateArray())
        {
            var id = el.TryGetProperty("session_id", out var sid) ? sid.GetInt32() : 0;
            var user = el.TryGetProperty("account", out var ac) ? ac.GetString() ?? "" : "";
            if (string.IsNullOrWhiteSpace(user) && el.TryGetProperty("username", out var un))
                user = un.GetString() ?? "";
            var name = el.TryGetProperty("session_name", out var sn) ? sn.GetString() ?? "" : "";
            var state = el.TryGetProperty("state", out var st) ? st.GetString() ?? "" : "";
            var prot = el.TryGetProperty("protected", out var pr) && pr.ValueKind == JsonValueKind.True;
            var item = new ListViewItem(id.ToString());
            item.SubItems.Add(user);
            item.SubItems.Add(name);
            item.SubItems.Add(state);
            item.SubItems.Add(prot ? "evet" : "");
            item.Tag = prot;
            _sessions.Items.Add(item);
        }
        _status.Text = $"{_sessions.Items.Count} oturum";
    }

    private async Task SessionActionAsync(string action)
    {
        var id = SelectedSessionId();
        if (id is null)
        {
            MessageBox.Show("Once bir oturum secin.", "Oturum", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        if (_sessions.SelectedItems[0].Tag is true || id == 0)
        {
            MessageBox.Show("Bu oturum korunuyor (servis / SYSTEM).", "Oturum",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        var user = _sessions.SelectedItems[0].SubItems[1].Text;
        var title = action == "logoff" ? "Oturumu kapat" : "Baglantiyi kes";
        var text = action == "logoff"
            ? $"Oturum {id} ({user}) kapatilsin mi?\nKullanici sign-out olur; kaydedilmemis is kaybolabilir."
            : $"Oturum {id} ({user}) baglantisi kesilsin mi?\nUygulamalar calismaya devam edebilir (RDP disconnect).";
        if (MessageBox.Show(text, title, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes)
            return;

        var path = $"/api/v1/host/sessions/{id}/{action}";
        var (ok, body, status) = await HostAdminClient.SendAsync(
                _auth, HttpMethod.Post, path, new { confirm = true })
            .ConfigureAwait(true);
        if (!ok)
        {
            MessageBox.Show(HostAdminClient.ErrorMessage(body, status), title,
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        _status.Text = title + " tamam.";
        await RefreshSessionsAsync().ConfigureAwait(true);
    }

    private async Task RefreshPerfAsync()
    {
        if (!await ProbeAsync().ConfigureAwait(true)) return;
        _status.Text = "Performans aliniyor...";
        var (ok, body, status) = await HostAdminClient.SendAsync(
                _auth, HttpMethod.Get, "/api/v1/host/performance?top=15")
            .ConfigureAwait(true);
        if (!ok)
        {
            _status.Text = HostAdminClient.ErrorMessage(body, status);
            return;
        }
        using var doc = HostAdminClient.Parse(body);
        if (doc is null) return;
        var root = doc.RootElement;
        var cpu = root.TryGetProperty("cpu_percent", out var c) && c.ValueKind == JsonValueKind.Number
            ? c.GetDouble().ToString("0.0") + " %"
            : "—";
        _perfCpu.Text = "CPU: " + cpu;
        if (root.TryGetProperty("memory", out var mem) && mem.ValueKind == JsonValueKind.Object)
        {
            var pct = mem.TryGetProperty("percent", out var mp) ? mp.GetInt32() : 0;
            var used = mem.TryGetProperty("used_bytes", out var mu) ? mu.GetInt64() : 0;
            var total = mem.TryGetProperty("total_bytes", out var mt) ? mt.GetInt64() : 0;
            _perfRam.Text = $"RAM: {pct}%  ({Mb(used)} / {Mb(total)} MB)";
        }
        if (root.TryGetProperty("disks", out var disks) && disks.ValueKind == JsonValueKind.Array)
        {
            var parts = new List<string>();
            foreach (var d in disks.EnumerateArray())
            {
                var drive = d.TryGetProperty("drive", out var dv) ? dv.GetString() : "?";
                var pct = d.TryGetProperty("percent", out var dp) ? dp.GetDouble() : 0;
                parts.Add($"{drive} {pct:0.0}%");
            }
            _perfDisk.Text = "Disk: " + (parts.Count == 0 ? "—" : string.Join("   ", parts));
        }
        if (root.TryGetProperty("uptime_sec", out var up) && up.ValueKind == JsonValueKind.Number)
        {
            var sec = up.GetInt64();
            var ts = TimeSpan.FromSeconds(sec);
            _perfUp.Text = $"Uptime: {(int)ts.TotalDays}g {ts.Hours}s {ts.Minutes}d";
        }
        _procs.Items.Clear();
        if (root.TryGetProperty("top_processes", out var procs) && procs.ValueKind == JsonValueKind.Array)
        {
            foreach (var p in procs.EnumerateArray())
            {
                var pid = p.TryGetProperty("pid", out var pi) ? pi.GetInt32() : 0;
                var name = p.TryGetProperty("name", out var pn) ? pn.GetString() ?? "" : "";
                var rss = p.TryGetProperty("rss_bytes", out var pr) ? pr.GetInt64() : 0;
                var th = p.TryGetProperty("threads", out var pt) ? pt.GetInt32() : 0;
                var item = new ListViewItem(pid.ToString());
                item.SubItems.Add(name);
                item.SubItems.Add(Mb(rss).ToString());
                item.SubItems.Add(th.ToString());
                _procs.Items.Add(item);
            }
        }
        _status.Text = "Performans guncellendi.";
    }

    private async Task RefreshProgramsAsync()
    {
        if (!await ProbeAsync().ConfigureAwait(true)) return;
        _status.Text = "Programlar aliniyor...";
        var (ok, body, status) = await HostAdminClient.SendAsync(_auth, HttpMethod.Get, "/api/v1/host/programs")
            .ConfigureAwait(true);
        if (!ok)
        {
            _status.Text = HostAdminClient.ErrorMessage(body, status);
            return;
        }
        _allPrograms = new List<ProgramRow>();
        using var doc = HostAdminClient.Parse(body);
        if (doc is not null
            && doc.RootElement.TryGetProperty("programs", out var arr)
            && arr.ValueKind == JsonValueKind.Array)
        {
            foreach (var el in arr.EnumerateArray())
            {
                _allPrograms.Add(new ProgramRow
                {
                    Name = el.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "",
                    Version = el.TryGetProperty("version", out var v) ? v.GetString() ?? "" : "",
                    Publisher = el.TryGetProperty("publisher", out var p) ? p.GetString() ?? "" : "",
                    Arch = el.TryGetProperty("arch", out var a) ? a.GetString() ?? "" : "",
                    InstallDate = el.TryGetProperty("install_date", out var i) ? i.GetString() ?? "" : "",
                });
            }
        }
        BindPrograms();
        _status.Text = $"{_allPrograms.Count} program";
    }

    private void BindPrograms()
    {
        var q = (_progFilter.Text ?? "").Trim();
        _programs.Items.Clear();
        foreach (var p in _allPrograms)
        {
            if (q.Length > 0
                && p.Name.IndexOf(q, StringComparison.OrdinalIgnoreCase) < 0
                && p.Publisher.IndexOf(q, StringComparison.OrdinalIgnoreCase) < 0)
                continue;
            var item = new ListViewItem(p.Name);
            item.SubItems.Add(p.Version);
            item.SubItems.Add(p.Publisher);
            item.SubItems.Add(p.Arch);
            item.SubItems.Add(p.InstallDate);
            _programs.Items.Add(item);
        }
    }

    private async Task RefreshUsersAsync()
    {
        if (!await ProbeAsync().ConfigureAwait(true)) return;
        var (ok, body, status) = await HostAdminClient.SendAsync(_auth, HttpMethod.Get, "/api/v1/host/users")
            .ConfigureAwait(true);
        if (!ok)
        {
            MessageBox.Show(HostAdminClient.ErrorMessage(body, status), "Kullanicilar",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        _users.Items.Clear();
        using var doc = HostAdminClient.Parse(body);
        if (doc is not null
            && doc.RootElement.TryGetProperty("users", out var arr)
            && arr.ValueKind == JsonValueKind.Array)
        {
            foreach (var el in arr.EnumerateArray())
            {
                var name = el.TryGetProperty("username", out var n) ? n.GetString() ?? "" : "";
                var blocked = el.TryGetProperty("blocked", out var b) && b.ValueKind == JsonValueKind.True;
                if (string.IsNullOrWhiteSpace(name) || blocked) continue;
                _users.Items.Add(name);
            }
        }
        if (_users.Items.Count > 0) _users.SelectedIndex = 0;
        _status.Text = $"{_users.Items.Count} yerel kullanici";
    }

    private async Task ChangePasswordAsync()
    {
        var user = (_users.Text ?? "").Trim();
        if (string.IsNullOrEmpty(user))
        {
            MessageBox.Show("Kullanici secin veya yazin.", "Sifre", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        if (string.IsNullOrEmpty(_newPass.Text) || _newPass.Text != _newPass2.Text)
        {
            MessageBox.Show("Yeni sifreler eslesmiyor veya bos.", "Sifre",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        if (MessageBox.Show(
                $"Yerel kullanici '{user}' sifresi degistirilsin mi?\nBu Windows oturum sifresidir; Logo sifresi degildir.",
                "Sifre degistir",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Warning) != DialogResult.Yes)
            return;

        var encoded = Uri.EscapeDataString(user);
        var (ok, body, status) = await HostAdminClient.SendAsync(
                _auth,
                HttpMethod.Post,
                $"/api/v1/host/users/{encoded}/password",
                new { new_password = _newPass.Text, confirm = true })
            .ConfigureAwait(true);
        _newPass.Text = "";
        _newPass2.Text = "";
        if (!ok)
        {
            MessageBox.Show(HostAdminClient.ErrorMessage(body, status), "Sifre",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        MessageBox.Show("Sifre guncellendi.", "Sifre", MessageBoxButtons.OK, MessageBoxIcon.Information);
        _status.Text = "Sifre guncellendi.";
    }

    private async Task RestartAsync()
    {
        if (MessageBox.Show(
                "Sunucu 15 saniye icinde yeniden baslatilacak.\nTum oturumlar kapanir. Devam?",
                "Yeniden baslat",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Warning) != DialogResult.Yes)
            return;
        if (MessageBox.Show(
                "Son onay: Windows sunucuyu yeniden baslat?",
                "Yeniden baslat",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Stop) != DialogResult.Yes)
            return;

        var (ok, body, status) = await HostAdminClient.SendAsync(
                _auth, HttpMethod.Post, "/api/v1/host/restart", new { confirm = true, delay_sec = 15 })
            .ConfigureAwait(true);
        if (!ok)
        {
            MessageBox.Show(HostAdminClient.ErrorMessage(body, status), "Yeniden baslat",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        MessageBox.Show("Yeniden baslatma planlandi.", "Yeniden baslat",
            MessageBoxButtons.OK, MessageBoxIcon.Information);
        _status.Text = "Yeniden baslatma planlandi.";
    }

    private async Task RefreshServicesAsync()
    {
        if (!await ProbeAsync().ConfigureAwait(true)) return;
        _status.Text = "Servisler aliniyor...";
        var (ok, body, status) = await HostAdminClient.SendAsync(_auth, HttpMethod.Get, "/api/v1/host/services")
            .ConfigureAwait(true);
        if (!ok)
        {
            _status.Text = HostAdminClient.ErrorMessage(body, status);
            return;
        }
        _allServices = new List<ServiceRow>();
        using var doc = HostAdminClient.Parse(body);
        if (doc is not null
            && doc.RootElement.TryGetProperty("services", out var arr)
            && arr.ValueKind == JsonValueKind.Array)
        {
            foreach (var el in arr.EnumerateArray())
            {
                _allServices.Add(new ServiceRow
                {
                    Name = el.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "",
                    DisplayName = el.TryGetProperty("display_name", out var d) ? d.GetString() ?? "" : "",
                    Status = el.TryGetProperty("status", out var s) ? s.GetString() ?? "" : "",
                    StartType = el.TryGetProperty("start_type", out var t) ? t.GetString() ?? "" : "",
                    Critical = el.TryGetProperty("critical", out var c) && c.ValueKind == JsonValueKind.True,
                    ApiSelf = el.TryGetProperty("api_self", out var a) && a.ValueKind == JsonValueKind.True,
                });
            }
        }
        BindServices();
        _status.Text = $"{_allServices.Count} servis";
    }

    private void BindServices()
    {
        var q = (_svcFilter.Text ?? "").Trim();
        _services.Items.Clear();
        foreach (var s in _allServices)
        {
            if (q.Length > 0
                && s.Name.IndexOf(q, StringComparison.OrdinalIgnoreCase) < 0
                && s.DisplayName.IndexOf(q, StringComparison.OrdinalIgnoreCase) < 0)
                continue;
            var item = new ListViewItem(s.Name);
            item.SubItems.Add(s.DisplayName);
            item.SubItems.Add(s.Status);
            item.SubItems.Add(s.StartType);
            var note = s.ApiSelf ? "API (gecikmeli)" : (s.Critical ? "kritik OS" : "");
            item.SubItems.Add(note);
            item.Tag = s;
            _services.Items.Add(item);
        }
    }

    private async Task ServiceActionAsync(string action)
    {
        if (_services.SelectedItems.Count == 0 || _services.SelectedItems[0].Tag is not ServiceRow row)
        {
            MessageBox.Show("Once bir servis secin.", "Servis", MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }

        var title = action == "start" ? "Servisi baslat" : (action == "stop" ? "Servisi durdur" : "Servisi yeniden baslat");
        if (action != "start")
        {
            var extra = row.ApiSelf
                ? "\nExfinApi HTTP yaniti dondukten birkac saniye sonra uygulanir; Setup baglantisi kesilebilir."
                : "";
            if (row.Critical)
                extra += "\nBu kritik bir OS servisi; durdurmak sunucuyu kullanilamaz hale getirebilir.";
            if (MessageBox.Show(
                    $"{row.DisplayName} ({row.Name}) {title.ToLowerInvariant()}?\nDurum: {row.Status}{extra}",
                    title,
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Warning) != DialogResult.Yes)
                return;
            if (row.Critical
                && MessageBox.Show(
                    $"Son onay: kritik servis {row.Name} icin {action}?",
                    title,
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Stop) != DialogResult.Yes)
                return;
            if (row.ApiSelf
                && MessageBox.Show(
                    "Son onay: EXFIN API servisi yeniden baslatilsin / durdurulsun mu?",
                    title,
                    MessageBoxButtons.YesNo,
                    MessageBoxIcon.Stop) != DialogResult.Yes)
                return;
        }

        var encoded = Uri.EscapeDataString(row.Name);
        var path = $"/api/v1/host/services/{encoded}/{action}";
        object? payload = action == "start"
            ? null
            : new { confirm = true, confirm_critical = row.Critical, delay_sec = 3 };
        var method = HttpMethod.Post;
        var (ok, body, status) = await HostAdminClient.SendAsync(_auth, method, path, payload)
            .ConfigureAwait(true);
        if (!ok)
        {
            MessageBox.Show(HostAdminClient.ErrorMessage(body, status), title,
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        _status.Text = title + " tamam.";
        if (row.ApiSelf && action != "start")
        {
            MessageBox.Show(
                "API servisi yanit sonrasi zamanlandi. Birkac saniye bekleyip Yenile ile listeyi guncelleyin.",
                title,
                MessageBoxButtons.OK,
                MessageBoxIcon.Information);
            return;
        }
        await RefreshServicesAsync().ConfigureAwait(true);
    }

    private async Task<bool> ProbeAsync()
    {
        if (string.IsNullOrWhiteSpace(_auth.Bearer) && string.IsNullOrWhiteSpace(_auth.ApiKey))
        {
            await EnsureAuthAsync().ConfigureAwait(true);
            if (string.IsNullOrWhiteSpace(_auth.Bearer) && string.IsNullOrWhiteSpace(_auth.ApiKey))
                return false;
        }
        var (ok, body, status) = await HostAdminClient.SendAsync(_auth, HttpMethod.Get, "/api/v1/host/status")
            .ConfigureAwait(true);
        if (!ok)
        {
            _status.Text = HostAdminClient.ErrorMessage(body, status);
            if (status == 401 || status == 403)
            {
                MessageBox.Show(
                    HostAdminClient.ErrorMessage(body, status) + "\n\nLogo ADMIN ile giris yapin.",
                    "Yetki",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning);
            }
            return false;
        }
        using var doc = HostAdminClient.Parse(body);
        if (doc is not null
            && doc.RootElement.TryGetProperty("windows", out var w)
            && w.ValueKind == JsonValueKind.False)
        {
            _status.Text = "API Windows degil — host yonetimi kapali.";
            return false;
        }
        return true;
    }

    private static long Mb(long bytes) => bytes <= 0 ? 0 : bytes / (1024 * 1024);
}
