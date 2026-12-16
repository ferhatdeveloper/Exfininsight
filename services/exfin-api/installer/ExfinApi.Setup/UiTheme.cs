using System.Drawing;
using System.Windows.Forms;

namespace ExfinApi.Setup;

/// <summary>
/// EXFIN Insight kurulum sihirbazı — açık, profesyonel iş uygulaması teması.
/// (Koyu / mor AI klişe yok; Segoe UI + navy vurgu.)
/// </summary>
public static class UiTheme
{
    public static readonly Color Background = Color.FromArgb(245, 247, 250);
    public static readonly Color Surface = Color.White;
    public static readonly Color Panel = Color.FromArgb(236, 240, 245);
    public static readonly Color Border = Color.FromArgb(203, 213, 225);
    public static readonly Color BorderFocus = Color.FromArgb(37, 99, 235);
    public static readonly Color Text = Color.FromArgb(30, 41, 59);
    public static readonly Color Muted = Color.FromArgb(100, 116, 139);
    public static readonly Color Accent = Color.FromArgb(30, 64, 175); // EXFIN navy
    public static readonly Color AccentHover = Color.FromArgb(37, 99, 235);
    public static readonly Color AccentSoft = Color.FromArgb(219, 234, 254);
    public static readonly Color Success = Color.FromArgb(22, 163, 74);
    public static readonly Color Danger = Color.FromArgb(185, 28, 28);
    public static readonly Color InputBg = Color.White;
    public static readonly Color HeaderBar = Color.FromArgb(30, 64, 175);

    public static void ApplyForm(Form form)
    {
        form.BackColor = Background;
        form.ForeColor = Text;
        form.Font = new Font("Segoe UI", 9.25F, FontStyle.Regular, GraphicsUnit.Point);
        var icon = BrandAssets.AppIcon;
        if (icon is not null)
            form.Icon = icon;
    }

    public static void StylePrimaryButton(Button button)
    {
        StyleButton(button, Accent, Color.White);
        button.FlatAppearance.MouseOverBackColor = AccentHover;
        button.FlatAppearance.MouseDownBackColor = Color.FromArgb(29, 78, 216);
    }

    public static void StyleSecondaryButton(Button button)
    {
        StyleButton(button, Surface, Text);
        button.FlatAppearance.BorderSize = 1;
        button.FlatAppearance.BorderColor = Border;
        button.FlatAppearance.MouseOverBackColor = Panel;
        button.FlatAppearance.MouseDownBackColor = Color.FromArgb(226, 232, 240);
    }

    public static void StyleButton(Button button, Color back, Color fore)
    {
        button.FlatStyle = FlatStyle.Flat;
        button.FlatAppearance.BorderSize = 0;
        button.BackColor = back;
        button.ForeColor = fore;
        button.Cursor = Cursors.Hand;
        button.Height = 36;
        button.Padding = new Padding(8, 0, 8, 0);
        button.Font = new Font("Segoe UI Semibold", 9F, FontStyle.Bold);
    }

    public static void StyleTextBox(TextBox textBox)
    {
        textBox.BackColor = InputBg;
        textBox.ForeColor = Text;
        textBox.BorderStyle = BorderStyle.FixedSingle;
        textBox.Font = new Font("Segoe UI", 9.25F);
        textBox.Height = 28;
    }

    public static void StyleComboBox(ComboBox combo)
    {
        combo.BackColor = InputBg;
        combo.ForeColor = Text;
        combo.FlatStyle = FlatStyle.Flat;
        combo.Font = new Font("Segoe UI", 9.25F);
    }

    public static void StyleNumeric(NumericUpDown numeric)
    {
        numeric.BackColor = InputBg;
        numeric.ForeColor = Text;
        numeric.BorderStyle = BorderStyle.FixedSingle;
        numeric.Font = new Font("Segoe UI", 9.25F);
    }

    public static void StyleListBox(ListBox listBox)
    {
        listBox.BackColor = InputBg;
        listBox.ForeColor = Text;
        listBox.BorderStyle = BorderStyle.FixedSingle;
        listBox.Font = new Font("Segoe UI", 9.25F);
    }

