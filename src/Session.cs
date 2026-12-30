using System.Runtime.InteropServices;
using System.Runtime.InteropServices.JavaScript;
using System.Security.Cryptography;
using BeepDump.Core;

// Web Worker の中で動く。録音を 1 本ずつ受け取って読み、集めたブロックを持っておく。
// 画面の文と判断は BeepDump の MainForm と同じにする。

/// <summary>JavaScript から呼ぶ入り口。録り直しで読めなかった所を埋められるように、読んだブロックをためておく。</summary>
public static partial class Session
{
    const int TapeMethod = 2;

    static RomImage image = new();
    static readonly HashSet<string> added = [];     // 同じ録音を 2 回数えると、一致したことになってしまう
    static double knownScale;
    static short[][] channels = [];
    static int length, rate;

    static void Main() { }

    static RomModel Model(int model) => RomModel.All[model];
    static string T(string japanese, string english) => Messages.Pick(japanese, english);

    [JSImport("progress", "session")]
    static partial void Progress(string text, double value);

    [JSExport]
    public static void SetEnglish(bool english) => Messages.English = english;

    [JSExport]
    public static string Source(int method, int model) => method switch
    {
        TapeMethod => Model(model).TapeListing,
        1 => FastCode.MachineListing,
        _ => FastCode.BasicListing,
    };

    /// <summary>録音の音声を受け取る準備。channels 個のチャンネルを、Append で少しずつ足す。</summary>
    [JSExport]
    public static void Begin(int count, int sampleRate)
    {
        channels = new short[count][];
        for (int c = 0; c < count; c++) channels[c] = new short[1 << 20];
        (length, rate) = (0, sampleRate);
    }

    /// <summary>フレームを足す。bytes はチャンネルを交互に並べた 16 bit の値（JavaScript の Int16Array は short[] として渡せない）。</summary>
    [JSExport]
    public static void Append(byte[] bytes)
    {
        var samples = MemoryMarshal.Cast<byte, short>(bytes.AsSpan());
        int count = channels.Length, frames = samples.Length / count;
        if (length + frames > channels[0].Length)
            for (int c = 0; c < count; c++) Array.Resize(ref channels[c], Math.Max(channels[c].Length * 2, length + frames));
        for (int f = 0; f < frames; f++)
            for (int c = 0; c < count; c++) channels[c][length + f] = samples[f * count + c];
        length += frames;
    }

    /// <summary>WAV ファイルの中身から音声を取る。読めない形式なら false。</summary>
    [JSExport]
    public static bool AppendWav(byte[] file)
    {
        if (WavReader.Read(new MemoryStream(file)) is not { } wav) return false;
        (channels, length, rate) = (wav.Channels, wav.Length, wav.Rate);
        return true;
    }

    /// <summary>受け取った録音を読む。記録に残す行を返す。先頭の行は CSAVE M の録音なら "tape"、それ以外は ""。</summary>
    [JSExport]
    public static string[] Analyze(string name)
    {
        var lines = new List<string> { "" };
        try
        {
            for (int c = 0; c < channels.Length; c++) Array.Resize(ref channels[c], length);
            var audio = new PcmAudio(channels, rate);
            channels = [];
            // ファイルの指紋の代わりに音声の指紋を使う。名前を変えたコピーも、同じ録音と分かる
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            foreach (var channel in audio.Channels) hash.AppendData(MemoryMarshal.AsBytes(channel.AsSpan()));
            string key = Convert.ToHexString(hash.GetHashAndReset());
            if (added.Contains(key)) return ["", T($"{name}: 同じ内容のファイルをすでに読み込んであります。", $"{name}: a file with the same content was already added.")];
            string last = "";
            var result = Analyzer.Analyze(audio, (text, value) =>
            {
                // 進み具合を細かく送ると、それだけで遅くなる
                string now = $"{text} {(int)(value * 1000)}";
                if (now == last) return;
                last = now;
                Progress($"{name}: {text}", value);
            }, null, knownScale);
            if (result.Tape) lines[0] = "tape";
            if (result.Blocks.Any(b => b.State != BlockState.Failed)) added.Add(key);     // 読めたものだけ覚える。読めなかったファイルはもう一度試せる
            image.Add(result.Blocks);
            if (result.Scale > 0 && result.Blocks.Any(b => b.State == BlockState.Good)) knownScale = result.Scale;
            int repaired = result.Blocks.Count(b => b.State == BlockState.Repaired), failed = result.Blocks.Count(b => b.State == BlockState.Failed), good = result.Blocks.Count - repaired - failed;
            lines.Add(result.Tape
                ? T($"{name}: {repaired} ブロック読めた（未確認）、失敗 {failed}", $"{name}: {repaired} blocks read (not confirmed), {failed} failed")
                : T($"{name}: {good} ブロック読めた、修復 {repaired}、失敗 {failed}", $"{name}: {good} blocks read, {repaired} repaired, {failed} failed"));
            lines.AddRange(result.Notes.Select(note => "  " + note));
        }
        catch (Exception e)
        {
            channels = [];
            lines.Add(T($"{name}: 読めませんでした: {e.GetBaseException().Message}", $"{name}: could not read it: {e.GetBaseException().Message}"));
        }
        return [.. lines];
    }

