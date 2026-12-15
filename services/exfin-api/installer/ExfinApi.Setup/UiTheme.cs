using System.Drawing;
using System.Windows.Forms;

namespace ExfinApi.Setup;

/// <summary>RetailEX DeskApp / Terazi ile uyumlu hafif WinForms teması.</summary>
public static class UiTheme
{
    public static readonly Color Background = Color.FromArgb(15, 23, 42);
    public static readonly Color Panel = Color.FromArgb(30, 41, 59);
    public static readonly Color Border = Color.FromArgb(51, 65, 85);
    public static readonly Color Text = Color.FromArgb(226, 232, 240);
    public static readonly Color Muted = Color.FromArgb(148, 163, 184);
    public static readonly Color Accent = Color.FromArgb(30, 58, 138); // EXFIN navy
    public static readonly Color AccentHover = Color.FromArgb(37, 99, 235);
    public static readonly Color Success = Color.FromArgb(34, 197, 94);
    public static readonly Color Danger = Color.FromArgb(239, 68, 68);
    public static readonly Color InputBg = Color.FromArgb(15, 23, 42);

    public static void ApplyForm(Form form)
    {
        form.BackColor = Background;
        form.ForeColor = Text;
        form.Font = new Font("Segoe UI", 9F, FontStyle.Regular, GraphicsUnit.Point);
    }

    public static void StylePrimaryButton(Button button)
    {
        StyleButton(button, Accent, Color.White);
    }

    public static void StyleSecondaryButton(Button button)
    {
        StyleButton(button, Border, Text);
    }

    public static void StyleButton(Button button, Color back, Color fore)
    {
        button.FlatStyle = FlatStyle.Flat;
        button.FlatAppearance.BorderSize = 0;
        button.BackColor = back;
        button.ForeColor = fore;
        button.Cursor = Cursors.Hand;
        button.Height = 36;
        button.Font = new Font("Segoe UI Semibold", 9F, FontStyle.Bold);
    }

    public static void StyleTextBox(TextBox textBox)
    {
        textBox.BackColor = InputBg;
        textBox.ForeColor = Text;
        textBox.BorderStyle = BorderStyle.FixedSingle;
    }

    public static void StyleListBox(ListBox listBox)
    {
        listBox.BackColor = InputBg;
        listBox.ForeColor = Text;
        listBox.BorderStyle = BorderStyle.FixedSingle;
    }

    public static void StyleCheckBox(CheckBox checkBox)
    {
        checkBox.ForeColor = Text;
        checkBox.BackColor = Color.Transparent;
    }

    public static void StyleLabel(Label label, bool muted = false)
    {
        label.ForeColor = muted ? Muted : Text;
        label.BackColor = Color.Transparent;
    }

    public static void StylePanel(Panel panel)
    {
        panel.BackColor = Panel;
    }

    public static void StyleTab(TabControl tabs)
    {
        tabs.BackColor = Background;
        tabs.ForeColor = Text;
    }
}