    public static void StyleCheckBox(CheckBox checkBox)
    {
        checkBox.ForeColor = Text;
        checkBox.BackColor = Color.Transparent;
        checkBox.Font = new Font("Segoe UI", 9.25F);
        checkBox.Padding = new Padding(0, 2, 0, 2);
    }

    public static void StyleLabel(Label label, bool muted = false)
    {
        label.ForeColor = muted ? Muted : Text;
        label.BackColor = Color.Transparent;
    }

    public static void StylePanel(Panel panel)
    {
        panel.BackColor = Surface;
    }

    public static void StyleTabPage(TabPage page)
    {
        page.BackColor = Background;
        page.Padding = new Padding(12);
        page.UseVisualStyleBackColor = false;
    }

    public static void StyleTab(TabControl tabs)
    {
        tabs.BackColor = Background;
        tabs.ForeColor = Text;
        tabs.Font = new Font("Segoe UI Semibold", 9F, FontStyle.Bold);
        tabs.ItemSize = new Size(120, 32);
        tabs.SizeMode = TabSizeMode.Fixed;
        tabs.Padding = new Point(14, 6);
    }

    public static GroupBox CreateGroup(string title)
    {
        var g = new GroupBox
        {
            Text = "  " + title + "  ",
            ForeColor = Accent,
            BackColor = Color.Transparent,
            Font = new Font("Segoe UI Semibold", 9F, FontStyle.Bold),
            Padding = new Padding(12, 8, 12, 12),
        };
        return g;
    }

    public static Label CreateSectionHint(string text, int width = 640)
    {
        var hint = new Label
        {
            Text = text,
            AutoSize = false,
            Size = new Size(width, 40),
            ForeColor = Muted,
            BackColor = Color.Transparent,
            Font = new Font("Segoe UI", 8.5F),
        };
        return hint;
    }

    /// <summary>Üst başlık şeridi: logo + navy bar + başlık + alt satır. subtitleLabel ile dinamik güncelleme.</summary>
    public static Panel CreateHeader(string title, string subtitle, int widthHint = 700, Label? subtitleLabel = null)
    {
        const int logoSize = 40;
        const int textLeft = 24 + logoSize + 12; // 76

        var header = new Panel
        {
            Dock = DockStyle.Top,
            Height = 92,
            BackColor = Surface,
            Padding = new Padding(0),
        };

        var accent = new Panel
        {
            Dock = DockStyle.Top,
            Height = 4,
            BackColor = HeaderBar,
        };

        var logo = BrandAssets.LogoImage;
        if (logo is not null)
        {
            var pic = new PictureBox
            {
                Image = logo,
                SizeMode = PictureBoxSizeMode.Zoom,
                Size = new Size(logoSize, logoSize),
                Location = new Point(24, 22),
                BackColor = Color.Transparent,
            };
            header.Controls.Add(pic);
        }

        var brand = new Label
        {
            Text = "EXFIN Insight",
            Font = new Font("Segoe UI Semibold", 8.5F, FontStyle.Bold),
            ForeColor = Accent,
            AutoSize = true,
            Location = new Point(textLeft, 14),
            BackColor = Color.Transparent,
        };

        var titleLbl = new Label
        {
            Text = title,
            Font = new Font("Segoe UI Semibold", 14F, FontStyle.Bold),
            ForeColor = Text,
            AutoSize = true,
            Location = new Point(textLeft, 32),
            BackColor = Color.Transparent,
        };

        var sub = subtitleLabel ?? new Label();
        sub.Text = subtitle;
        sub.Font = new Font("Segoe UI", 8.75F);
        sub.ForeColor = Muted;
        sub.AutoSize = false;
        sub.Size = new Size(Math.Max(400, widthHint - textLeft - 24), 28);
        sub.Location = new Point(textLeft, 58);
        sub.BackColor = Color.Transparent;

        header.Controls.Add(sub);
        header.Controls.Add(titleLbl);
        header.Controls.Add(brand);
        header.Controls.Add(accent);
        return header;
    }

    public static Panel CreateFooter(int height = 76)
    {
        var footer = new Panel
        {
            Dock = DockStyle.Bottom,
            Height = height,
            BackColor = Surface,
        };
        var topLine = new Panel
        {
            Dock = DockStyle.Top,
            Height = 1,
            BackColor = Border,
        };
        footer.Controls.Add(topLine);
        return footer;
    }
}
