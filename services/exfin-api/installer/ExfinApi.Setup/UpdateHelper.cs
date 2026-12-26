using System.Diagnostics;
using System.Net.Http.Headers;
using System.Reflection;
using System.Text.Json;

namespace ExfinApi.Setup;

/// <summary>
/// Setup EXE guncelleme: yayindaki son api-setup paketini indirip kurar.
/// </summary>
public static class UpdateHelper
{
    private const string ReleasesUrl =
        "https://api.github.com/repos/ferhatdeveloper/Exfininsight/releases?per_page=30";

    public sealed class ReleaseInfo
    {
        public string Version { get; init; } = "";
        public string Tag { get; init; } = "";
        public string AssetName { get; init; } = "";
        public string DownloadUrl { get; init; } = "";
    }

    public static string CurrentVersion()
    {
        try
        {
            var marker = Path.Combine(ServiceHelper.InstallDir, "PAYLOAD_VERSION.txt");
            if (File.Exists(marker))
            {
                var text = File.ReadAllText(marker);
                var m = System.Text.RegularExpressions.Regex.Match(text, @"(\d+\.\d+\.\d+)");
                if (m.Success) return m.Groups[1].Value;
            }
        }
        catch
        {
            // fall through
        }

        var v = Assembly.GetExecutingAssembly().GetName().Version;
        if (v is null) return "0.0.0";
        return $"{v.Major}.{v.Minor}.{v.Build}";
    }

    public static async Task<ReleaseInfo?> FetchLatestAsync(CancellationToken ct = default)
    {
        using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(25) };
        http.DefaultRequestHeaders.UserAgent.Add(new ProductInfoHeaderValue("ExfinApiSetup", CurrentVersion()));
        http.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));
        using var res = await http.GetAsync(ReleasesUrl, ct).ConfigureAwait(false);
        res.EnsureSuccessStatusCode();
        await using var stream = await res.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
        using var doc = await JsonDocument.ParseAsync(stream, cancellationToken: ct).ConfigureAwait(false);

        ReleaseInfo? best = null;
        foreach (var rel in doc.RootElement.EnumerateArray())
        {
            var tag = rel.TryGetProperty("tag_name", out var tagEl) ? tagEl.GetString() ?? "" : "";
            if (!tag.StartsWith("api-setup-v", StringComparison.OrdinalIgnoreCase))
                continue;
            var ver = tag["api-setup-v".Length..].Trim();
            if (!rel.TryGetProperty("assets", out var assets) || assets.ValueKind != JsonValueKind.Array)
                continue;
            foreach (var asset in assets.EnumerateArray())
            {
                var name = asset.TryGetProperty("name", out var nEl) ? nEl.GetString() ?? "" : "";
                var url = asset.TryGetProperty("browser_download_url", out var uEl) ? uEl.GetString() ?? "" : "";
                if (!name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) || string.IsNullOrWhiteSpace(url))
                    continue;
                if (best is null || CompareVersion(ver, best.Version) > 0)
                {
                    best = new ReleaseInfo
                    {
                        Version = ver,
                        Tag = tag,
                        AssetName = name,
                        DownloadUrl = url,
                    };
                }
                break;
            }
        }
        return best;
    }

    public static int CompareVersion(string a, string b)
    {
        static int[] Parts(string s)
        {
            var bits = (s ?? "").Trim().TrimStart('v').Split('.');
            var n = new int[3];
            for (var i = 0; i < 3; i++)
            {
                if (i < bits.Length && int.TryParse(bits[i], out var v)) n[i] = v;
            }
            return n;
        }
        var pa = Parts(a);
        var pb = Parts(b);
        for (var i = 0; i < 3; i++)
        {
            var c = pa[i].CompareTo(pb[i]);
            if (c != 0) return c;
        }
        return 0;
    }

    public static async Task<string> DownloadAsync(ReleaseInfo rel, IProgress<string>? progress, CancellationToken ct = default)
    {
        var dir = Path.Combine(Path.GetTempPath(), "exfin-api-setup-update");
        Directory.CreateDirectory(dir);
        var dest = Path.Combine(dir, rel.AssetName);
        progress?.Report("Indiriliyor: " + rel.AssetName);
        using var http = new HttpClient { Timeout = TimeSpan.FromMinutes(10) };
        http.DefaultRequestHeaders.UserAgent.Add(new ProductInfoHeaderValue("ExfinApiSetup", CurrentVersion()));
        using var res = await http.GetAsync(rel.DownloadUrl, HttpCompletionOption.ResponseHeadersRead, ct)
            .ConfigureAwait(false);
        res.EnsureSuccessStatusCode();
        await using var input = await res.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
        await using var output = File.Create(dest);
        await input.CopyToAsync(output, ct).ConfigureAwait(false);
        return dest;
    }

    public static void LaunchInstaller(string setupExe)
    {
        var psi = new ProcessStartInfo
        {
            FileName = setupExe,
            UseShellExecute = true,
            Verb = "runas",
        };
        Process.Start(psi);
    }

    public static async Task RunInteractiveAsync(IWin32Window owner, Action<string>? setStatus)
    {
        setStatus?.Invoke("Guncelleme kontrol ediliyor...");
        ReleaseInfo? latest;
        try
        {
            latest = await FetchLatestAsync().ConfigureAwait(true);
        }
        catch (Exception ex)
        {
            MessageBox.Show(owner, "Guncelleme listesi alinamadi:\n" + ex.Message, "Guncelle",
                MessageBoxButtons.OK, MessageBoxIcon.Warning);
            setStatus?.Invoke("Guncelleme kontrolu basarisiz.");
            return;
        }

        var current = CurrentVersion();
        if (latest is null)
        {
            MessageBox.Show(owner, "Yayinda Setup paketi bulunamadi.", "Guncelle",
                MessageBoxButtons.OK, MessageBoxIcon.Information);
            setStatus?.Invoke("Yayin bulunamadi.");
            return;
        }

        if (CompareVersion(latest.Version, current) <= 0)
        {
            MessageBox.Show(owner,
                $"Bu kurulum guncel.\nMevcut: {current}\nYayin: {latest.Version}",
                "Guncelle", MessageBoxButtons.OK, MessageBoxIcon.Information);
            setStatus?.Invoke($"Guncel: {current}");
            return;
        }

        var ask = MessageBox.Show(owner,
            $"Yeni surum var.\nMevcut: {current}\nYeni: {latest.Version}\n\nIndirip kurulumu baslatayim mi?",
            "Guncelle", MessageBoxButtons.YesNo, MessageBoxIcon.Question);
        if (ask != DialogResult.Yes)
        {
            setStatus?.Invoke("Guncelleme iptal.");
            return;
        }

        try
        {
            var progress = new Progress<string>(s => setStatus?.Invoke(s));
            var path = await DownloadAsync(latest, progress).ConfigureAwait(true);
            setStatus?.Invoke("Kurulum baslatiliyor: " + latest.Version);
            LaunchInstaller(path);
            MessageBox.Show(owner,
                "Yeni kurulum acildi. Bu pencereyi kapatip kurulumu tamamlayin.",
                "Guncelle", MessageBoxButtons.OK, MessageBoxIcon.Information);
        }
        catch (Exception ex)
        {
            MessageBox.Show(owner, "Guncelleme indirilemedi:\n" + ex.Message, "Guncelle",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
            setStatus?.Invoke("Guncelleme basarisiz.");
        }
    }
}
