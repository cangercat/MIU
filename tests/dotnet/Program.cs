using System.Buffers.Binary;
using System.IO.Compression;
using System.Reflection;
using System.Text.Json;
using Miu.Integration;

// Self-contained test peer. It never enumerates or captures a desktop.
internal static class Program
{
    private static readonly byte[] Source = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4H8DwHwAF8AJPyBbvuwAAAABJRU5ErkJggg==");
    private static readonly byte[] Black = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==");
    private const string ExactTitle = "测试窗口 · \"Game\"";

    private static void Check(bool condition, string reason)
    {
        if (!condition) throw new InvalidOperationException(reason);
    }

    private static async Task Expect(string code, Func<Task> run)
    {
        try { await run(); }
        catch (MiuException e) when (e.Code == code)
        {
            Check(e.RequiresReview == (code is "NO_UID" or "REVIEW_REQUIRED"), "review flag");
            return;
        }
        catch (OperationCanceledException) when (code == "CANCELLED") { return; }
        throw new InvalidOperationException("Unexpected success for " + code);
    }

    private static void Peer()
    {
        var input = Console.OpenStandardInput();
        var output = Console.OpenStandardOutput();
        var prefix = new byte[4];
        void Reply(object meta, byte[]? bytes = null)
        {
            var json = JsonSerializer.SerializeToUtf8Bytes(meta);
            BinaryPrimitives.WriteInt32BigEndian(prefix, json.Length);
            output.Write(prefix);
            output.Write(json);
            if (bytes != null) output.Write(bytes);
            output.Flush();
        }
        output.Write("\r\nMI"u8);
        output.Flush();
        output.Write("U1\n"u8);
        output.Flush();
        int count = 0;
        while (input.Read(prefix, 0, 1) == 1)
        {
            count++;
            input.ReadExactly(prefix, 1, 3);
            var header = new byte[BinaryPrimitives.ReadInt32BigEndian(prefix)];
            input.ReadExactly(header);
            using var doc = JsonDocument.Parse(header);
            var q = doc.RootElement;
            var id = q.GetProperty("id").GetInt64();
            Check(q.GetProperty("v").GetInt32() == 1, "version");
            var bytes = new byte[q.GetProperty("length").GetInt32()];
            input.ReadExactly(bytes);
            var op = q.GetProperty("op").GetString();
            if (op == "prepare")
            {
                Check(q.EnumerateObject().Count() == 4 && bytes.Length == 0, "prepare");
                Reply(new { v = 1, id, status = "ready", length = 0 });
                continue;
            }
            string? title = null;
            if (op == "mask")
            {
                var format = q.GetProperty("format").GetString();
                if (format == "encoded")
                    Check(!q.TryGetProperty("width", out _) && bytes.SequenceEqual(Source), "encoded frame");
                else
                    Check(q.GetProperty("width").GetInt32() == 1 && q.GetProperty("height").GetInt32() == 1 &&
                        bytes.Length == 4 && bytes[0] == (format == "rgba" ? 250 : 5), "pixels");
            }
            else
            {
                Check(op == "capture" && bytes.Length == 0 && !q.TryGetProperty("format", out _), "capture");
                title = q.GetProperty("title").GetString();
                switch (title)
                {
                    case "hang": Thread.Sleep(30000); return;
                    case "disconnect": return;
                    case "NO_UID": case "REVIEW_REQUIRED": case "WINDOW_DENIED": case "AMBIGUOUS_WINDOW":
                    case "STARTUP_TIMEOUT": case "PROCESSING_TIMEOUT":
                        Reply(new { v = 1, id, status = title.StartsWith("NO_") || title.StartsWith("REVIEW") ? "review" : "error", code = title, length = 0 });
                        continue;
                    case "bad-id": id++; break;
                    case "reuse": Check(count > 1, "connection not reused"); break;
                    case "maskless": case "echo": case "bad-box": case "review-flag": case "bad-length":
                    case "truncated": case "bad-kind": case "bad-size": case "bad-png": case ExactTitle: break;
                    default: throw new InvalidOperationException("unexpected window title");
                }
            }
            var mode = q.GetProperty("mode").GetString();
            if (mode == "fixed")
                Check(q.GetProperty("areas")[0].GetProperty("width").GetInt32() == 1, "fixed area");
            var png = title == "bad-png" ? new byte[Black.Length] : Black;
            if (op == "mask" && q.GetProperty("profile").GetString() == "both") png = Source;
            Reply(new {
                v = 1, id, status = "masked", type = "image/png", mode, review = title == "review-flag",
                width = title == "bad-size" ? 2 : 1, height = 1,
                length = title == "bad-length" ? 200000000 : png.Length, masks = title == "maskless" ? 0 : 1,
                boxes = new[] { new { x = 0, y = 0, width = title == "bad-box" ? 12 : 1, height = 1,
                    kind = (mode == "fixed" || title == "bad-kind") ? "fixed" : "uid" } }
            }, title == "truncated" ? png[..8] : png);
            if (title == "truncated") return;
        }
    }

