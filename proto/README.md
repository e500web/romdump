# ROMDump Web 版の試作（2026-12-21）

BeepDump.Core（C#）をそのまま WASM にして、実機の録音で時間とデータを確かめたもの。公開用ではない。

- `wasm/`: .NET WASM。`Core/` に `ROMDump/BeepDump/src/BeepDump.Core/*.cs` をコピーして使う。
  ASCII だけのパスに置き、`dotnet publish -c Release -o out`（複数スレッド版は `-p:MT=1`）。
- `mov/`: MOV / MP4 の AAC だけを読み、WebCodecs で PCM にする（`mov.js`）。
- `native/`: 比較用の Windows 版。`Core/` は同じくコピーする。
- `run.py`、`dec.py`: Playwright で測る。`mtraw.py`: 複数スレッド版用。Playwright では起動中に止まるので、普通の Chrome を使う。

## 結果（Core i5-1235U、Chrome）

| 録音 | Windows 版 | WASM 1 スレッド | WASM 複数スレッド |
|---|---|---|---|
| BEEPFAST_E500_S3A（15 分） | 13 秒 | 92 秒 | 27 秒 |
| CSAVEM_E500_S3A（22 分） | 124 秒 | 315 秒 | 50% で止まる（2 回とも終わらない） |
| BEEPFAST_U6000_S3A（読みにくい） | 162〜203 秒 | 61 分で打ち切り（下の修正なし） | 3 番目のパターンで止まる（修正あり） |

読み終えたものは、すべて Windows 版と同じデータ。

## 見つけたこと

- ffmpeg で WAV にした BEEPFAST_U6000_S3A は、2 番目のパターンが学習に失敗し、全ブロックを読んで 1 つも読めない（704 秒）。
  `FastDecoder` の見本読み（`wanted != null`）で `known.Length == 0` なら `return []` とすると、843 秒が 162 秒になり、データは同じ。
- この録音の 1024 ブロック中 993 は、学習のあと 6〜10 秒で読める。残りの時間は読み直しと修復。
