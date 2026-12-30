# BeepDump Web — dump a ROM by sound, in the browser

[日本語](README.md)

This page takes the built-in ROM out of a PC-E500 series pocket computer with no extra hardware. You type one command or a short program into the pocket computer, which plays the ROM on its buzzer, and record it with a phone. Drop the recording on this page and it becomes a ROM file again.

It is the BeepDump Windows app of [PC-E500 BEEP ROMDump](https://github.com/litchi-gh/pc-e500_beep_romdumper), made to run in a browser with nothing to install. It reads recordings the same way as the Windows app.

![The BeepDump Web page: model and method choices, the program to type, the addresses to record, the drop area for recordings, and the grid of results for each block](images/screen_en.png)

## Nothing is uploaded

All reading happens inside the browser. Your recordings and the ROM made from them are not sent anywhere. Opening the page loads only the page's own program.

## An experimental application

**This is an experimental application and has not been tested enough.** Use it at your own risk. There is no warranty.

- Reading is as reliable as in the Windows app, and its cautions apply unchanged ([ROMDump README](https://github.com/litchi-gh/pc-e500_beep_romdumper/blob/main/README_en.md#this-is-an-experimental-application)).
- To be certain, use the machine-code version and record twice to check that they agree. CSAVE M has no check per block, so always record it twice.

## Supported models

**For SHARP PC-E500 series pocket computers only**, with an SC62015 (ESR-L) CPU:

| Model | ROM read | File saved |
|---|---|---|
| PC-E500, PC-E500PJ, PC-E550, PC-1480U, PC-1490UII | Main | 256KB |
| PC-E650, PC-U6000 | Main + extension | 384KB (extension, then main) |

The models and methods tried on real hardware are listed in the [ROMDump README](https://github.com/litchi-gh/pc-e500_beep_romdumper/blob/main/README_en.md#supported-models).

## Which method to use

There are three methods, and the page tells them apart by the sound. **CSAVE M if you would rather not type, the machine-code version if you want it quick.**

| | CSAVE M | Machine code | BASIC |
|---|---|---|---|
| To type | **One line** (no program) | 21 lines | 2 lines |
| Recording time for the 256KB main ROM | About 22 min × 2 | **About 15 min** | About 1.9 hours |
| How the data is checked | Compare two recordings | A check per block | A check per block (weak) |

## Requirements

| | |
|---|---|
| Browser | Chrome on a PC (checked on Windows 11) |
| Memory | About 1.5GB for a 15-minute recording, about 2.3GB for a 22-minute CSAVE M recording |
| Recordings | MOV, MP4, M4A, WAV, MP3 (the same recording in each format gave the same ROM as the Windows app) |
| First load | About 9MB |

- **Analysis time:** in Chrome on a Core i5-1235U PC, a clean 15-minute machine-code recording took about 50 seconds, a hard 15-minute one about 26 minutes, and a 22-minute CSAVE M recording about 8 minutes. The analysis runs on one CPU core, so it is slower than the Windows app (about 15 seconds, 3 minutes and 2 minutes for the same recordings). The harder the recording, the more analysis methods are tried, so the longer it takes.

## How to use it

### 1. Choose the model and method

Open the page and choose "Model" and "Program" at the top. What to type and the steps appear below them. The language selector at the top right switches between Japanese and English.

### 2. Enter the program

- **CSAVE M:** no program is needed. Go to BASIC RUN mode.
- **Machine code:** run the first line of step 1 on the page (no line number) once. It returns to the menu; press BASIC to reach PRO mode and type the other lines. Then go back to RUN mode.
- **BASIC:** type it in PRO mode and go back to RUN mode.

Pictures of the listings wrapped to the pocket computer's screen are in the [ROMDump BASIC folder](https://github.com/litchi-gh/pc-e500_beep_romdumper/tree/main/BASIC).

### 3. Record

Put the phone near the buzzer and record in a quiet room. A video is fine too; only the sound is used.

- **CSAVE M:** type the command from step 2 on the page and **start recording before pressing ENTER.** When `>` appears, stop recording. Then record the same thing once more.
- **Machine code, BASIC:** `RUN` asks `?` twice. Answer the start and end addresses from step 2 on the page, including the `&H`. **Start recording before the second ENTER.** When `>` appears, stop recording.

Do not touch the keys while it plays. The first time, try a short range such as `&HC0000`, `&HC0FFF` (about 20 seconds with the machine-code version).

### 4. Drop the recording

Drop the recording on the "Add recording" area, or click it to choose a file. When reading finishes, a grid shows the result for each block.

| Colour | Machine code, BASIC | CSAVE M |
|---|---|---|
| Green | Read | Two recordings agree |
| Yellow | Read after fixing a small misread | Read once, not confirmed |
| Red | Not read, or recordings disagree | Same |
| Grey | Not recorded yet | Same |

Reading a CSAVE M recording switches "Program" to CSAVE M.

### 5. Record what is missing

If there are red or grey cells, the ranges still missing appear in step 2. **Without closing the page**, record those ranges and drop the recording to fill the gaps. Closing or reloading the page loses what was read; dropping the earlier recordings again gives the same result.

### 6. Save the ROM

"Save ROM" downloads the ROM file (`PC-E500.rom` or `PC-E650.rom`). If ranges are still missing, they are filled with `FFh` (you are asked first).

For a PC-E650 or PC-U6000, record the main and extension ROMs separately and drop both.

## Troubleshooting

| Symptom | What to check |
|---|---|
| Stuck at "Getting ready..." | Reload the page. Old browsers cannot run it |
| "Could not read the audio" | Check the recording's format. Converting it to WAV always works |
| "No pattern could read this recording", "No tones were found" | The recording is too quiet or has loud noise. Move the phone closer to the buzzer and record again |
| "Could not read the CSAVE M header" | The start of the sound was cut off. Start recording before pressing ENTER |
| The page stops or disappears while reading | Not enough memory. Close other tabs, or record shorter ranges |
| Many red cells | Record the missing parts and add them. Avoid knocks and voices |
| Green, but you want to be sure | Record twice and drop both. Any disagreement turns red |
| CSAVE M is all yellow | That is normal. Record once more; matching blocks turn green |

For errors on the pocket computer, such as typing mistakes, see the [ROMDump README](https://github.com/litchi-gh/pc-e500_beep_romdumper/blob/main/README_en.md#troubleshooting).

## Running it on your own PC

`docs/` in this repository holds the whole page. With Python, run this in `docs/` and open http://127.0.0.1:8000/ in Chrome:

```text
python -m http.server 8000 --bind 127.0.0.1
```

Opening the file directly (`file://`) does not work. How to build it is in [DEVELOP_en.md](DEVELOP_en.md).

## License

The program and documents are under the [MIT License](LICENSE). Licenses of the bundled .NET runtime and others are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The contents of a ROM belong to SHARP and other rights holders. Use a dumped ROM only with your own machine, and do not publish or share it. This project is not affiliated with SHARP.