    private static async Task Synthetic()
    {
        var cold = TimeSpan.FromSeconds(420);
        var warm = TimeSpan.FromSeconds(90);
        var shortLimit = TimeSpan.FromMilliseconds(750);
        Check(MiuClient.RequestBudget(null, null) == cold, "cold start");
        Check(MiuClient.RequestBudget(null, TimeSpan.FromMilliseconds(74999)) == warm, "warm request");
        Check(MiuClient.RequestBudget(null, TimeSpan.FromSeconds(75)) == cold, "idle restart");
        Check(MiuClient.RequestBudget(shortLimit, null) == shortLimit, "explicit cold timeout");
        Check(MiuClient.RequestBudget(shortLimit, TimeSpan.Zero) == shortLimit, "explicit warm timeout");
        Check(MiuClient.RequestBudget(warm, TimeSpan.FromMinutes(2)) == warm, "explicit idle timeout");
        var exe = Environment.ProcessPath!;
        var app = Path.GetFileNameWithoutExtension(exe).Equals("dotnet", StringComparison.OrdinalIgnoreCase)
            ? Assembly.GetExecutingAssembly().Location : null;
        await using var client = new MiuClient(exe, app: app);
        await client.WarmUpAsync();
        Check((await client.CaptureAsync("reuse")).SequenceEqual(Black), "warm connection");
        Check((await client.MaskAsync(Source)).SequenceEqual(Black), "encoded reply");
        Check((await client.MaskAsync(new byte[] { 250, 80, 5, 255 }, 1, 1, MiuPixelFormat.Rgba)).SequenceEqual(Black), "rgba reply");
        var fixedArea = new MiuOptions("fixed", Areas: new[] { new MiuArea(0, 0, 1, 1) });
        Check((await client.MaskAsync(new byte[] { 5, 80, 250, 255 }, 1, 1, MiuPixelFormat.Bgra, fixedArea)).SequenceEqual(Black), "bgra reply");
        Check((await client.CaptureAsync(ExactTitle)).SequenceEqual(Black), "exact Unicode title");
        foreach (var code in new[] { "NO_UID", "REVIEW_REQUIRED", "AMBIGUOUS_WINDOW", "WINDOW_DENIED" })
            await Expect(code, () => client.CaptureAsync(code));
        Check((await client.CaptureAsync("reuse")).SequenceEqual(Black), "connection after review");
        foreach (var code in new[] { "STARTUP_TIMEOUT", "PROCESSING_TIMEOUT" })
            await Expect(code, () => client.CaptureAsync(code));
        await client.PrepareAsync();
        Check((await client.CaptureAsync("reuse")).SequenceEqual(Black), "recovery after peer timeout");
        await Expect("INVALID_PNG", () => client.MaskAsync(new byte[] { 1, 2 }));
        await Expect("WINDOW_REQUIRED", () => client.CaptureAsync(" \n"));
        await Expect("IMAGE_SIZE", () => client.MaskAsync(new byte[3], 1, 1, MiuPixelFormat.Bgra));
        await Expect("BOXES_REQUIRED", () => client.MaskAsync(Source, new MiuOptions("fixed")));
        await Expect("INVALID_BOX", () => client.MaskAsync(Source, new MiuOptions(Areas: new[] { new MiuArea(0, 0, 2, 1) })));
        foreach (var bad in new[] { "bad-id", "bad-box", "bad-size", "maskless", "review-flag", "bad-length", "bad-kind" })
            await Expect("PROTOCOL", () => client.CaptureAsync(bad));
        await Expect("INVALID_PNG", () => client.CaptureAsync("bad-png"));
        await Expect("PROTOCOL", () => client.MaskAsync(Source, new MiuOptions(Profile: "both")));
        await Expect("DISCONNECTED", () => client.CaptureAsync("truncated"));
        await Expect("DISCONNECTED", () => client.CaptureAsync("disconnect"));
        await client.PrepareAsync();
        using var stop = new CancellationTokenSource();
        var blocked = client.CaptureAsync("hang", cancellationToken: stop.Token);
        await Expect("BUSY", () => client.MaskAsync(Source));
        stop.CancelAfter(100);
        await Expect("CANCELLED", () => blocked);
        Check((await client.MaskAsync(Source)).SequenceEqual(Black), "connection after cancellation");
        await using var shortDeadline = new MiuClient(exe, shortLimit, app);
        await Expect("TIMEOUT", () => shortDeadline.CaptureAsync("hang"));
        var pending = client.CaptureAsync("hang");
        await client.DisposeAsync();
        await Expect("CANCELLED", () => pending);
        Console.WriteLine("PASS · framing, reuse, source validation, review, malformed replies, cancellation, cold and warm budgets, timeout recovery, shutdown");
    }

