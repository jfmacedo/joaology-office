# Hardware and local AI benchmark

**Date:** 29 December 2026. **Work item:** S00-07.
These are measurements from one Mac, not guarantees. The first 3D test used a synthetic scene. [Office rendering](#office-rendering) has the results for the real office.

## Summary

- Local AI works, on the CPU only. `qwen3:4b-instruct` wrote about 8 to 13 tokens per second.
- The synthetic scene held 60 FPS at every quality level, including while the 4B model was generating.
- Long prompts are the main delay: about 900 tokens took 19 seconds before the first word appeared.
- Both models made language mistakes that matter for Charlotte. See [OD-08](../roadmap/OPEN_DECISIONS.md#od-08-tested-models-make-language-mistakes).

## Test machine

| Item | Value |
|---|---|
| System | macOS 14.5, x86_64 |
| CPU | Intel Core i7-9750H, 6 cores, AVX2 |
| Memory | 16 GB, with normal desktop apps open |
| Graphics | AMD Radeon Pro 5300M (4 GB) and Intel UHD Graphics 630 |
| Free disk before downloads | About 239 GB |
| Software | Node.js 22.20.0, Chrome 159 |
| Power | Mains |

## Runtimes considered

| Runtime | Intel Mac support | Result |
|---|---|---|
| [Ollama](https://docs.ollama.com/macos) 0.40.26 | macOS 14 or newer, CPU only | Tested; 199 MB archive, 616 MB unpacked, MIT |
| [llama.cpp](https://github.com/ggml-org/llama.cpp/releases) | Recent releases checked had no prebuilt Intel version | Not tested; would need compiling |
| [LM Studio](https://lmstudio.ai/docs/app/system-requirements) | Not supported | Rejected |

## Models considered

Sizes and licences come from the Ollama registry. Only the first two were downloaded.

| Model | Download | Licence |
|---|---|---|
| `qwen3:4b-instruct` | 2.5 GB | Apache-2.0 |
| `qwen3:1.7b` | 1.4 GB | Apache-2.0 |
| `granite4:3b` | 2.1 GB | Apache-2.0 |
| `qwen3.5:2b` | 2.7 GB | Apache-2.0 |
| `ministral-3:3b` | 3.0 GB | Apache-2.0 |
| `gemma3:4b` | 3.4 GB | Gemma Terms of Use |
| `llama3.2:3b` | 2.0 GB | Llama 3.2 Community License |

## Inference results

One run per prompt, answers limited to 100 tokens, 4,096-token context. Speeds exclude the warm-up prompt.

| Measurement | `qwen3:4b-instruct` | `qwen3:1.7b` |
|---|---|---|
| Load time | 4.2 s | 2.6 s |
| Output speed | 8.3 to 12.8 tokens/s | 18.1 to 25.0 tokens/s |
| First word, short prompt | 0.3 to 1.0 s | 0.2 to 0.5 s |
| First word, about 900-token prompt | 19.0 s | 8.2 s |
| Peak memory | 3.3 GB | 2.0 GB |

### Answer quality

This was a quick manual check of one answer per task, not a formal evaluation.

| Task | `qwen3:4b-instruct` | `qwen3:1.7b` |
|---|---|---|
| Brief English list | Good | Good |
| French correction | **Wrong:** called the correct "je suis allé" an error | Correct sentence; answer cut off |
| Brazilian Portuguese explanation | Good | Good |
| Czech translation | Small grammar error | **Wrong** |
| Spanish translation | Correct | **Wrong** |
| JSON output | Valid | Valid |
| Find a fact in a long prompt | No answer within 100 tokens | Correct |

## 3D results

Three.js 0.188.0 in Chrome, in a 1792 x 944 window. The scene had 12 rooms, basic furniture and 9 moving figures. Each level was measured for 6 seconds. The display limits results to 60 FPS.

| Quality | Resolution scale, shadows | Radeon | Radeon during 4B generation | Intel UHD 630 |
|---|---|---|---|---|
| Low | 1x, none | 60 FPS | 60 FPS | 60 FPS |
| Medium | 1.5x, 1024 px | 60 FPS | 60 FPS | 55 FPS |
| High | 2x, 2048 px | 60 FPS | 60 FPS | 32 FPS |

- The 4B model still wrote 9.7 tokens per second during the 3D test.
- Low mode meets the proposed 30 FPS target with this scene. The real office must be measured again in P05.
- Two earlier runs are excluded because they had long pauses. The page was then changed to restart any measurement interrupted by a hidden tab, and the pauses did not return.

## Office rendering

**Work item:** S01-07. Both versions were production builds of the furnished office, shown in the same 1368 × 769 point area in Chrome. "Before" is commit `0ce4212`, and "after" is the Medium level at the same resolution.

| Measurement | Radeon before | Radeon after | Intel before | Intel after |
|---|---|---|---|---|
| Frames per second while rotating | 60 | 60 | 46 | 60 |
| Frame time, median | 13.3 ms | 11.0 ms | 26.6 ms | 18.2 ms |
| Frame time without test overhead | 6.1 ms | 3.7 ms | 14.3 ms | 5.4 ms |
| JavaScript per frame | 2.4 ms | 0.8 ms | 4.2 ms | 1.3 ms |
| Key press to finished frame, median | 28 ms | 14 to 28 ms | 41 ms | 30 ms |
| First picture | 1.24 s | 0.72 s | 1.17 s | 0.67 s |

| Measurement | Before | After |
|---|---|---|
| Draw calls per frame | 152 | 26 |
| Triangles per frame | 772,000 | 289,000 |
| Triangles when walls change | 804,000 | 580,000 |
| Shape data on the graphics card | 19.5 MB | 8.5 MB |
| Pictures and shadows on the graphics card | 45 MB | 53 MB |
| Browser memory for the page | 140 MB | 111 to 121 MB |

| Level | Radeon FPS | Intel FPS | Intel frame time without overhead | Draw calls | Triangles |
|---|---|---|---|---|---|
| Low | 60 | 60 | 3.8 ms | 21 | 135,000 |
| Medium | 60 | 60 | 5.4 ms | 26 | 289,000 |
| High | 60 | 38 | 14.8 ms | 26 | 289,000 |

- 60 FPS is the limit of the screen, so frame time shows the difference better.
- Frame time waits until the graphics card has finished. Overhead is the same wait for an empty picture, measured each time and subtracted.
- Sign pictures need more graphics memory than before, because they are kept together with a margin around each one.
- In five views, at most 0.02% of pixels changed clearly between the approved version and Medium.
- Loading times are from a local server. The local model was not running.
- These results are for the whole office in view. Zoomed in, the Intel chip is slower: see below.

## Office with characters

**Work item:** S02-02. "Before" is the office without people (`5141378`) and "after" has all eight characters. The method and picture size are the same as above, at Medium.

| Measurement | Radeon before | Radeon after | Intel before | Intel after |
|---|---|---|---|---|
| FPS while rotating, whole office | 60 | 60 | 60 | 60 |
| Frame time, whole office | 10.6 ms | 10.9 ms | 18.5 ms | 20.9 ms |
| FPS while rotating, zoomed in 1.75 times | 60 | 60 | 41 | 40 |
| Frame time, zoomed in 1.75 times | 12.4 ms | 12.4 ms | 27.5 ms | 29.9 ms |
| Office visible | 0.74 s | 0.75 s | 0.69 s | 0.69 s |
| Characters visible | | 0.82 s | | 0.74 s |

| Measurement | Before | After |
|---|---|---|
| Draw calls per frame | 26 | 35 |
| Triangles, whole office | 289,000 | 328,000 |
| Triangles, zoomed in 1.75 times with detailed bodies | 288,000 | 380,000 |
| Shape data on the graphics card | 8.5 MB | 9.3 MB, or 11.4 MB with detailed bodies |
| Browser memory for the page | 112 MB | 115 MB |

| Level with characters | Radeon FPS | Intel FPS |
|---|---|---|
| Low | 60 | 60 |
| Medium | 60 | 60 |
| High | 60 | 37 |

- The Intel chip slows down when zoomed in because more of the picture is filled. This was already so without the characters.
- Memory was measured once per version.

## The eight Blender characters

"Before" uses the earlier shared models and "after" everyone's own Blender model. "Zoomed in" is four zoom steps. The method is the same as above.

| Measurement | Before | After |
|---|---|---|
| Intel, Low, whole office | 60 FPS, 11.7 ms | 60 FPS, 11.7 ms |
| Intel, Medium, whole office | 60 FPS, 21.0 ms | 59 FPS, 20.9 ms |
| Intel, Medium, zoomed in | 36 FPS, 32.7 ms | 36 FPS, 32.2 ms |
| Intel, High, zoomed in | 24 FPS, 49.0 ms | 23 FPS, 50.3 ms |
| Radeon, Medium, zoomed in | 60 FPS, 12.0 ms | 60 FPS, 12.5 ms |
| Radeon, High, zoomed in | 60 FPS, 14.9 ms | 60 FPS, 15.5 ms |
| Usual draw calls, Medium, whole office | 35 | 35 |
| Usual triangles, Medium, zoomed in | 380,000 | 461,000 |
| Textures, Low | 21 MB | 52 MB |
| Textures, Medium, whole office | 53 MB | 83 MB |
| Textures, Medium, zoomed in | 53 MB | 114 MB |
| Textures, High, zoomed in | 120 MB | 181 MB |
| Everything visible, Intel, Medium | 0.82 s | 0.96 s |
| Slowest single frame just after zooming in, Intel, Medium | 53 ms | 80 ms |
| Browser memory for the page | 121 MB | 122 MB |
| Character files | 2.9 MB | 7.0 MB |

- Speed hardly depends on the characters. Texture memory does. João's pictures are 2048 × 1024 and everyone else's 1024 × 512, which halves the total compared with giving everyone João's size.
- Results vary between runs. In another run the slowest frame after zooming in at High was 179 ms on the Intel GPU.
- Texture sizes are calculated from what the page sends to the graphics card. A small texture for the face movements, under 1 MB per person, is not included.
- Loading times are from a local server.

## Moving the CEO

**Work item:** S02-04, measured on 30 December 2026. Production build in Chrome, with the same picture area as above. "Zoomed in" is four zoom steps. One run of about 3.4 seconds walking and 2.5 seconds rotating per row.

| Measurement | Walking | Rotating the camera | Walking speed |
|---|---|---|---|
| Intel, Low, whole office | 60 FPS | 60 FPS | 3.0 m/s |
| Intel, Medium, whole office | 60 FPS | 60 FPS | 3.0 m/s |
| Intel, Medium, zoomed in | 43 FPS | 39 FPS | 3.0 m/s |
| Intel, High, zoomed in | 26 FPS | 23 FPS | 3.0 m/s |
| Radeon, Medium, zoomed in | 60 FPS | 60 FPS | 3.0 m/s |

- Walking is no slower than rotating the camera, and an idle office still draws nothing.

**Work item:** S02-05, walking to a clicked place. Same method, one run of 1.2 seconds per row, and six clicks.

| Measurement | Walking | Processing one click |
|---|---|---|
| Intel, Low, whole office | 60 FPS | 19 to 24 ms |
| Intel, Medium, whole office | 60 FPS | 40 to 46 ms |
| Intel, Medium, zoomed in | 49 FPS | 5 to 61 ms |
| Intel, High, zoomed in | 28 FPS | 4 to 61 ms |
| Radeon, Medium, zoomed in | 60 FPS | 2 to 43 ms |

- A click checks the whole office once for anything in front of the floor. Moving the mouse does not.

**Work item:** S02-06, all eight characters animated. Same method, one run of 3.4 seconds per row.

| Measurement | Walking | 95% of frames within |
|---|---|---|
| Intel, Low, whole office | 60 FPS | 17.5 ms |
| Intel, Medium, whole office | 60 FPS | 17.4 ms |
| Intel, Medium, zoomed in | 49 FPS | 33.6 ms |
| Intel, High, zoomed in | 29 FPS | 49.3 ms |
| Radeon, Medium, zoomed in | 60 FPS | 17.6 ms |

- Walking is as fast as before the animations. The first step causes no visible pause.
- Idle movement draws about 30 frames per second. The browser then uses 44 to 52% of one processor core, against 21 to 24% with idle movement off. Turning it off leaves more for local AI. The effect on answer speed was not measured.

**Work item:** S02-07, with collisions and pathfinding. Same method, one run of 3.4 seconds per row, and seven clicks per quality level with the whole office in view.

| Measurement | Walking | Processing one click |
|---|---|---|
| Intel, Low, whole office | 60 FPS | 25 to 47 ms |
| Intel, Medium, whole office | 60 FPS | 44 to 68 ms |
| Intel, Medium, zoomed in | 49 FPS | not measured |
| Intel, High, zoomed in | 29 FPS | not measured |
| Radeon, Medium, zoomed in | 60 FPS | not measured |

- Intel, High, whole office took 52 to 86 ms per click.
- One of five runs on Intel, Low showed 40 FPS. It did not happen again.
- In Node.js, checking one frame of movement takes about 0.003 ms. A route takes 4 ms in the middle case, 20 ms or less in 95%, and 73 ms at most. Rejecting a closed-off place takes 0.3 ms, and preparing the grid once takes 20 ms.
- Most of a click is still the check for anything in front of the floor. Nothing is searched while walking.

## Application frame

**Work item:** S03-01, measured on 30 December 2026. "Before" is commit `1548122`. Production builds in headless Chrome, whole office at Medium, 1368 × 769 points. One run per graphics chip, so compare only the columns with each other.

| Measurement | Intel before | Intel after | Radeon before | Radeon after |
|---|---|---|---|---|
| FPS while rotating | 60 | 60 | 60 | 60 |
| Frame time, median | 14.3 ms | 14.0 ms | 8.1 ms | 8.8 ms |
| Key press to finished frame, median | 29 ms | 29 ms | 17 ms | 24 ms |
| Office visible | 0.53 s | 0.52 s | 0.55 s | 0.59 s |
| Usual draw calls | 35 | 35 | 35 | 35 |
| Shape data and textures | 93 MB | 93 MB | 93 MB | 93 MB |

- In five views, not one pixel of the office changed when the light theme is used. The dark theme changes only the empty space around it.
- JavaScript memory after a cleanup is 9.4 MB in both versions.
- While another page is open, the 3D view draws nothing, even with idle movement on.

**Work item:** S03-02, same method. "Before" is the frame above and "after" adds the directory, profile, toolbar and portraits.

| Measurement | Intel before | Intel after | Radeon before | Radeon after |
|---|---|---|---|---|
| FPS while rotating | 60 | 60 | 60 | 60 |
| Frame time, median | 14.3 ms | 14.6 ms | 7.9 ms | 8.0 ms |
| Key press to finished frame, median | 29 ms | 28 ms | 25 ms | 27 ms |
| Office visible | 0.53 s | 0.52 s | 0.57 s | 0.58 s |

- With nobody selected, the office is again identical in every pixel in five views.
- JavaScript memory after a cleanup is 9.6 MB instead of 9.3 MB. The 16 portrait files take 0.23 MB.
- Dragging the edge of a panel on the Intel chip takes 16.8 ms per frame, and 18.2 ms or less in 95% of frames.

**Work items:** S03-03 and S03-04, same method. "After" adds the task board, notifications and activity feed.

| Measurement | Intel before | Intel after | Radeon before | Radeon after |
|---|---|---|---|---|
| FPS while rotating | 60 | 60 | 60 | 60 |
| Frame time, median | 14.2 ms | 14.1 ms | 7.3 ms | 7.8 ms |
| Key press to finished frame, median | 29 ms | 28 ms | 26 ms | 28 ms |
| Office visible | 0.55 s | 0.53 s | 0.61 s | 0.59 s |

- With nobody selected, the office is again identical in every pixel in five views.
- JavaScript memory after a cleanup stays at 9.6 MB.
- Changing the height of the activity feed on the Intel chip takes 16.7 ms per frame, and never more than 16.8 ms.

## Local AI in the office

**Work items:** S04-03 and S04-04, measured on 30 December 2026 with Ollama 0.40.26, on the CPU, with mains power.

**Through the office's own code**, with `npm run test:ai`. One run of `qwen3:4b-instruct` (digest `0edcdef34593`), with the 3D view not measured. Prompts and answers were short.

| Agent and task | Load | First text | Total | Speed | Memory |
|---|---|---|---|---|---|
| Sophie, three steps in English | 4.6 s | 5.4 s | 7.8 s | 11.3 tokens/s | 3.2 GB |
| Will, a balance in Portuguese | none | 1.1 s | 2.0 s | 11.4 tokens/s | 3.2 GB |
| Charlotte, a translation into French | none | 0.6 s | 1.2 s | 11.7 tokens/s | 3.2 GB |

All three answers were as expected, and cancelling a running answer worked. macOS reported no CPU speed limit. Three short answers don't show how good the model is in general.

**Beside the office**, before the code existed, with requests sent directly to Ollama:

| Measurement | `qwen3:4b-instruct` | `qwen3:1.7b` |
|---|---|---|
| Load | 6.4 s | 2.3 s |
| Memory | 3.1 to 3.3 GB | 1.9 to 2.0 GB |
| Speed, office closed | 9.8 tokens/s | 18 to 21 tokens/s |
| Speed, office open and still | 8.7 tokens/s | not measured |
| Speed, office rotating | 8.9 tokens/s at 60 FPS, slowest frame 17 ms | not measured |
| Simple balance | Correct | **Wrong** |

- After several minutes of generating, macOS limited the CPU to 62% of its speed. It recovered afterwards.
- Changing from one employee to another took up to 6.4 s for a prompt of 237 tokens, and 0.3 to 0.6 s when Ollama still remembered it.

## Conversations

Measured on 30 December 2026 with `qwen3:4b-instruct`, short questions and the real instructions:

- The first word usually came after 2 to 7 seconds. Short answers took 7 to 30 seconds in total, and whole plans or code up to 77.
- Stopping took about 0.1 seconds.
- The 3D view stayed at 60 FPS while an answer was written, with no frame longer than 17 ms.

### Queue

Measured on 30 December 2026 in Chrome with all seven employees asked in a row, through a counter between the office and Ollama:

- Never more than one generation ran at the same time, and they ran in the order of asking.
- After cancelling the running answer, the next one started after 22 to 112 ms.
- The 3D view stayed at 60 FPS with seven requests in the queue, with no frame longer than 19 ms. It was the same with an empty queue.

### Figures and the following camera

Measured on 30 December 2026 in Chrome at 1440 × 900, with synthetic data:

- The camera followed a walking employee at 60 FPS, with no frame longer than 18 ms. It was the same with the whole office in view.
- With 100,000 stored requests to the AI, the figures since the beginning took about 110 ms, and those of one day 5 ms.
- For three real tasks, the counted time and the times of the attempts differed by 3 ms in 89 seconds.

### Plans for the team

Measured on 31 December 2026 for P16 A, through the office's own API with invented tasks, `qwen3:4b-instruct` and one run of each. The first time includes loading the model.

| Task | Time | Result |
|---|---|---|
| A weekend in Lisbon, with three wishes | 47 s | Three parts, for Will, Paul and Charlotte, as one would expect |
| A lesson about passwords, in Portuguese | 21 s | One part for Charlotte, although it belongs to Julia or Alex. Written in Portuguese |
| Two ways to save, planned by Will | 30 s | One part for Paul, although Will could do it. The model invented the interest rates |
| "Organise the thing we need for then" | 12 s | No parts, but five questions |

All four answers had the right form. Two of the three plans were weak, so the CEO's review matters. Four runs say little about how often that happens.

**With dependencies (P16 B)**, measured on the same day with the same model. The first wording of the question called the field for needed parts `needs`. The model then often wrote an amount such as 900 there, or the part's own number, and all five plans of a repeated test were refused. Now the parts are numbered, the field is called `uses_results_of`, and the form allows only possible numbers. After that, all nine plans of six different tasks were valid. The eight that were timed took 16 to 54 seconds.

| What was seen | |
|---|---|
| Tasks that name an order | In two of four, the model used a dependency. In the others it gave both steps to one person, which is also possible |
| A text about passwords and its translation, carried out | The second part waited, was given exactly the first text and translated it |

A plan is still refused if the model makes a mistake in the numbers. The CEO then lets it be planned again.

### Final reports of missions

Measured on 31 December 2026 for P17 B, through the office's own API with invented tasks and `qwen3:4b-instruct`, one run of each. Several employees worked on each mission, one after the other.

| Mission | What happened | Times |
|---|---|---|
| A weekend in Porto: a budget from Will and phrases from Charlotte | Both parts completed, and the report was written by itself. All amounts and phrases were the same as in the parts | Plan 56 s, parts 49 and 65 s, report 106 s |
| A course in photography, in Portuguese: Will, Julia and Paul. Paul's part was cancelled | Without the CEO's approval the backend refused the report. With it, the report named the missing part and invented nothing for it | Plan 44 s, parts 19 and 21 s, report 61 s |
| A small party: a budget from Will, and an invitation from Charlotte that needs it. The budget was then divided again between Will and Paul | Charlotte got the report about the budget and not its plan. Both reports were written by themselves | Two plans 25 and 28 s, two reports 50 and 71 s |

**What the small model did wrong:**

- In the third mission it added a total over two texts and got it wrong: 290 euros in place of 230. The wording was then changed to ask for no new totals. In four repeats with nearly the same texts, all single amounts were right, but two still had a new total over both texts that was right, and one had a wrong one.
- In the same mission it copied the marks of the quoted lines into the report. After the change this didn't happen again in four repeats.
- The parts themselves can contain invented details, such as a time for the party. The report repeats them.

So the page asks the CEO to compare important figures with the parts, which are linked there.

**Length:** a first limit of 7,000 characters left only 474 tokens for the report in the worst case, which was dense Portuguese text with many numbers. With 5,500 characters at least 1,048 tokens remain, and a report can have 1,024.

## Meetings in the conference room

Measured on 31 December 2026 for P17 C in headless Chrome, 1440 × 900 pixels at normal density, Medium quality, with invented data. Six employees and the CEO moved at once.

| Situation | Intel UHD 630 | Radeon Pro 5300M |
|---|---|---|
| Everyone walking, whole office | 60 FPS, 99% of frames within 18 ms | 59 FPS, 19 ms |
| Everyone walking, following one employee | 60 FPS, 18 ms | 60 FPS, 18 ms |
| All seated, one speaking, following one employee | 60 FPS, 19 ms | 60 FPS, 18 ms |

On the Intel chip the closest zoom had 60 FPS too, seated and while leaving, with the local model writing at the same time. The longest single frame was 119 ms, once, on the Radeon. A real screen with double density draws more pixels, and Low and High quality were not measured for this.

**A complete interactive meeting** in Portuguese with `qwen3:4b-instruct`, one run, took 601 seconds: three employees, six contributions, two answers to the CEO, three remarks and the minutes. Other tests ran during it. Will calculated the amount that the CEO asked for correctly. The speakers followed the CEO's decision for October, and the minutes gave the right remark as its source. The employees also invented things, such as an average price of 320 euros and more rain in October, and repeated them until they sounded certain.

**Length:** with every limit reached, in dense Portuguese, the request for the minutes had 2,987 tokens, so 1,109 remained for up to 1,024. It took 87 seconds until the model began to write.

## Memory

The 4B model used about 3.1 GB during the 3D test. Swap use grew from about 1.0 GB to 1.9 GB over the session, so 16 GB is workable but not generous. macOS reported no CPU speed limit.

On 30 December 2026, with many apps open, 3.7 of 4.0 GB of swap were in use while the 4B model was loaded. macOS can add more, but closing other apps helps.

## Recommendations

1. Use Ollama, with `qwen3:4b-instruct` as the provisional model.
2. Keep one generation at a time, stream answers and keep prompts short.
3. Request the high-performance GPU, and default to Low or Medium quality on the Intel GPU.
4. Don't rely on either model for language teaching until OD-08 is resolved.

## Security notes

- The runtime was checked against its published checksum and has a valid Developer ID signature.
- It listened on loopback only, with cloud features disabled and all its files outside this repository.
- A macOS notification during P02 A was traced to a headless Chrome test. Terminal had started Chrome directly, so macOS denied it "App Management" access. No permission was changed, and none is needed. Opening Chrome normally caused no further denials.

## Limitations

- Short, single runs with other apps open. Sustained heat, battery use and Safari were not measured.
- The 3D test page was temporary and is not in this repository. The benchmark page for the real office was also temporary.

## Repeat the inference test

With an Ollama server running on `127.0.0.1:11434` and the model already installed, the first command tests the office's own connection and the second measures Ollama directly:

```bash
npm run test:ai
node scripts/benchmark-inference.ts qwen3:4b-instruct --answers
```
