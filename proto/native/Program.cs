using BeepDump.Core; using System.Security.Cryptography;
var a = WavReader.Read(File.OpenRead(args[0]))!;
var sw = System.Diagnostics.Stopwatch.StartNew();
var r = Analyzer.Analyze(a);
var all = r.Blocks.OrderBy(b => b.Address).SelectMany(b => BitConverter.GetBytes(b.Address).Concat(b.Data)).ToArray();
Console.WriteLine($"{Path.GetFileName(args[0])} audio {a.Seconds:F0}s analyze {sw.Elapsed.TotalSeconds:F1}s blocks {r.Blocks.Count} good {r.Blocks.Count(b => b.State == BlockState.Good)} repaired {r.Blocks.Count(b => b.State == BlockState.Repaired)} failed {r.Blocks.Count(b => b.State == BlockState.Failed)} sha {Convert.ToHexString(SHA256.HashData(all))[..16]} peakMB {System.Diagnostics.Process.GetCurrentProcess().PeakWorkingSet64>>20}");
if (args.Length > 1) { var rom = new RomImage(); File.WriteAllBytes(args[1], all); }
