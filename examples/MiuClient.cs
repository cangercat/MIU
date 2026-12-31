// .NET 8+. Copy this file into the host application. No NuGet dependencies.
#nullable enable
using System;
using System.Buffers.Binary;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace Miu.Integration;

public enum MiuPixelFormat { Rgba, Bgra }

public readonly record struct MiuArea(int X, int Y, int Width, int Height);

/// <summary>Auto detection with optional extra guards. Only use fixed mode for known layouts.</summary>
public sealed record MiuOptions(string Mode = "auto", string Profile = "auto", IReadOnlyList<MiuArea>? Areas = null);

public sealed class MiuException : Exception
{
    public string Code { get; }
    public bool RequiresReview => Code is "NO_UID" or "REVIEW_REQUIRED";
    internal MiuException(string code) : base(code) => Code = code;
}

/// <summary>One private MIU process and at most one pending request. Never forwards an unmasked frame on failure.</summary>
public sealed class MiuClient : IAsyncDisposable
{
    private const int MaxOutput = 100 * 1024 * 1024;
    private readonly ProcessStartInfo _start;
    private readonly TimeSpan? _timeout;
    private long? _lastProcessed;
    private readonly SemaphoreSlim _gate = new(1, 1);
    private readonly CancellationTokenSource _closed = new();
    private Process? _child;
    private long _id;

