// 画面。録音を受け取って worker.js に読ませ、結果を表示する。文と判断は BeepDump（Windows 版）の画面と同じにする。
// 録音も ROM も、このブラウザーの外には送らない。

const $ = id => document.getElementById(id);
const TapeMethod = 2;
const Models = [
  ["PC-E500 / E500PJ / E550 / 1480U / 1490UII（本体 256KB）", "PC-E500 / E500PJ / E550 / 1480U / 1490UII (main 256KB)"],
  ["PC-E650 / PC-U6000（拡張 128KB + 本体 256KB）", "PC-E650 / PC-U6000 (extension 128KB + main 256KB)"],
];

let english = (localStorage.getItem("language") ?? (navigator.language.startsWith("ja") ? "ja" : "en")) === "en";
let running = true; // 準備ができるまでは録音を受け付けない
let reading = false;
const t = (japanese, englishText) => (english ? englishText : japanese);

// ---- worker との受け渡し ----
const worker = new Worker("worker.js", { type: "module" });
const waiting = new Map();
let nextId = 0;
const ready = new Promise((resolve, reject) => {
  worker.addEventListener("message", ({ data }) => {
    if (data.ready) resolve();
    else if (data.progress) showProgress(data.progress);
    else if (waiting.has(data.id)) {
      const { ok, fail } = waiting.get(data.id);
      waiting.delete(data.id);
      if ("error" in data) fail(new Error(data.error));
      else ok(data.result);
    }
  });
  worker.addEventListener("error", e => reject(new Error(e.message || "worker")));
});
/** Session の関数を呼ぶ。 */
const call = (fn, ...args) =>
  new Promise((ok, fail) => {
    const id = nextId++;
    waiting.set(id, { ok, fail });
    worker.postMessage({ id, fn, args });
  });

let currentName = "";
function showProgress({ text, value, loading }) {
  $("status").textContent = loading ? `${currentName}: ${t("音声を読み込み中", "Loading audio")}` : text;
  $("bar").hidden = false;
  $("bar").value = Math.max(0, Math.min(1, value));
}

// ---- 表示 ----
const model = () => $("model").selectedIndex;
const method = () => $("method").selectedIndex;
const log = text => {
  $("log").value += text + "\n";
  $("log").scrollTop = $("log").scrollHeight;
  // 記録はふだん畳んでおき、注意と読めなかったことは見えるようにする
  if (/注意|Note|読めません|could not/.test(text)) $("logBox").open = true;
};

/** 見出し。Windows 版と同じ「1. ...」の文の番号を、丸の中に出す。 */
function heading(id, text) {
  const [, number, rest] = text.match(/^(\d)\. (.*)$/s);
  const badge = document.createElement("span");
  badge.className = "num";
  badge.textContent = number;
  $(id).replaceChildren(badge, rest);
}

function updateTexts() {
  document.documentElement.lang = english ? "en" : "ja";
  document.title = t("BeepDump Web - BEEP の音から ROM を復元", "BeepDump Web - rebuild a ROM from BEEP tones");
  $("subtitle").textContent = t("BEEP の音から ROM を復元", "Rebuild a ROM from BEEP tones");
  $("dropHint").textContent = t("MOV / MP4 / M4A / WAV をここへドロップ。何本でも追加できます。", "Drop MOV / MP4 / M4A / WAV here. You can add several.");
  $("logTitle").textContent = t("詳しい記録", "Details");
  $("modelLabel").textContent = t("機種", "Model");
  $("methodLabel").textContent = t("打ち込み", "Program");
  $("addText").textContent = t("録音を追加...", "Add recording...");
  $("saveButton").textContent = t("ROM を保存...", "Save ROM...");
  $("clearButton").textContent = t("最初からやり直す", "Start over");
  $("privacy").textContent = t(
    "録音と ROM はこのブラウザーの中だけで扱い、どこにも送りません。",
    "Recordings and the ROM stay in this browser; nothing is uploaded."
  );
  const m = model(),
    k = method();
  $("model").replaceChildren(...Models.map(([ja, en]) => new Option(t(ja, en))));
  $("model").selectedIndex = Math.max(0, m);
  $("method").replaceChildren(
    new Option(t("BASIC 版（打ち込み少、本体 256KB 約 2 時間）", "BASIC (short to type, 256KB in about 2 hours)")),
    new Option(t("機械語版（おすすめ。本体 256KB 約 15 分）", "Machine code (recommended, 256KB in about 15 min)")),
    new Option(t("CSAVE M（打ち込みは 1 行。本体 256KB 約 22 分、2 回録音で確認）", "CSAVE M (one line to type, 256KB in about 22 min, record twice)"))
  );
  $("method").selectedIndex = k < 0 ? 1 : k; // おすすめの機械語版
}

