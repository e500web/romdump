using System.Runtime.InteropServices.JavaScript;
using System.Security.Cryptography;
using BeepDump.Core;
Console.WriteLine($"cpus {Environment.ProcessorCount} simd {System.Numerics.Vector.IsHardwareAccelerated} {System.Numerics.Vector<float>.Count}");
public static partial class Api
{
    [JSExport]
    public static async Task<string> Run(string url)
    {
        var sw = System.Diagnostics.Stopwatch.StartNew();
        PcmAudio audio;
        using (var http = new HttpClient())
        {
            using var res = await http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead);
            var bytes = await res.Content.ReadAsByteArrayAsync();
            audio = WavReader.Read(new MemoryStream(bytes))!;
        }
        double load = sw.Elapsed.TotalSeconds;
        return await Task.Run(() =>
        {
            sw.Restart();
            string last = "";
            var result = Analyzer.Analyze(audio, (t, f) => { string s = $"{t} {(int)(f * 20) * 5}%"; if (s != last) { last = s; Console.WriteLine($"{sw.Elapsed.TotalSeconds:F1}s {s}"); } });
            return Report(result, audio.Seconds, load, sw.Elapsed.TotalSeconds);
        });
    }

    public static string Report(DecodeResult r, double seconds, double load, double time)
    {
        var all = r.Blocks.OrderBy(b => b.Address).SelectMany(b => BitConverter.GetBytes(b.Address).Concat(b.Data)).ToArray();
        return $"audio {seconds:F0}s load {load:F1}s analyze {time:F1}s blocks {r.Blocks.Count} good {r.Blocks.Count(b => b.State == BlockState.Good)} repaired {r.Blocks.Count(b => b.State == BlockState.Repaired)} failed {r.Blocks.Count(b => b.State == BlockState.Failed)} sha {Convert.ToHexString(SHA256.HashData(all))[..16]} managedMB {GC.GetTotalMemory(false) >> 20}";
    }
}
