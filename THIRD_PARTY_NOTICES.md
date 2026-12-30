# Third-party notices

## BeepDump の解析（`src/Core/`）

`src/Core/` は、PC-E500 BEEP ROMDump（https://github.com/litchi-gh/pc-e500_beep_romdumper ）の `BeepDump/src/BeepDump.Core/` のコピーです。このリポジトリと同じ作者の作品で、同じ MIT License です。

## .NET の WebAssembly ランタイム（`docs/_framework/`）

`docs/_framework/` のファイルは .NET 10 の SDK でビルドしたもので、.NET のランタイム（Mono）とライブラリを含みます。

- Copyright (c) .NET Foundation and Contributors
- License: MIT License。全文は [third_party/dotnet/LICENSE.TXT](third_party/dotnet/LICENSE.TXT) にあります。
- ランタイムが含むほかのソフトウェア（musl libc、mimalloc など）の表示は、[third_party/dotnet/THIRD-PARTY-NOTICES.TXT](third_party/dotnet/THIRD-PARTY-NOTICES.TXT) にあります。どちらも、.NET の `Microsoft.NETCore.App.Runtime.Mono.browser-wasm` 10.0.16 のパックからコピーしました。

`docs/_framework/dotnet.native.*.js` と `dotnet.native.*.wasm` は Emscripten（https://emscripten.org 、MIT License / University of Illinois/NCSA Open Source License）でリンクされており、Emscripten のランタイムの一部を含みます。

## フォント DotGothic16（`src/wwwroot/fonts/`、`docs/fonts/`）

画面の字は DotGothic16（https://github.com/fontworks-fonts/DotGothic16 ）です。

- Copyright 2020 The DotGothic16 Project Authors
- License: SIL Open Font License 1.1。全文は [src/wwwroot/fonts/OFL.txt](src/wwwroot/fonts/OFL.txt) にあります。

## 商標

SHARP、PC-E500 は各社の商標です。このプロジェクトはシャープ株式会社とは関係がありません。
