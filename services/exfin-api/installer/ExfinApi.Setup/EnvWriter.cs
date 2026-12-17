using System.Text;
using System.Text.RegularExpressions;

namespace ExfinApi.Setup;

public static class EnvWriter
{
    private static readonly Regex KeyLine = new(@"^([A-Za-z_][A-Za-z0-9_]*)=", RegexOptions.Compiled);

    /// <summary>
    /// .env yazimi: backslash / quote escape (dotenv kurallari).
    /// Once normalize edilmis ham deger verilmeli — cift escape yapma.
    /// </summary>
    public static string Quote(string? value)
    {
        var s = value ?? "";
        if (s.Length == 0) return "";
        if (s.IndexOfAny([' ', '#', '"', '\'', '\\', '\n', '=']) >= 0)
            return "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"";
        return s;
    }

    /// <summary>
    /// .env satir degerini oku: cevre quote kaldir + \\ → \ , \" → "
    /// (eski Setup yalnizca Trim('"') yapiyordu → UI'da C:\\LOGO... gorunuyordu).
    /// </summary>
    public static string Unquote(string? raw)
    {
        var s = (raw ?? "").Trim();
        if (s.Length == 0) return "";

        if (s.Length >= 2 && s[0] == '"' && s[^1] == '"')
        {
            var inner = s[1..^1];
            var sb = new StringBuilder(inner.Length);
            for (var i = 0; i < inner.Length; i++)
            {
                if (inner[i] == '\\' && i + 1 < inner.Length)
                {
                    var n = inner[i + 1];
                    if (n is '\\' or '"')
                    {
                        sb.Append(n);
                        i++;
                        continue;
                    }
                }
                sb.Append(inner[i]);
            }
            return sb.ToString();
        }

        if (s.Length >= 2 && s[0] == '\'' && s[^1] == '\'')
            return s[1..^1];

        return s;
    }

    /// <summary>
    /// Bozuk .env / cift-escape path: C:\\\\LOGO → C:\LOGO.
    /// UNC (\\server\share): collapse sonrasi tek \ kalirsa \\ geri yuklenir.
    /// </summary>
    public static string NormalizeWindowsPath(string? path)
    {
        var s = Unquote(path).Trim();
        if (s.Length == 0) return "";

        s = s.Replace('/', '\\');

        while (s.Contains(@"\\", StringComparison.Ordinal))
            s = s.Replace(@"\\", @"\", StringComparison.Ordinal);

        // UNC: \\server\share collapse → \server\share — oneki geri koy
        if (s.Length >= 2 && s[0] == '\\' && s[1] != '\\' && s[1] != ':')
            s = @"\" + s;

        return s;
    }

    public static void Merge(string envPath, IDictionary<string, string> updates)
    {
        var lines = File.Exists(envPath)
            ? File.ReadAllLines(envPath, Encoding.UTF8).ToList()
            : new List<string>();

        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var output = new List<string>();

        foreach (var line in lines)
        {
            var trimmed = line.Trim();
            if (trimmed.Length > 0 && !trimmed.StartsWith('#') && KeyLine.IsMatch(trimmed))
            {
                var key = KeyLine.Match(trimmed).Groups[1].Value;
                if (updates.TryGetValue(key, out var val))
                {
                    output.Add($"{key}={Quote(val)}");
                    seen.Add(key);
                    continue;
                }
            }
            output.Add(line);
        }

        foreach (var kv in updates)
        {
            if (!seen.Contains(kv.Key))
                output.Add($"{kv.Key}={Quote(kv.Value)}");
        }

        var dir = Path.GetDirectoryName(envPath);
        if (!string.IsNullOrEmpty(dir))
            Directory.CreateDirectory(dir);

        File.WriteAllText(envPath, string.Join("\n", output) + "\n", new UTF8Encoding(false));
    }
}
