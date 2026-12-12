using System.Text;
using System.Text.RegularExpressions;

namespace ExfinApi.Setup;

public static class EnvWriter
{
    private static readonly Regex KeyLine = new(@"^([A-Za-z_][A-Za-z0-9_]*)=", RegexOptions.Compiled);

    public static string Quote(string? value)
    {
        var s = value ?? "";
        if (s.Length == 0) return "";
        if (s.IndexOfAny([' ', '#', '"', '\'', '\\', '\n', '=']) >= 0)
            return "\"" + s.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"";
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
