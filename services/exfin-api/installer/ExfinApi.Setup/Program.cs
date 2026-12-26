using System.Diagnostics;
using System.Security.Principal;

namespace ExfinApi.Setup;

static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();

        if (!IsElevated())
        {
            if (TryRelaunchElevated(args))
                return;

            MessageBox.Show(
                "EXFIN API Setup yonetici yetkisi gerektirir.\n\n" +
                "Lutfen Setup EXE ye sag tiklayip \"Yonetici olarak calistir\" secin.",
                "Yonetici olarak calistirin",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning);
            return;
        }

        var odbc = OdbcSupport.EnsureDriverInstalled();
        if (!odbc.Ok)
        {
            MessageBox.Show(
                odbc.Message + "\n\nSQL baska sunucuda olsa da ODBC surucusu bu API makinesine kurulur.",
                "ODBC surucusu",
                MessageBoxButtons.OK,
                MessageBoxIcon.Warning);
        }

        var forceSetup = args.Any(a =>
            string.Equals(a, "--setup", StringComparison.OrdinalIgnoreCase)
            || string.Equals(a, "/setup", StringComparison.OrdinalIgnoreCase));

        if (!forceSetup && FirmRegistry.IsSetupCompleted())
            Application.Run(new LoginForm());
        else
            Application.Run(new MainForm(forceSetup: forceSetup));
    }

    private static bool IsElevated()
    {
        try
        {
            using var identity = WindowsIdentity.GetCurrent();
            var principal = new WindowsPrincipal(identity);
            return principal.IsInRole(WindowsBuiltInRole.Administrator);
        }
        catch
        {
            return false;
        }
    }

    /// <summary>
    /// Relaunch this EXE with Runas. Returns true if a new elevated process was started
    /// (caller should exit). Returns false if UAC was cancelled or relaunch failed.
    /// </summary>
    private static bool TryRelaunchElevated(string[] args)
    {
        try
        {
            var exe = Environment.ProcessPath;
            if (string.IsNullOrWhiteSpace(exe) || !File.Exists(exe))
                exe = Application.ExecutablePath;
            if (string.IsNullOrWhiteSpace(exe) || !File.Exists(exe))
                return false;

            var psi = new ProcessStartInfo
            {
                FileName = exe,
                UseShellExecute = true,
                Verb = "runas",
                WorkingDirectory = AppContext.BaseDirectory,
            };
            if (args is { Length: > 0 })
                psi.Arguments = string.Join(" ", args.Select(QuoteArg));

            using var p = Process.Start(psi);
            return p is not null;
        }
        catch
        {
            // UAC cancelled or elevation denied
            return false;
        }
    }

    private static string QuoteArg(string a)
    {
        if (string.IsNullOrEmpty(a)) return "\"\"";
        if (a.Contains(' ') || a.Contains('"'))
            return "\"" + a.Replace("\"", "\\\"") + "\"";
        return a;
    }
}
