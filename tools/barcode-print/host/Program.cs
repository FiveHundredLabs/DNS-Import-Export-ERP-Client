using System.IO;
using Microsoft.Win32;
using System.Printing;
using System.Text.Json;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;

internal static class Program
{
    private const double Mm = 96d / 25.4;
    private const string ProfileKey = @"SOFTWARE\DNS ERP\BarcodeProfile";
    private record Profile(string queue, int width, int height);
    private static Profile? ReadProfile() => Registry.GetValue(@"HKEY_CURRENT_USER\" + ProfileKey, "Profile", null) is string json
        ? JsonSerializer.Deserialize<Profile>(json) : null;

    [STAThread]
    static void Main()
    {
        using var input = Console.OpenStandardInput();
        using var output = new BinaryWriter(Console.OpenStandardOutput());
        object response;
        try
        {
            var header = new byte[4];
            input.ReadExactly(header);
            int size = BitConverter.ToInt32(header);
            if (size is <= 0 or > 512000) throw new InvalidDataException("Invalid request size.");
            var payload = new byte[size];
            input.ReadExactly(payload);
            using var json = JsonDocument.Parse(payload);
            response = Handle(json.RootElement);
        }
        catch (Exception e) { response = new { error = e.Message }; }
        var bytes = JsonSerializer.SerializeToUtf8Bytes(response);
        output.Write(bytes.Length);
        output.Write(bytes);
    }

    private static object Handle(JsonElement request)
    {
        using var server = new LocalPrintServer();
        using var queues = server.GetPrintQueues(new[] { EnumeratedPrintQueueTypes.Local, EnumeratedPrintQueueTypes.Connections });
        string? operation = request.GetProperty("operation").GetString();
        var saved = ReadProfile();
        if (operation == "list") return new { queues = queues.Select(q => q.FullName).Order().ToArray(), profile = saved };
        if (operation == "profile") return new { profile = saved };
        var profile = operation == "print" ? saved ?? throw new InvalidOperationException("Configure this workstation's barcode printer first.")
            : new Profile(request.GetProperty("queue").GetString()!, request.TryGetProperty("width", out var w) ? w.GetInt32() : 50,
                request.TryGetProperty("height", out var h) ? h.GetInt32() : 30);
        if ((profile.width, profile.height) is not ((50,25) or (50,30) or (40,30) or (100,50))) throw new InvalidDataException("Unsupported sticker size.");
        double Width = profile.width * Mm, Height = profile.height * Mm;
        bool Matches(PageMediaSize? s) => s?.Width is double x && s.Height is double y && Math.Abs(x-Width)<Mm/2 && Math.Abs(y-Height)<Mm/2;
        var name = profile.queue;
        var queue = queues.FirstOrDefault(q => q.FullName == name)
            ?? throw new InvalidOperationException("This printer is unavailable. Refresh the printer list.");
        queue.Refresh();
        if (queue.IsOffline || queue.IsInError || queue.IsPaused) throw new InvalidOperationException("Check the printer connection and Windows print queue.");
        var defaults = queue.UserPrintTicket ?? queue.DefaultPrintTicket;
        var form = queue.GetPrintCapabilities(defaults).PageMediaSizeCapability.FirstOrDefault(Matches);
        var requested = new PrintTicket { PageMediaSize = form ?? new PageMediaSize(Width, Height), CopyCount = 1, PageOrientation = PageOrientation.Portrait };
        var ticket = queue.MergeAndValidatePrintTicket(defaults, requested).ValidatedPrintTicket;
        var caps = queue.GetPrintCapabilities(ticket);
        if (!Matches(ticket.PageMediaSize) ||
            Math.Abs((caps.OrientedPageMediaWidth ?? 0) - Width) > Mm / 2 ||
            Math.Abs((caps.OrientedPageMediaHeight ?? 0) - Height) > Mm / 2)
            throw new InvalidOperationException($"Select or create a {profile.width} × {profile.height} mm form in Windows Printing Preferences. The driver substituted another size.");
        if (operation == "validate") return new { compatible = true };
        
        var area = caps.PageImageableArea ?? throw new InvalidOperationException("The driver did not report printable bounds.");
        // The existing sticker has 2 mm horizontal and 1.2 mm vertical padding.
        if (area.OriginWidth > 2*Mm || area.OriginHeight > 1.2*Mm ||
            area.OriginWidth + area.ExtentWidth < Width - 2*Mm ||
            area.OriginHeight + area.ExtentHeight < Height - 1.2*Mm)
            throw new InvalidOperationException("The driver margins would clip the sticker.");
        if (operation == "save") {
            using var key = Registry.CurrentUser.CreateSubKey(ProfileKey, true)
                ?? throw new IOException("Could not create the workstation printer profile.");
            key.SetValue("Profile", JsonSerializer.Serialize(profile));
            return new { profile };
        }
        if (operation != "test" && operation != "print") throw new InvalidOperationException("Unsupported operation.");
        using var stream = new MemoryStream(Convert.FromBase64String(request.GetProperty("image").GetString()!));
        var image = new PngBitmapDecoder(stream, BitmapCreateOptions.None, BitmapCacheOption.OnDemand).Frames[0];
        if (image.PixelWidth is < 300 or > 1200 || image.PixelHeight is < 180 or > 720 ||
            Math.Abs((double)image.PixelWidth/image.PixelHeight - 5d/3) > .02)
            throw new InvalidDataException("Invalid test sticker dimensions.");
        var scale = Math.Min(Width/(50*Mm), Height/(30*Mm));
        var drawWidth = 50*Mm*scale;
        var drawHeight = 30*Mm*scale;
        var visual = new DrawingVisual();
        using (var dc = visual.RenderOpen()) dc.DrawImage(image, new Rect((Width - drawWidth)/2, (Height - drawHeight)/2, drawWidth, drawHeight));
        PrintQueue.CreateXpsDocumentWriter(queue).Write(visual, ticket);
        return new { queued = true };
    }
}
