namespace ExfinApi.Setup;

/// <summary>
/// WinForms giriş / ilk kurulum için yerel varsayılan Logo kimlik bilgileri.
/// UI alanları boş açılır; kaydet/Upsert sırasında boşsa bu değerler .env + connection'a yazılır.
/// </summary>
internal static class DefaultLoginCredentials
{
    public const string LogoUsername = "ADMIN";
    public const string LogoPassword = "142536";
}