    /// <summary>機種の範囲の外のブロックと、録音によって食い違ったブロックの注意。</summary>
    [JSExport]
    public static string[] Warnings(int model)
    {
        var lines = new List<string>();
        int outside = image.Outside(Model(model));
        if (outside > 0) lines.Add(T($"注意: {outside} ブロックは、選んだ機種の ROM の範囲外です。拡張 ROM を読むときは、機種を PC-E650 / PC-U6000 にしてください。", $"Note: {outside} blocks are outside the selected model's ROM. To read an extension ROM, choose PC-E650 / PC-U6000."));
        foreach (int a in image.Conflicts)
            lines.Add(T($"注意: {a:X5} のブロックは録音によって内容が違いました。もう 1 回録音すると、同じ内容がそろった方を採ります。",
                $"Note: block {a:X5} differed between recordings. Record it once more; the content that agrees is used."));
        image.Conflicts.Clear();
        return [.. lines];
    }

    /// <summary>ブロックの状態を 1 文字ずつ並べる（g = 読めた、y = 修復・未確認、r = 読めなかった、- = 未録音）。範囲の間は | で区切る。</summary>
    [JSExport]
    public static string Map(int model) => string.Join("|", Model(model).Ranges.Select(r =>
        string.Concat(Enumerable.Range(0, (r.End - r.Start + 1) / Decoder.DataBytes).Select(i => image.StateOf(r.Start + i * Decoder.DataBytes) switch
        {
            BlockState.Good => 'g',
            BlockState.Repaired => 'y',
            BlockState.Failed => 'r',
            _ => '-',
        }))));

    [JSExport]
    public static string Status(int method, int model)
    {
        var m = Model(model);
        int have = m.Ranges.Sum(r => image.Blocks.Count(b => b.Address >= r.Start && b.Address <= r.End));
        int total = m.Size / Decoder.DataBytes;
        int yellow = m.Ranges.Sum(r => image.Blocks.Count(b => b.State == BlockState.Repaired && b.Address >= r.Start && b.Address <= r.End));
        return !image.Blocks.Any()
            ? T("録音ファイル（MOV / MP4 / M4A / WAV）をここへドロップしてください。何本でも追加でき、読めなかった所を補い合います。",
                "Drop recordings (MOV / MP4 / M4A / WAV) here. You can add several; they fill each other's gaps.")
            : image.Missing(m).Count == 0
                ? T($"完了: 全 {total} ブロックを読みました（黄 {yellow}）。「ROM を保存」で保存できます。", $"Done: all {total} blocks were read ({yellow} yellow). Use Save ROM to save it.")
                : method == TapeMethod
                    ? T($"{have} / {total} ブロックを読みました。残りを録音してドロップすると、そこだけ埋まります（命令は上の 2 に出ています）。",
                        $"{have} of {total} blocks were read. Record the rest and drop it to fill the gaps (the commands are in step 2).")
                    : T($"{have} / {total} ブロックを読みました。残りを録音してドロップすると、そこだけ埋まります（番地は上の 2 に出ています）。",
                        $"{have} of {total} blocks were read. Record the rest and drop it to fill the gaps (addresses are in step 2).");
    }

    /// <summary>まだ録音が要る範囲を、選んだ方式の書き方で出す。</summary>
    [JSExport]
    public static string Answers(int method, int model)
    {
        var m = Model(model);
        var missing = image.Missing(m);
        var unsure = image.Unsure(m);
        string Lines(List<(int Start, int End)> ranges) => string.Join("\n", RomImage.ForRetake(ranges, m).Select(r => method == TapeMethod ? RomModel.TapeCommand(r.Start, r.End) : $"&H{r.Start:X5}   &H{r.End:X5}"));
        return missing.Count > 0
            ? Lines(missing)
            : unsure.Count == 0
                ? T("すべて読めました。", "Every block was read.")
                : T("すべて読めました。黄色のマスを確かめるなら、次の範囲をもう 1 回録音します:", "Every block was read. To confirm the yellow cells, record these ranges once more:") + "\n" + Lines(unsure);
    }

    /// <summary>保存できるか（0 = 読めたブロックがない、1 = 足りない所がある、2 = 全部ある）。</summary>
    [JSExport]
    public static int Readiness(int model)
    {
        var m = Model(model);
        if (!image.Blocks.Any(b => m.Ranges.Any(r => b.Address >= r.Start && b.Address <= r.End))) return 0;
        return image.Missing(m).Count > 0 ? 1 : 2;
    }

    /// <summary>エミュレータが読む形の ROM。読めていない所は FFh。</summary>
    [JSExport]
    public static byte[] Build(int model) => image.Build(Model(model));

    [JSExport]
    public static void Clear() { image = new(); added.Clear(); knownScale = 0; }
}
