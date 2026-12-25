using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;

namespace Miu.Integration;

/// <summary>Prepare an explicit, optional handoff to the local MIU review screen.</summary>
public static class MiuAction
{
    // Configure both trusted paths locally. Never obtain executables from screenshot metadata.
    public static ProcessStartInfo Prepare(string nodePath, string bundleDirectory, IReadOnlyList<string> media)
    {
        ArgumentNullException.ThrowIfNull(media);
        if (!Path.IsPathFullyQualified(bundleDirectory) || !Path.IsPathFullyQualified(nodePath)
            || !File.Exists(nodePath) || !File.Exists(Path.Combine(bundleDirectory, "dist", "MIU.html")))
            throw new ArgumentException("Select Node.js and the extracted MIU bundle.");
        var entry = Path.Combine(bundleDirectory, "src", "open.mjs");
        if (!File.Exists(entry) || media.Count is < 1 or > 50)
            throw new ArgumentException("Select 1–50 screenshots or one recording.");
        var info = new ProcessStartInfo(nodePath) { UseShellExecute = false, CreateNoWindow = true };
        info.ArgumentList.Add(entry);
        foreach (string path in media)
        {
            if (!Path.IsPathFullyQualified(path) || path.StartsWith(@"\\", StringComparison.Ordinal)
                || path.StartsWith("//", StringComparison.Ordinal) || !File.Exists(path))
                throw new ArgumentException("Select a local file that has finished saving.");
            info.ArgumentList.Add(path);
        }
        return info;
    }
}
