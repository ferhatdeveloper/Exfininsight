using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;

namespace ExfinApi.Setup;

/// <summary>
/// Logo Object hata / audit log goruntuleyici.
/// Kaynak: InstallDir\logs\logo-object-error.log | logo-object.log | logo-object.jsonl
/// </summary>
public sealed class ObjectLogForm : Form
{
    private readonly ComboBox _source = new();
    private readonly TextBox _viewer = new();
    private readonly Label _pathHint = new();
    private readonly CheckBox _errorsOnly = new();

    public ObjectLogForm()
    {
        Text = "Logo Object loglari";
        Size = new Size(860, 620);
        MinimumSize = new Size(640, 420);
        StartPosition = FormStartPosition.CenterParent;
        UiTheme.ApplyForm(this);

        var top = new Panel
        {
            Dock = DockStyle.Top,
            Height = 56,
            Padding = new Padding(12, 10, 12, 8),
            BackColor = UiTheme.Background,
        };

        var srcLbl = new Label
        {
            Text = "Kaynak",
            Location = new Point(12, 16),
            AutoSize = true,
        };
        UiTheme.StyleLabel(srcLbl, muted: true);
        top.Controls.Add(srcLbl);

        _source.DropDownStyle = ComboBoxStyle.DropDownList;
        _source.Items.AddRange(new object[]
        {
            "Hatalar (logo-object-error.log)",
            "Tum olaylar (logo-object.log)",
            "JSONL (logo-object.jsonl)",
        });
        _source.SelectedIndex = 0;
        _source.Location = new Point(70, 12);
        _source.Width = 280;
        UiTheme.StyleComboBox(_source);
        _source.SelectedIndexChanged += (_, _) => Reload();
        top.Controls.Add(_source);

        _errorsOnly.Text = "Sadece WARNING/ERROR (tum logda)";
        _errorsOnly.Location = new Point(360, 14);
        _errorsOnly.AutoSize = true;
        UiTheme.StyleCheckBox(_errorsOnly);
        _errorsOnly.CheckedChanged += (_, _) => Reload();
        top.Controls.Add(_errorsOnly);

        var btnRefresh = new Button
        {
            Text = "Yenile",
            Location = new Point(620, 10),
            Size = new Size(90, 32),
        };
        UiTheme.StyleSecondaryButton(btnRefresh);
        btnRefresh.Click += (_, _) => Reload();
        top.Controls.Add(btnRefresh);

        var btnOpen = new Button
        {
            Text = "Klasor",
            Location = new Point(720, 10),
            Size = new Size(90, 32),
        };
        UiTheme.StyleSecondaryButton(btnOpen);
        btnOpen.Click += (_, _) =>
        {
            var dir = Path.Combine(ServiceHelper.InstallDir, "logs");
            Directory.CreateDirectory(dir);
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = dir,
                    UseShellExecute = true,
                });
            }
            catch (Exception ex)
            {
                MessageBox.Show(ex.Message, "Klasor", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            }
        };
        top.Controls.Add(btnOpen);

        _pathHint.Dock = DockStyle.Top;
        _pathHint.Height = 28;
        _pathHint.Padding = new Padding(12, 4, 12, 0);
        UiTheme.StyleLabel(_pathHint, muted: true);

        _viewer.Multiline = true;
        _viewer.ReadOnly = true;
        _viewer.ScrollBars = ScrollBars.Both;
        _viewer.Dock = DockStyle.Fill;
        _viewer.Font = new Font("Consolas", 9.5F);
        _viewer.WordWrap = false;
        UiTheme.StyleTextBox(_viewer);

        var bottom = new Panel
        {
            Dock = DockStyle.Bottom,
            Height = 52,
            Padding = new Padding(12, 8, 12, 8),
            BackColor = UiTheme.Background,
        };
        var btnClose = new Button
        {
            Text = "Kapat",
            Size = new Size(100, 32),
            Dock = DockStyle.Right,
        };
        UiTheme.StylePrimaryButton(btnClose);
        btnClose.Click += (_, _) => Close();
        bottom.Controls.Add(btnClose);

        Controls.Add(_viewer);
        Controls.Add(_pathHint);
        Controls.Add(bottom);
        Controls.Add(top);

        Shown += (_, _) => Reload();
    }

    private void Reload()
    {
        var src = _source.SelectedIndex switch
        {
            1 => "all",
            2 => "jsonl",
            _ => "error",
        };
        var (ok, path, text) = ServiceHelper.ReadLogoObjectLogs(
            src,
            tail: 400,
            errorsOnly: _errorsOnly.Checked && src == "all");
        _pathHint.Text = string.IsNullOrWhiteSpace(path)
            ? $"logs: {Path.Combine(ServiceHelper.InstallDir, "logs")}"
            : path;
        if (!ok || string.IsNullOrWhiteSpace(text))
        {
            _viewer.Text =
                "(Henuz Logo Object logu yok.)\n\n" +
                "Object etkin + «Object ile kontrol» veya API Object cagrilari sonrasi\n" +
                "logo-object-error.log / logo-object.log dolacak.\n\n" +
                $"Klasor: {Path.Combine(ServiceHelper.InstallDir, "logs")}";
            return;
        }
        _viewer.Text = text;
        _viewer.SelectionStart = _viewer.TextLength;
        _viewer.ScrollToCaret();
    }
}
