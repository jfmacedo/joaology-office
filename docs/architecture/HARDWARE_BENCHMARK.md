# Hardware and local AI benchmark

**Date:** 29 December 2026. **Work item:** S00-07.
These are measurements from one Mac, not guarantees. The 3D scene was synthetic, not the real office.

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

## Memory

The 4B model used about 3.1 GB during the 3D test. Swap use grew from about 1.0 GB to 1.9 GB over the session, so 16 GB is workable but not generous. macOS reported no CPU speed limit.

## Recommendations

1. Use Ollama, with `qwen3:4b-instruct` as the provisional model. The final choice belongs to P11.
2. Keep one generation at a time, stream answers and keep prompts short.
3. Request the high-performance GPU, and default to Low or Medium quality on the Intel GPU.
4. Don't rely on either model for language teaching until OD-08 is resolved.

## Security notes

- The runtime was checked against its published checksum and has a valid Developer ID signature.
- It listened on loopback only, with cloud features disabled and all its files outside this repository.
- A macOS notification during P02 A was traced to a headless Chrome test. Terminal had started Chrome directly, so macOS denied it "App Management" access. No permission was changed, and none is needed. Opening Chrome normally caused no further denials.

## Limitations

- Short, single runs with other apps open. Sustained heat, battery use and Safari were not measured.
- The 3D test page was temporary and is not in this repository. P03 and P05 will measure the real scene.

## Repeat the inference test

With an Ollama server running on `127.0.0.1:11434` and the model already installed:

```bash
node scripts/benchmark-inference.ts qwen3:4b-instruct --answers
```
