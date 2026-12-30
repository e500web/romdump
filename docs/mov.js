// MOV / MP4 / M4A の最初の AAC の音声トラックだけを読み、WebCodecs で PCM にする。
// 動画の部分は読まないので、iPhone の 300 MB の動画でも、読むのは音声の 20 MB ほどで済む。

const Rates = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000];

const type = (view, at) => String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + at, 4));
const slice = async (file, from, size) => new DataView(await file.slice(from, from + size).arrayBuffer());

/** view の from から end までにあるボックスを順に返す。 */
function* boxes(view, from, end) {
  while (from + 8 <= end) {
    let size = view.getUint32(from),
      header = 8;
    const name = type(view, from + 4);
    if (size === 1) {
      size = Number(view.getBigUint64(from + 8));
      header = 16;
    } else if (size === 0) size = end - from;
    if (size < header) return;
    yield { name, from: from + header, end: Math.min(from + size, end) };
    from += size;
  }
}

/** box の中を names の順にたどる。見つからなければ null。 */
function find(view, box, ...names) {
  for (const name of names) {
    let found = null;
    for (const b of boxes(view, box.from, box.end)) if (b.name === name) found ??= b;
    if (!found) return null;
    box = found;
  }
  return box;
}

/** ファイルの先頭から順にボックスを見て、moov を読む。iPhone の動画は moov が後ろにある。 */
async function moov(file) {
  for (let at = 0; at + 8 <= file.size; ) {
    const head = await slice(file, at, 16);
    let size = head.getUint32(0);
    if (size === 1) size = Number(head.getBigUint64(8));
    else if (size === 0) size = file.size - at;
    if (size < 8) break;
    if (type(head, 4) === "moov") return slice(file, at, size);
    at += size;
  }
  throw new Error("no moov");
}

/** stsd の中の esds を探し、AudioSpecificConfig（デコーダーの設定）を取り出す。MOV は版によって esds の位置が違うので、名前で探す。 */
function audioConfig(view, from, end) {
  for (let i = from; i + 8 < end; i++) {
    if (type(view, i) !== "esds") continue;
    let at = i + 8;
    const length = () => {
      let n = 0,
        b;
      do {
        b = view.getUint8(at++);
        n = (n << 7) | (b & 127);
      } while (b & 128);
      return n;
    };
    while (at < end) {
      const tag = view.getUint8(at++),
        n = length();
      if (tag === 3) at += 3;
      else if (tag === 4) at += 13;
      else if (tag === 5) return new Uint8Array(view.buffer.slice(view.byteOffset + at, view.byteOffset + at + n));
      else at += n;
    }
  }
  throw new Error("no AAC config");
}

/**
 * 最初の AAC トラックを PCM にする。
 * @param {File} file
 * @param {(audio: AudioData) => void} onAudio 読めた音声。呼び出し後に閉じる。
 * @param {(fraction: number) => void} onProgress 読み終えた割合。
 */
export async function decode(file, onAudio, onProgress) {
  const view = await moov(file);
  for (const trak of boxes(view, 8, view.byteLength)) {
    if (trak.name !== "trak") continue;
    const table = find(view, trak, "mdia", "minf", "stbl");
    const description = table && find(view, table, "stsd");
    if (!description || type(view, description.from + 12) !== "mp4a") continue;
    const config = audioConfig(view, description.from, description.end);
    const rate = Rates[((config[0] & 7) << 1) | (config[1] >> 7)],
      channels = (config[1] >> 3) & 15;

    const sizes = find(view, table, "stsz"),
      fixed = view.getUint32(sizes.from + 4),
      count = view.getUint32(sizes.from + 8),
      size = i => fixed || view.getUint32(sizes.from + 12 + 4 * i);
    const offsets32 = find(view, table, "stco"),
      offsets = offsets32 ?? find(view, table, "co64"),
      chunks = view.getUint32(offsets.from + 4),
      offset = i => (offsets32 ? view.getUint32(offsets.from + 8 + 4 * i) : Number(view.getBigUint64(offsets.from + 8 + 8 * i)));
    const perChunk = find(view, table, "stsc"),
      runs = view.getUint32(perChunk.from + 4),
      firstChunk = r => view.getUint32(perChunk.from + 8 + 12 * r),
      samplesIn = r => view.getUint32(perChunk.from + 8 + 12 * r + 4);

    let failure = null;
    const decoder = new AudioDecoder({
      // ここで投げた例外はデコーダーが握りつぶして先へ進むので、自分で受けて止める
      output: audio => {
        try {
          onAudio(audio);
        } catch (e) {
          failure ??= e;
        } finally {
          audio.close();
        }
      },
      error: e => (failure = e),
    });
    decoder.configure({ codec: "mp4a.40." + (config[0] >> 3), sampleRate: rate, numberOfChannels: channels, description: config });
    for (let chunk = 0, sample = 0, run = 0; chunk < chunks && sample < count; chunk++) {
      while (run + 1 < runs && firstChunk(run + 1) <= chunk + 1) run++;
      const n = samplesIn(run);
      let total = 0;
      for (let k = 0; k < n; k++) total += size(sample + k);
      const data = await file.slice(offset(chunk), offset(chunk) + total).arrayBuffer();
      for (let k = 0, at = 0; k < n && sample < count; k++, sample++) {
        decoder.decode(new EncodedAudioChunk({ type: "key", timestamp: Math.round((sample * 1024e6) / rate), data: new Uint8Array(data, at, size(sample)) }));
        at += size(sample);
      }
      // 読む方が速いので、デコーダーが追いつくのを待つ
      while (decoder.decodeQueueSize > 200) await new Promise(resolve => decoder.addEventListener("dequeue", resolve, { once: true }));
      if (failure) throw failure;
      onProgress?.(sample / count);
    }
    await decoder.flush();
    if (failure) throw failure;
    return;
  }
  throw new Error("no AAC track");
}
