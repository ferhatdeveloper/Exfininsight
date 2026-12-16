using System.Drawing;
using System.Reflection;

namespace ExfinApi.Setup;

/// <summary>EXFIN Insight brand assets embedded in the Setup EXE.</summary>
internal static class BrandAssets
{
    private static readonly Assembly Asm = typeof(BrandAssets).Assembly;
    private static MemoryStream? _iconStream;
    private static Icon? _appIcon;
    private static Image? _logo;

    public static Icon? AppIcon
    {
        get
        {
            if (_appIcon is not null) return _appIcon;
            try
            {
                using var stream = Asm.GetManifestResourceStream("ExfinApi.Setup.icon.ico");
                if (stream is null) return null;
                // Icon requires the underlying stream to stay open for its lifetime.
                _iconStream = new MemoryStream();
                stream.CopyTo(_iconStream);
                _iconStream.Position = 0;
                _appIcon = new Icon(_iconStream);
                return _appIcon;
            }
            catch
            {
                return null;
            }
        }
    }

    public static Image? LogoImage
    {
        get
        {
            if (_logo is not null) return _logo;
            try
            {
                using var stream = Asm.GetManifestResourceStream("ExfinApi.Setup.exfin-insight-256.png");
                if (stream is null) return null;
                using var tmp = Image.FromStream(stream);
                // Clone so the stream can be disposed safely.
                _logo = new Bitmap(tmp);
                return _logo;
            }
            catch
            {
                return null;
            }
        }
    }
}
