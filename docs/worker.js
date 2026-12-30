// 解析は時間がかかるので、画面が固まらないように Web Worker で動かす。
// 画面からは { id, fn, args } が届き、Session の同じ名前の関数を呼んで { id, result } を返す。
// fn が "read" なら、録音ファイルを読んで Session に渡す。
import { dotnet } from "./_framework/dotnet.js";
import { decode } from "./mov.js";

const Chunk = 1 << 20; // Session に一度に渡すサンプルの数

const runtime = await dotnet.create();
runtime.setModuleImports("session", {
  progress: (text, value) => postMessage({ progress: { text, value } }),
});
const config = runtime.getConfig();
const { Session } = await runtime.getAssemblyExports(config.mainAssemblyName);
await runtime.runMain(config.mainAssemblyName, []);

/** チャンネルを交互に並べた 16 bit の値を、まとめて Session に渡す。 */
class Feeder {
  constructor(channels, rate) {
    Session.Begin(channels, rate);
    this.channels = channels;
    this.buffer = new Int16Array(Chunk * channels);
    this.used = 0;
  }
  /** planes はチャンネルごとの -1〜1 の値。 */
  add(planes, frames) {
    const c = this.channels;
    for (let i = 0; i < frames; i++) {
      if (this.used === this.buffer.length) this.flush();
      for (let k = 0; k < c; k++) this.buffer[this.used++] = Math.max(-32768, Math.min(32767, Math.round(planes[k][i] * 32768)));
    }
  }
  flush() {
    if (this.used) Session.Append(new Uint8Array(this.buffer.buffer, 0, this.used * 2));
    this.used = 0;
  }
}

/**
 * 録音を読んで Session に渡す。WAV は Session が自分で読む。MOV / MP4 / M4A の AAC は WebCodecs で読む。
 * @returns {Promise<boolean>} 読めなければ false（画面側で Web Audio を試す）。
 */
async function read(file) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (String.fromCharCode(...head) === "RIFF") return Session.AppendWav(new Uint8Array(await file.arrayBuffer()));
  if (typeof AudioDecoder === "undefined") return false;
  let feeder = null,
    planes = [];
  try {
    await decode(file, audio => {
      const frames = audio.numberOfFrames,
        c = audio.numberOfChannels;
      feeder ??= new Feeder(c, audio.sampleRate);
      if (planes.length !== c || planes[0].length < frames) planes = Array.from({ length: c }, () => new Float32Array(frames));
      for (let k = 0; k < c; k++) audio.copyTo(planes[k], { planeIndex: k, format: "f32-planar" });
      feeder.add(planes, frames);
    }, fraction => postMessage({ progress: { loading: true, value: fraction } }));
  } catch {
    return false;
  }
  if (!feeder) return false;
  feeder.flush();
  return true;
}

/** 画面側の Web Audio で読んだ音声を受け取る。 */
function pcm(planes, rate) {
  const feeder = new Feeder(planes.length, rate);
  feeder.add(planes, planes[0].length);
  feeder.flush();
}

onmessage = async ({ data: { id, fn, args } }) => {
  try {
    const result = fn === "read" ? await read(...args) : fn === "pcm" ? pcm(...args) : Session[fn](...args);
    postMessage({ id, result });
  } catch (e) {
    postMessage({ id, error: String(e?.message ?? e) });
  }
};
postMessage({ ready: true });
