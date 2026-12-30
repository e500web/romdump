# 開発の手引き

[English](DEVELOP_en.md)

BeepDump Web のしくみ、ビルド、テストのしかたです。使い方は [README.md](README.md) にあります。

## 構成

| 場所 | 中身 |
|---|---|
| `src/Core/` | 録音を読む解析。[PC-E500 BEEP ROMDump](https://github.com/litchi-gh/pc-e500_beep_romdumper) の `BeepDump/src/BeepDump.Core/*.cs` のコピー |
| `src/Session.cs` | JavaScript から呼ぶ入り口。Windows 版の画面（`MainForm.cs`）と同じ判断と文を持つ |
| `src/wwwroot/app.js` | 画面 |
| `src/wwwroot/worker.js` | .NET のランタイムを動かす Web Worker。録音を読んで `Session` に渡す |
| `src/wwwroot/mov.js` | MOV / MP4 / M4A から AAC の音声だけを取り出し、WebCodecs で PCM にする |
| `src/wwwroot/style.css`、`fonts/` | 見た目。色と部品の形は APLINKS Web と同じ PC-E500 風。字は DotGothic16 |
| `docs/` | `build.ps1` が作るサイト。GitHub Pages はここを配る |
| `tests/e2e.py` | 画面から録音を読ませて保存した ROM を、期待する ROM と比べる |
| `proto/` | 最初の試作と、そのときの測定（[proto/README.md](proto/README.md)） |

## しくみ

```mermaid
%%{init: {"flowchart": {"htmlLabels": false}}}%%
flowchart LR
  file["録音ファイル"] --> page["app.js（画面）"]
  page -- "File" --> worker["worker.js（Web Worker）"]
  worker -- "16 bit の音声" --> session["Session.cs（.NET WebAssembly）"]
  session -- "結果、ROM" --> worker
  worker --> page
```

- **解析は Web Worker で動きます。** 解析の間、Worker は応えなくなりますが、画面は固まりません。進み具合は `Session` から JavaScript の関数（`progress`）を呼んで知らせます。
- **画面と Worker のやりとり:** 画面は `{ id, fn, args }` を送り、Worker は `Session` の同じ名前の関数を呼んで `{ id, result }` を返します。`read` と `pcm` だけは Worker 自身の関数です。
- **録音の読み方:** 形式によって 3 通りです。

  | 形式 | 読むところ |
  |---|---|
  | WAV（先頭が `RIFF`） | `Session.AppendWav` が、Core の `WavReader` で読む |
  | MOV、MP4、M4A | `mov.js` が `moov` から AAC のトラックを探し、その部分だけをファイルから読んで、WebCodecs の `AudioDecoder` に渡す。映像は読まない |
  | それ以外（MP3 など）、WebCodecs のないブラウザー | 画面の `OfflineAudioContext.decodeAudioData` で読み、48 kHz の音声を Worker に送る（Web Audio は Worker の中で使えない） |

- **同じ録音の見分け方:** Windows 版はファイルの内容の SHA-256 で見分けますが、Web 版は読んだ音声の SHA-256 で見分けます。ファイル全体を読まずに済むようにするためです。名前を変えたコピーも同じ録音と分かります。

### 1 スレッドで動かす理由

.NET の WebAssembly の複数スレッド版も試しましたが、CSAVE M の録音と読みにくい録音で、解析の途中で止まって終わりませんでした（[proto/README.md](proto/README.md)）。そのため 1 スレッドで動かします。GitHub Pages で複数スレッドに要る HTTP ヘッダー（COOP / COEP）を送る工夫も要りません。

### メモリ

WebAssembly の上限の 4GB まで使えるようにしています（`EmccMaximumHeapSize`）。CSAVE M の 22 分の録音で約 2.3GB 使います。

## ビルド

必要なもの:

- .NET 10 SDK
- `dotnet workload install wasm-tools`

```powershell
./build.ps1
```

`dotnet publish`（AOT）でビルドし、`docs/` を作り直します。数分かかります。ビルドしたファイルは `docs/` ごとコミットします。

- **圧縮ファイルは作りません**（`-p:CompressionEnabled=false`）。GitHub Pages は `.br` と `.gz` を使わないからです。
- **`docs/` の改行を Git に変えさせません**（`.gitattributes` の `docs/** -text`）。.NET の読み込みはファイルのハッシュを確かめるので、改行が変わると起動しません。

## 動かす

`docs/` で `python -m http.server 8000 --bind 127.0.0.1` を実行し、Chrome で http://127.0.0.1:8000/ を開きます。`src/wwwroot/` の HTML、CSS、JavaScript だけを直したときは、`docs/` にコピーすれば確かめられます。

## テスト

`tests/e2e.py` は、Playwright で Chrome を動かし、画面から録音を読ませて「ROM を保存」で保存した ROM を、期待する ROM と比べます。期待する ROM は、同じ録音を Windows 版の `beepdump decode` で読んで作ります。

```powershell
beepdump decode --force -o expected.rom 録音.MOV
uv run --with playwright python tests/e2e.py docs expected.rom 録音.MOV
```

- 録音を何本でも並べられます。拡張 ROM のある機種は `--model 1` を付けます。
- 待つ時間の上限は `--limit`（秒、既定 600）です。

### 確かめたこと

Core i5-1235U、Windows 11、Chrome で、`tests/e2e.py` で確かめました。どれも保存した ROM は Windows 版の `beepdump` と同じでした。

| 録音 | 形式 | 結果 | 時間 |
|---|---|---|---|
| PC-E500 の機械語版、15 分 | MOV（iPhone の録画） | 1024 / 1024 ブロック | 52.6 秒 |
| PC-U6000 の機械語版、15 分（読みにくい） | MOV（iPhone の録画） | 1011 + 修復 13 ブロック | 1573.5 秒 |
| PC-E500 の CSAVE M、22 分 | MOV（iPhone の録画） | 1024 ブロック（1 回だけなので未確認） | 489.1 秒 |
| 同じ録音の最初の 100 秒 | MOV、MP4（映像あり）、M4A、WAV、MP3 | 105 ブロック | 20〜31 秒 |

## Core の更新

ROMDump の Core を直したら、`BeepDump/src/BeepDump.Core/*.cs` を `src/Core/` にコピーし直して、ビルドとテストをします。`src/Core/` は手で直さず、直すときは ROMDump の方を直します。

## はまったこと

- **JavaScript の型付き配列は、`[JSExport]` の `Span<T>` の引数に渡せません**（「Expected MemoryViewType」で失敗します）。`byte[]` で受け取ります。16 bit の音声も `byte[]` で受け取り、`MemoryMarshal.Cast` で読みます。
- **Playwright で開いた Chrome では、.NET の複数スレッド版が起動しませんでした。** 普通の Chrome では起動します。1 スレッド版は Playwright でも動きます。
- 日本語を含むパスでも、AOT のビルドは通ります。