    /// <param name="executable">Trusted absolute path to MIU.exe or the executable inside MIU.app.</param>
    /// <param name="timeout">Override the entire request budget, including startup and approval.
    /// Defaults to 420 seconds on a cold start or after 75 seconds idle, otherwise 90 seconds.</param>
    /// <param name="app">Optional trusted Electron project path for development only.</param>
    public MiuClient(string executable, TimeSpan? timeout = null, string? app = null)
    {
        if (timeout is { } limit && (limit <= TimeSpan.Zero || limit.TotalMilliseconds > int.MaxValue))
            throw new ArgumentOutOfRangeException(nameof(timeout));
        _timeout = timeout;
        static bool Local(string path) => Path.IsPathFullyQualified(path)
            && !path.StartsWith(@"\\", StringComparison.Ordinal) && !path.StartsWith("//", StringComparison.Ordinal);
        if (!Local(executable) || !File.Exists(executable))
            throw new ArgumentException("Choose a trusted, local MIU executable.", nameof(executable));
        _start = new ProcessStartInfo(executable)
        {
            UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false)
        };
        if (app != null)
        {
            if (!Local(app) || !(Directory.Exists(app) || File.Exists(app)))
                throw new ArgumentException("Choose an absolute development app path.", nameof(app));
            _start.ArgumentList.Add(app);
        }
        _start.ArgumentList.Add("--miu-stdio");
        _start.Environment.Remove("ELECTRON_RUN_AS_NODE");
        _start.Environment.Remove("NODE_OPTIONS");
    }

    public Task PrepareAsync(CancellationToken cancellationToken = default) =>
        SendAsync("prepare", default, null, null, null, null, null, cancellationToken);

    public Task WarmUpAsync(CancellationToken cancellationToken = default) => PrepareAsync(cancellationToken);

    /// <summary>Pass PNG data in memory. Keep the input buffer unchanged until the task completes.</summary>
    public Task<byte[]> MaskAsync(ReadOnlyMemory<byte> png, MiuOptions? options = null,
        CancellationToken cancellationToken = default)
    {
        if (png.Length > 32 * 1024 * 1024) throw new MiuException("FILE_SIZE");
        var (width, height) = PngSize(png.Span);
        return SendAsync("mask", png, "encoded", width, height, null, options, cancellationToken);
    }

    /// <summary>Top-down, tightly packed, straight-alpha pixels. No row padding.</summary>
    public Task<byte[]> MaskAsync(ReadOnlyMemory<byte> pixels, int width, int height, MiuPixelFormat format,
        MiuOptions? options = null, CancellationToken cancellationToken = default)
    {
        if (!ValidSize(width, height) || pixels.Length != 4 * width * height)
            throw new MiuException("IMAGE_SIZE");
        var wireFormat = format switch
        {
            MiuPixelFormat.Rgba => "rgba",
            MiuPixelFormat.Bgra => "bgra",
            _ => throw new MiuException("PIXEL_FORMAT")
        };
        return SendAsync("mask", pixels, wireFormat, width, height, null, options, cancellationToken);
    }

    /// <summary>Capture one exactly named window. MIU asks for approval on first use or a target change.</summary>
    public Task<byte[]> CaptureAsync(string title, MiuOptions? options = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(title) || title.Length > 256 || title.AsSpan().IndexOfAnyInRange('\0', '\x1f') >= 0
            || title.Contains('\x7f')) throw new MiuException("WINDOW_REQUIRED");
        return SendAsync("capture", default, null, null, null, title, options, cancellationToken);
    }

    private static bool ValidSize(int width, int height) =>
        width is > 0 and <= 10000 && height is > 0 and <= 10000 && width * height <= 24000000;

    private static (int Width, int Height) PngSize(ReadOnlySpan<byte> data)
    {
        if (data.Length < 45 || !data.StartsWith(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })
            || BinaryPrimitives.ReadUInt32BigEndian(data[8..]) != 13 || !data[12..16].SequenceEqual("IHDR"u8)
            || !data[^8..^4].SequenceEqual("IEND"u8)) throw new MiuException("INVALID_PNG");
        int w = BinaryPrimitives.ReadInt32BigEndian(data[16..]), h = BinaryPrimitives.ReadInt32BigEndian(data[20..]);
        if (!ValidSize(w, h)) throw new MiuException("IMAGE_SIZE");
        return (w, h);
    }

    private static byte[] Header(string op, long id, int length, string? format, int? width,
        int? height, string? title, MiuOptions options)
    {
        var q = new Dictionary<string, object> { ["v"] = 1, ["id"] = id, ["op"] = op, ["length"] = length };
        if (op != "prepare")
        {
            if (options.Mode is not ("auto" or "fixed") || options.Profile is not ("auto" or "left" or "right" or "both"))
                throw new MiuException("OPTIONS");
            q["mode"] = options.Mode;
            q["profile"] = options.Profile;
            if (options.Areas is { Count: > 256 }) throw new MiuException("TOO_MANY");
            if (options.Areas is { Count: > 0 } areas)
            {
                var encoded = new List<object>();
                foreach (var area in areas)
                {
                    if (area.X < 0 || area.Y < 0 || area.Width <= 0 || area.Height <= 0 ||
                        (long)area.X + area.Width > (width ?? 10000) || (long)area.Y + area.Height > (height ?? 10000))
                        throw new MiuException("INVALID_BOX");
                    encoded.Add(new { x = area.X, y = area.Y, width = area.Width, height = area.Height });
                }
                q["areas"] = encoded;
            }
            else if (options.Mode == "fixed" && options.Profile == "auto") throw new MiuException("BOXES_REQUIRED");
            if (title != null) q["title"] = title;
            if (format != null) q["format"] = format;
            if (format is "bgra" or "rgba") { q["width"] = width!.Value; q["height"] = height!.Value; }
        }
        var bytes = JsonSerializer.SerializeToUtf8Bytes(q);
        if (bytes.Length > 16384) throw new MiuException("LIMIT");
        return bytes;
    }

    // The desktop may unload its renderer while the child process stays connected.
    internal static TimeSpan RequestBudget(TimeSpan? timeout, TimeSpan? idle) =>
        timeout ?? TimeSpan.FromSeconds(idle is null || idle.Value.TotalSeconds >= 75 ? 420 : 90);

    private async Task<byte[]> SendAsync(string op, ReadOnlyMemory<byte> data, string? format, int? width,
        int? height, string? title, MiuOptions? options, CancellationToken token)
    {
        token.ThrowIfCancellationRequested();
        ObjectDisposedException.ThrowIf(_closed.IsCancellationRequested, this);
        if (!_gate.Wait(0)) throw new MiuException("BUSY");
        try
        {
            ObjectDisposedException.ThrowIf(_closed.IsCancellationRequested, this);
            var settings = options ?? new MiuOptions();
            long id = ++_id;
            var header = Header(op, id, data.Length, format, width, height, title, settings);
            using var deadline = CancellationTokenSource.CreateLinkedTokenSource(token, _closed.Token);
            deadline.CancelAfter(RequestBudget(_timeout,
                _lastProcessed is long last ? Stopwatch.GetElapsedTime(last) : null));
            try
            {
                // Launch and anonymous pipe operations must never block a UI thread.
                var result = await Task.Run(async () =>
                {
                    deadline.Token.ThrowIfCancellationRequested();
                    var fresh = _child == null;
                    var process = _child ??= Process.Start(_start) ?? throw new MiuException("START_FAILED");
                    if (fresh) _ = DrainAsync(process.StandardError.BaseStream);
                    // Interrupt even a blocked pipe read/write when the host cancels.
                    using var stop = deadline.Token.Register(() => Kill(process));
                    var input = process.StandardInput.BaseStream;
                    var output = process.StandardOutput.BaseStream;
                    if (fresh)
                    {
                        var hello = new byte[5];
                        await output.ReadExactlyAsync(hello, deadline.Token);
                        // Some Windows Electron builds emit an empty line before the greeting.
                        if (hello[0] == 13 && hello[1] == 10)
                        {
                            Array.Copy(hello, 2, hello, 0, 3);
                            await output.ReadExactlyAsync(hello.AsMemory(3), deadline.Token);
                        }
                        if (!hello.AsSpan().SequenceEqual("MIU1\n"u8)) throw new MiuException("PROTOCOL");
                    }
                    var prefix = new byte[4];
                    BinaryPrimitives.WriteInt32BigEndian(prefix, header.Length);
                    await input.WriteAsync(prefix, deadline.Token);
                    await input.WriteAsync(header, deadline.Token);
                    if (!data.IsEmpty) await input.WriteAsync(data, deadline.Token);
                    await input.FlushAsync(deadline.Token);
                    await output.ReadExactlyAsync(prefix, deadline.Token);
                    int count = BinaryPrimitives.ReadInt32BigEndian(prefix);
                    if (count is <= 0 or > 65536) throw new MiuException("PROTOCOL");
                    var reply = new byte[count];
                    await output.ReadExactlyAsync(reply, deadline.Token);
                    using var doc = JsonDocument.Parse(reply);
                    var r = doc.RootElement;
                    if (r.GetProperty("v").GetInt32() != 1 || r.GetProperty("id").GetInt64() != id)
                        throw new MiuException("PROTOCOL");
                    int length = r.GetProperty("length").GetInt32();
                    string? status = r.GetProperty("status").GetString();
                    if (length == 0 && status is "review" or "error")
                        throw new MiuException(r.GetProperty("code").GetString() ?? "FAILED");
                    if (op == "prepare")
                    {
                        if (length != 0 || status != "ready") throw new MiuException("PROTOCOL");
                        return Array.Empty<byte>();
                    }
                    if (status != "masked" || length is < 45 or > MaxOutput ||
                        r.GetProperty("type").GetString() != "image/png" || r.GetProperty("mode").GetString() != settings.Mode ||
                        (r.TryGetProperty("review", out var review) && review.ValueKind != JsonValueKind.False))
                        throw new MiuException("PROTOCOL");
                    int w = r.GetProperty("width").GetInt32(), h = r.GetProperty("height").GetInt32();
                    if (!ValidSize(w, h) || (width.HasValue && (w != width || h != height)))
                        throw new MiuException("PROTOCOL");
                    ValidateBoxes(r, w, h, settings.Mode);
                    var png = new byte[length];
                    await output.ReadExactlyAsync(png, deadline.Token);
                    if (PngSize(png) != (w, h) || png.AsSpan().SequenceEqual(data.Span))
                        throw new MiuException("PROTOCOL");
                    return png;
                }, deadline.Token).ConfigureAwait(false);
                deadline.Token.ThrowIfCancellationRequested();
                _lastProcessed = Stopwatch.GetTimestamp();
                return result;
            }
            catch (Exception ex)
            {
                if (!deadline.IsCancellationRequested && ex is MiuException { Code: "NO_UID" or "REVIEW_REQUIRED"
                    or "WINDOW_DENIED" or "WINDOW_UNAVAILABLE" or "AMBIGUOUS_WINDOW" } refusal)
                {
                    // Window checks can fail before the renderer is even loaded.
                    if (refusal.RequiresReview) _lastProcessed = Stopwatch.GetTimestamp();
                    throw;
                }
                await CloseAsync(true).ConfigureAwait(false);
                token.ThrowIfCancellationRequested();
                _closed.Token.ThrowIfCancellationRequested();
                if (deadline.IsCancellationRequested) throw new MiuException("TIMEOUT");
                if (ex is MiuException) throw;
                throw new MiuException(ex is Win32Exception ? "START_FAILED" : ex is IOException ? "DISCONNECTED" : "PROTOCOL");
            }
        }
        finally { _gate.Release(); }
    }

    private static void ValidateBoxes(JsonElement r, int w, int h, string mode)
    {
        int count = r.GetProperty("masks").GetInt32();
        var boxes = r.GetProperty("boxes");
        if (count is < 1 or > 256 || count != boxes.GetArrayLength()) throw new MiuException("PROTOCOL");
        bool detected = false;
        foreach (var b in boxes.EnumerateArray())
        {
            int x = b.GetProperty("x").GetInt32(), y = b.GetProperty("y").GetInt32();
            int bw = b.GetProperty("width").GetInt32(), bh = b.GetProperty("height").GetInt32();
            if (x < 0 || y < 0 || bw <= 0 || bh <= 0 || (long)x + bw > w || (long)y + bh > h)
                throw new MiuException("PROTOCOL");
            var kind = b.GetProperty("kind").GetString();
            if (kind is "uid" or "hud") detected = true;
            else if (kind is not ("fixed" or "corner")) throw new MiuException("PROTOCOL");
        }
        if (mode == "auto" && !detected) throw new MiuException("PROTOCOL");
    }

    private static async Task DrainAsync(Stream stream)
    {
        try { await stream.CopyToAsync(Stream.Null).ConfigureAwait(false); }
        catch (Exception e) when (e is IOException or ObjectDisposedException) { }
    }

    private static void Kill(Process process)
    {
        try { if (!process.HasExited) process.Kill(entireProcessTree: true); }
        catch (Exception e) when (e is InvalidOperationException or Win32Exception or NotSupportedException)
        {
            try { process.Kill(); } catch (Exception inner) when (inner is InvalidOperationException or Win32Exception) { }
        }
    }

    private async Task CloseAsync(bool abort)
    {
        var p = _child;
        _child = null;
        _lastProcessed = null;
        if (p == null) return;
        using (p)
        {
            if (abort) Kill(p);
            try
            {
                p.StandardInput.BaseStream.Close();
                await p.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(2)).ConfigureAwait(false);
            }
            catch (Exception e) when (e is IOException or TimeoutException or InvalidOperationException) { Kill(p); }
        }
    }

    public async ValueTask DisposeAsync()
    {
        await _closed.CancelAsync().ConfigureAwait(false);
        await _gate.WaitAsync().ConfigureAwait(false);
        try { await CloseAsync(false).ConfigureAwait(false); }
        finally { _gate.Release(); }
    }
}