function showSteps() {
  const tape = method() === TapeMethod,
    fast = method() === 1;
  heading("thirdStep", t("3. 読み取り結果", "3. Result"));
  const legend = [
    ["--good", tape ? t("2 回の録音が一致", "two recordings agree") : t("読めた", "read")],
    ["--repaired", tape ? t("読めたが 1 回だけで未確認", "read once, not confirmed") : t("修復して読めた", "repaired")],
    ["--failed", t("読めなかった", "not read")],
    ["--empty", t("未録音", "not recorded")],
  ];
  $("legend").replaceChildren(
    ...legend.map(([color, text]) => {
      const item = document.createElement("li");
      item.style.setProperty("--dot", `var(${color})`);
      item.textContent = text;
      return item;
    })
  );
  heading(
    "secondStep",
    tape
    ? t(
        "2. 次の命令を打ちます。ENTER の前に録音を始め、音が止まって > が出るまで待ちます（本体 256KB で約 22 分）。",
        "2. Type the command below. Start recording before pressing ENTER, and wait for the sound to stop and > to appear (about 22 min for 256KB)."
      )
    : t(
        "2. RUN すると ? が 2 回出ます。次の開始番地・終了番地を順に答えます（&H も打ちます）。ENTER の前に録音を始めます。",
        "2. RUN asks ? twice. Answer the start and end addresses below (type the &H too). Start recording before pressing ENTER."
      )
  );
  heading(
    "firstStep",
    tape
    ? t(
        "1. プログラムは要りません。BASIC の RUN モードにします。読み違いに気づけるように、同じ範囲を 2 回録音します。",
        "1. No program is needed. Go to BASIC RUN mode. Record each range twice, so that misreads can be found."
      )
    : fast
      ? t(
          "1. 1 行目（行番号なし）を最初に 1 回だけ実行すると、メニューに戻ります。BASIC キーで PRO モードに入り、残りの行を打ち込みます。",
          "1. Run the first line (no line number) once; it returns to the menu. Press BASIC to reach PRO mode and type the other lines."
        )
      : t("1. ポケコンに打ち込みます（PRO モード）。録音中はキーに触らないでください。", "1. Type this in (PRO mode). Do not touch the keys while recording.")
  );
}

/** ブロックを 1 つずつマス目で描く。範囲ごとに見出しを付ける。 */
function drawMap(text) {
  const canvas = $("map"),
    ranges = text.split("|"),
    starts = model() === 1 ? [0x20000, 0xc0000] : [0xc0000],
    width = canvas.clientWidth,
    columns = 64,
    cell = Math.max(3, Math.floor(width / columns)),
    gap = cell >= 8 ? 2 : 1,
    label = 20,
    spacing = 10;
  const height = ranges.reduce((sum, r) => sum + label + Math.ceil(r.length / columns) * cell + spacing, 0);
  const scale = devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  canvas.style.height = height + "px";
  const g = canvas.getContext("2d"),
    style = getComputedStyle(document.documentElement),
    colors = { g: "--good", y: "--repaired", r: "--failed", "-": "--empty" };
  g.scale(scale, scale);
  g.font = "600 12px ui-monospace, Consolas, monospace";
  let y = 0;
  ranges.forEach((states, n) => {
    const start = starts[n];
    g.fillStyle = style.getPropertyValue("--muted");
    g.fillText(`${start.toString(16).toUpperCase().padStart(5, "0")}-${(start + states.length * 256 - 1).toString(16).toUpperCase()}`, 0, y + 13);
    y += label;
    for (let i = 0; i < states.length; i++) {
      g.fillStyle = style.getPropertyValue(colors[states[i]]);
      g.beginPath();
      g.roundRect((i % columns) * cell, y + Math.floor(i / columns) * cell, cell - gap, cell - gap, cell / 5);
      g.fill();
    }
    y += Math.ceil(states.length / columns) * cell + spacing;
  });
  canvas.setAttribute("aria-label", t(`読めたブロック ${[...text].filter(c => c === "g" || c === "y").length} / ${text.replace(/\|/g, "").length}`, `${[...text].filter(c => c === "g" || c === "y").length} of ${text.replace(/\|/g, "").length} blocks read`));
}

