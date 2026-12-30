# Developer guide

[日本語](DEVELOP.md)

How BeepDump Web works, and how to build and test it. How to use it is in [README_en.md](README_en.md).

## Layout

| Where | What |
|---|---|
| `src/Core/` | The analysis that reads recordings. A copy of `BeepDump/src/BeepDump.Core/*.cs` from [PC-E500 BEEP ROMDump](https://github.com/litchi-gh/pc-e500_beep_romdumper) |
| `src/Session.cs` | The entry points JavaScript calls. Holds the same decisions and texts as the Windows app's window (`MainForm.cs`) |
| `src/wwwroot/app.js` | The page |
| `src/wwwroot/worker.js` | The Web Worker that runs the .NET runtime. Reads a recording and hands it to `Session` |
| `src/wwwroot/mov.js` | Takes only the AAC audio out of a MOV / MP4 / M4A file and decodes it with WebCodecs |
| `src/wwwroot/style.css`, `fonts/` | The look: PC-E500 colors and shapes, the same as APLINKS Web. The font is DotGothic16 |
| `docs/` | The site, made by `build.ps1`. GitHub Pages serves this folder |
| `tests/e2e.py` | Reads recordings through the page and compares the saved ROM with the expected one |
| `proto/` | The first trial and its measurements, in Japanese ([proto/README.md](proto/README.md)) |

## How it works

```mermaid
%%{init: {"flowchart": {"htmlLabels": false}}}%%
flowchart LR
  file["Recording"] --> page["app.js (page)"]
  page -- "File" --> worker["worker.js (Web Worker)"]
  worker -- "16-bit audio" --> session["Session.cs (.NET WebAssembly)"]
  session -- "Result, ROM" --> worker
  worker --> page
```

- **The analysis runs in a Web Worker.** The worker does not answer while it analyzes, but the page stays responsive. `Session` reports progress by calling a JavaScript function (`progress`).
- **Page and worker:** the page sends `{ id, fn, args }`; the worker calls the `Session` function of that name and returns `{ id, result }`. Only `read` and `pcm` are the worker's own functions.
- **Reading recordings:** three ways, by format.

  | Format | Read by |
  |---|---|
  | WAV (starts with `RIFF`) | `Session.AppendWav`, with the core's `WavReader` |
  | MOV, MP4, M4A | `mov.js` finds the AAC track in `moov`, reads only that part of the file, and feeds WebCodecs' `AudioDecoder`. The video is never read |
  | Anything else (MP3 and so on), or a browser without WebCodecs | `OfflineAudioContext.decodeAudioData` on the page, which sends 48 kHz audio to the worker (Web Audio is not available in workers) |

- **Telling recordings apart:** the Windows app uses the SHA-256 of the file; the web version uses the SHA-256 of the decoded audio, so it never has to read a whole file. A renamed copy still counts as the same recording.

### Why one thread

The multi-threaded .NET WebAssembly build was tried too, but it stopped midway and never finished on a CSAVE M recording and on a hard recording ([proto/README.md](proto/README.md)). So the analysis runs on one thread. This also avoids the HTTP headers (COOP / COEP) that threads need, which GitHub Pages cannot send.

### Memory

The app may use up to the 4GB WebAssembly limit (`EmccMaximumHeapSize`). A 22-minute CSAVE M recording takes about 2.3GB.

## Building

You need:

- The .NET 10 SDK
- `dotnet workload install wasm-tools`

```powershell
./build.ps1
```

It builds with `dotnet publish` (AOT) and remakes `docs/`. This takes a few minutes. Commit `docs/` with the built files.

- **No precompressed files** (`-p:CompressionEnabled=false`): GitHub Pages does not use `.br` and `.gz`.
- **Git must not change line endings in `docs/`** (`docs/** -text` in `.gitattributes`): the .NET loader checks file hashes, so changed line endings stop it from starting.

## Running it

Run `python -m http.server 8000 --bind 127.0.0.1` in `docs/` and open http://127.0.0.1:8000/ in Chrome. If you changed only HTML, CSS or JavaScript in `src/wwwroot/`, copying those files into `docs/` is enough to try them.

## Testing

`tests/e2e.py` drives Chrome with Playwright: it reads recordings through the page, saves the ROM with "Save ROM", and compares it with the expected ROM. Make the expected ROM by reading the same recordings with the Windows `beepdump decode`.

```powershell
beepdump decode --force -o expected.rom recording.MOV
uv run --with playwright python tests/e2e.py docs expected.rom recording.MOV
```

- Give as many recordings as you like. For models with an extension ROM, add `--model 1`.
- `--limit` sets how long to wait, in seconds (default 600).

### What was checked

With `tests/e2e.py`, on a Core i5-1235U PC with Windows 11 and Chrome. In every case the saved ROM was the same as the Windows `beepdump` output.

| Recording | Format | Result | Time |
|---|---|---|---|
| PC-E500, machine code, 15 min | MOV (iPhone video) | 1024 / 1024 blocks | 52.6 s |
| PC-U6000, machine code, 15 min (hard) | MOV (iPhone video) | 1011 + 13 repaired blocks | 1573.5 s |
| PC-E500, CSAVE M, 22 min | MOV (iPhone video) | 1024 blocks (one recording, so not confirmed) | 489.1 s |
| The first 100 seconds of it | MOV, MP4 (with video), M4A, WAV, MP3 | 105 blocks | 20–31 s |

## Updating the core

After a fix to the ROMDump core, copy `BeepDump/src/BeepDump.Core/*.cs` into `src/Core/` again, then build and test. Do not edit `src/Core/` by hand; fix ROMDump instead.

## Pitfalls

- **JavaScript typed arrays cannot be passed to `Span<T>` parameters of `[JSExport]` methods** (it fails with "Expected MemoryViewType"). Take a `byte[]` instead. The 16-bit audio also arrives as `byte[]` and is read with `MemoryMarshal.Cast`.
- **The multi-threaded .NET build did not start in a Chrome opened by Playwright.** It starts in an ordinary Chrome. The single-threaded build works under Playwright.
- AOT builds work from a path with Japanese characters.