    // The first pixel of the first scanline has zero predictors for every PNG filter.
    private static byte[] FirstRgb(byte[] png)
    {
        using var compressed = new MemoryStream();
        for (int p = 8; p + 12 <= png.Length;)
        {
            var size = BinaryPrimitives.ReadInt32BigEndian(png.AsSpan(p, 4));
            if (png.AsSpan(p + 4, 4).SequenceEqual("IDAT"u8)) compressed.Write(png, p + 8, size);
            p += size + 12;
        }
        compressed.Position = 0;
        using var stream = new ZLibStream(compressed, CompressionMode.Decompress);
        var first = new byte[4];
        stream.ReadExactly(first);
        return first[1..];
    }

    private static async Task Real(string[] args)
    {
        // A generated PNG with a mock UID. This path never calls CaptureAsync.
        var input = await File.ReadAllBytesAsync(args[^1]);
        await using var client = new MiuClient(args[1], app: args.Length == 4 ? args[2] : null);
        await client.PrepareAsync();
        var result = await client.MaskAsync(input);
        Check(result.Length > 45 && !result.SequenceEqual(input), "auto mask");
        var rgba = new byte[128 * 64 * 4];
        var bgra = new byte[rgba.Length];
        for (int i = 0; i < rgba.Length; i += 4)
        {
            rgba[i] = bgra[i + 2] = 230;
            rgba[i + 1] = bgra[i + 1] = 100;
            rgba[i + 2] = bgra[i] = 32;
            rgba[i + 3] = bgra[i + 3] = 255;
        }
        var fixedArea = new MiuOptions("fixed", Areas: new[] { new MiuArea(12, 8, 30, 20) });
        var a = await client.MaskAsync(rgba, 128, 64, MiuPixelFormat.Rgba, fixedArea);
        var b = await client.MaskAsync(bgra, 128, 64, MiuPixelFormat.Bgra, fixedArea);
        Check(a.SequenceEqual(b) && FirstRgb(a).SequenceEqual(new byte[] { 230, 100, 32 }), "channel order");
        var covered = await client.MaskAsync(rgba, 128, 64, MiuPixelFormat.Rgba,
            new MiuOptions("fixed", Areas: new[] { new MiuArea(0, 0, 30, 20) }));
        Check(FirstRgb(covered).SequenceEqual(new byte[3]), "masked pixel");
        await Expect("NO_UID", () => client.MaskAsync(rgba, 128, 64, MiuPixelFormat.Rgba, new MiuOptions(Profile: "right")));
        Check((await client.MaskAsync(input)).Length > 45, "recovery");
        Console.WriteLine("PASS · MIU process with synthetic frames, PNG, RGBA, BGRA, black mask, no UID and recovery");
    }

    public static async Task Main(string[] args)
    {
        if (args is ["--miu-stdio"]) Peer();
        else if (args.Length == 0) await Synthetic();
        else if (args.Length is 3 or 4 && args[0] == "--real") await Real(args);
        else throw new ArgumentException("Use no arguments, or --real <executable> [app] <synthetic.png>.");
    }
}