/** 未録音の範囲、状態、マス目、ボタンを、集めたブロックに合わせて更新する。 */
async function update() {
  showSteps();
  $("source").textContent = await call("Source", method(), model());
  $("answers").textContent = await call("Answers", method(), model());
  drawMap(await call("Map", model()));
  const readiness = await call("Readiness", model());
  $("saveButton").disabled = running || readiness === 0;
  $("clearButton").disabled = running;
  $("addButton").classList.toggle("disabled", running);
  $("files").disabled = running;
  $("model").disabled = $("method").disabled = $("language").disabled = running;
  if (!running) {
    $("status").textContent = await call("Status", method(), model());
    $("bar").hidden = true;
  }
}

// ---- 録音を読む ----
/** Web Audio で読む。WebCodecs で読めない形式（MP3 など）や、WebCodecs のないブラウザー用。 */
async function webAudio(file) {
  const context = new OfflineAudioContext(1, 1, 48000);
  const buffer = await context.decodeAudioData(await file.arrayBuffer());
  const planes = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  await call("pcm", planes, buffer.sampleRate);
}

async function process(files) {
  if (running) {
    log(t("読み取りが終わってから追加してください。", "Add it after the current reading finishes."));
    return;
  }
  running = reading = true;
  try {
    await update();
    for (const file of files) {
      currentName = file.name;
      $("status").textContent = `${file.name}: ${t("音声を読み込み中", "Loading audio")}`;
      try {
        if (!(await call("read", file))) await webAudio(file);
      } catch (e) {
        log(t(`${file.name}: 音声を読めませんでした: ${e.message}`, `${file.name}: could not read the audio: ${e.message}`));
        continue;
      }
      const [kind, ...lines] = await call("Analyze", file.name);
      // CSAVE M の録音なら、足りない所も CSAVE M で録音できるように
      if (kind === "tape" && method() !== TapeMethod) $("method").selectedIndex = TapeMethod;
      lines.forEach(log);
      (await call("Warnings", model())).forEach(log);
      await update();
    }
  } catch (e) {
    // worker の .NET が止まった（メモリ切れなど）。何も出さないと、固まったのか読んでいるのか分からない
    $("bar").hidden = true;
    $("status").textContent = t(`止まりました。ページを読み込み直してください: ${e.message}`, `It stopped. Reload the page: ${e.message}`);
    log($("status").textContent);
    return;
  } finally {
    running = reading = false;
  }
  await update();
}

async function save() {
  const readiness = await call("Readiness", model());
  if (readiness === 1 && !confirm(t("まだ読めていない範囲があります。その部分を FFh で埋めて保存しますか？", "Some ranges are not read yet. Save with FFh in those ranges?"))) return;
  const rom = await call("Build", model());
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([rom], { type: "application/octet-stream" }));
  link.download = model() === 1 ? "PC-E650.rom" : "PC-E500.rom";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  log(t(`保存しました: ${link.download}`, `Saved: ${link.download}`));
}

// ---- 操作 ----
$("files").addEventListener("change", () => {
  const files = [...$("files").files];
  $("files").value = "";
  process(files);
});
$("saveButton").addEventListener("click", save);
$("clearButton").addEventListener("click", async () => {
  await call("Clear");
  $("log").value = "";
  await update();
});
$("model").addEventListener("change", update);
$("method").addEventListener("change", update);
$("language").addEventListener("change", async () => {
  english = $("language").value === "en";
  localStorage.setItem("language", english ? "en" : "ja");
  await call("SetEnglish", english);
  updateTexts();
  await update();
});
addEventListener("dragover", e => {
  e.preventDefault();
  document.body.classList.add("dragging");
});
addEventListener("dragleave", e => {
  if (!e.relatedTarget) document.body.classList.remove("dragging");
});
addEventListener("drop", e => {
  e.preventDefault();
  document.body.classList.remove("dragging");
  if (e.dataTransfer.files.length) process([...e.dataTransfer.files]);
});
// 読み取り中に閉じると、集めたブロックがなくなる
addEventListener("beforeunload", e => {
  if (reading) e.preventDefault();
});
addEventListener("resize", () => call("Map", model()).then(drawMap));

$("language").value = english ? "en" : "ja";
updateTexts();
showSteps();
$("status").textContent = t("準備中...", "Getting ready...");
try {
  await ready;
  await call("SetEnglish", english);
  running = false;
  await update();
} catch (e) {
  $("status").textContent = t(`起動できませんでした: ${e.message}`, `Could not start: ${e.message}`);
}
