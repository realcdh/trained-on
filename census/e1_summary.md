# E1 licence-drift census

- Run started (UTC): 2026-12-10T10:28:07+00:00
- Finished (UTC): 2026-12-10T10:28:53+00:00
- Script: `e1_census.py` (stdlib only, <= 2 requests/s, no token). Re-run: `python3 e1_census.py`
- Requests made: 47; HTTP statuses: 200=47
- Scope: for each base, the top 100 children by downloads per relation (`filter=base_model:<relation>:<base>&sort=downloads&limit=100&full=true&cardData=true`). Totals are NOT the whole population: bases with more than 100 children per relation are truncated.
- Declared licence = `cardData.license`, else the `license:*` tag. Self-declared by the uploader.
- A child listed under two relations of the same base is counted once per relation row.
- Classes: `same_family` (same licence family as the base, incl. `other` with a Llama/Gemma/Qwen licence name or link) | `permissive_on_restrictive` (MIT/Apache/BSD/CC-BY-style label on a base that is not permissive: a CANDIDATE for drift to check, not a finding) | `permissive_on_permissive` | `nc` (non-commercial label) | `other_label` | `missing` (no licence declared).

## Base models

| base | declared licence | gated |
|---|---|---|
| meta-llama/Meta-Llama-3-8B-Instruct | llama3 | manual |
| meta-llama/Llama-3.1-8B-Instruct | llama3.1 | manual |
| meta-llama/Llama-3.2-3B-Instruct | llama3.2 | manual |
| google/gemma-2-9b-it | gemma | manual |
| Qwen/Qwen2.5-7B-Instruct | apache-2.0 | False |
| mistralai/Mistral-7B-Instruct-v0.2 | apache-2.0 | False |
| meta-llama/Llama-2-7b-chat-hf | llama2 | manual |

## Counts per base (all four relations pooled, child rows)

| base | rows | same_family | permissive_on_restrictive | permissive_on_permissive | nc | other_label | missing |
|---|---|---|---|---|---|---|---|
| meta-llama/Meta-Llama-3-8B-Instruct | 400 | 144 | 57 | 0 | 2 | 63 | 134 |
| meta-llama/Llama-3.1-8B-Instruct | 400 | 200 | 45 | 0 | 7 | 13 | 135 |
| meta-llama/Llama-3.2-3B-Instruct | 329 | 194 | 42 | 0 | 2 | 13 | 78 |
| google/gemma-2-9b-it | 320 | 152 | 39 | 0 | 6 | 27 | 96 |
| Qwen/Qwen2.5-7B-Instruct | 400 | 232 | 0 | 16 | 11 | 17 | 124 |
| mistralai/Mistral-7B-Instruct-v0.2 | 400 | 281 | 0 | 13 | 3 | 6 | 97 |
| meta-llama/Llama-2-7b-chat-hf | 305 | 175 | 33 | 0 | 0 | 5 | 92 |
| **all** | 2554 | 1378 | 216 | 29 | 31 | 144 | 756 |

## Counts per base and relation

| base | relation | rows | same_family | permissive_on_restrictive | permissive_on_permissive | nc | other_label | missing |
|---|---|---|---|---|---|---|---|---|
| meta-llama/Meta-Llama-3-8B-Instruct | finetune | 100 | 48 | 8 | 0 | 0 | 40 | 4 |
| meta-llama/Meta-Llama-3-8B-Instruct | adapter | 100 | 32 | 36 | 0 | 0 | 16 | 16 |
| meta-llama/Meta-Llama-3-8B-Instruct | merge | 100 | 13 | 0 | 0 | 2 | 4 | 81 |
| meta-llama/Meta-Llama-3-8B-Instruct | quantized | 100 | 51 | 13 | 0 | 0 | 3 | 33 |
| meta-llama/Llama-3.1-8B-Instruct | finetune | 100 | 56 | 22 | 0 | 5 | 7 | 10 |
| meta-llama/Llama-3.1-8B-Instruct | adapter | 100 | 49 | 8 | 0 | 2 | 3 | 38 |
| meta-llama/Llama-3.1-8B-Instruct | merge | 100 | 16 | 2 | 0 | 0 | 0 | 82 |
| meta-llama/Llama-3.1-8B-Instruct | quantized | 100 | 79 | 13 | 0 | 0 | 3 | 5 |
| meta-llama/Llama-3.2-3B-Instruct | finetune | 100 | 58 | 16 | 0 | 2 | 6 | 18 |
| meta-llama/Llama-3.2-3B-Instruct | adapter | 100 | 65 | 11 | 0 | 0 | 3 | 21 |
| meta-llama/Llama-3.2-3B-Instruct | merge | 29 | 1 | 1 | 0 | 0 | 0 | 27 |
| meta-llama/Llama-3.2-3B-Instruct | quantized | 100 | 70 | 14 | 0 | 0 | 4 | 12 |
| google/gemma-2-9b-it | finetune | 100 | 45 | 15 | 0 | 4 | 6 | 30 |
| google/gemma-2-9b-it | adapter | 100 | 25 | 15 | 0 | 2 | 19 | 39 |
| google/gemma-2-9b-it | merge | 20 | 3 | 0 | 0 | 0 | 0 | 17 |
| google/gemma-2-9b-it | quantized | 100 | 79 | 9 | 0 | 0 | 2 | 10 |
| Qwen/Qwen2.5-7B-Instruct | finetune | 100 | 70 | 0 | 5 | 2 | 7 | 16 |
| Qwen/Qwen2.5-7B-Instruct | adapter | 100 | 65 | 0 | 7 | 2 | 3 | 23 |
| Qwen/Qwen2.5-7B-Instruct | merge | 100 | 15 | 0 | 1 | 6 | 1 | 77 |
| Qwen/Qwen2.5-7B-Instruct | quantized | 100 | 82 | 0 | 3 | 1 | 6 | 8 |
| mistralai/Mistral-7B-Instruct-v0.2 | finetune | 100 | 79 | 0 | 7 | 1 | 1 | 12 |
| mistralai/Mistral-7B-Instruct-v0.2 | adapter | 100 | 81 | 0 | 2 | 0 | 2 | 15 |
| mistralai/Mistral-7B-Instruct-v0.2 | merge | 100 | 36 | 0 | 4 | 2 | 0 | 58 |
| mistralai/Mistral-7B-Instruct-v0.2 | quantized | 100 | 85 | 0 | 0 | 0 | 3 | 12 |
| meta-llama/Llama-2-7b-chat-hf | finetune | 100 | 98 | 0 | 0 | 0 | 1 | 1 |
| meta-llama/Llama-2-7b-chat-hf | adapter | 100 | 24 | 12 | 0 | 0 | 0 | 64 |
| meta-llama/Llama-2-7b-chat-hf | merge | 5 | 1 | 1 | 0 | 0 | 0 | 3 |
| meta-llama/Llama-2-7b-chat-hf | quantized | 100 | 52 | 20 | 0 | 0 | 4 | 24 |

## Headline

- Rows on restrictive bases (Llama 2/3/3.1/3.2, Gemma): 1754; permissive label on them: 216 (12.3%).
- Rows with NC label: 31; with no licence: 756.

## Top permissive-label children of restrictive bases (README check)

| child | base | downloads | declared | README names the base | README names a family licence text |
|---|---|---|---|---|---|
| Vikhrmodels/Vikhr-Llama3.1-8B-Instruct-R-21-09-24 | meta-llama/Llama-3.1-8B-Instruct | 17851 | apache-2.0 | True | False |
| hfl/llama-3-chinese-8b-instruct-v3 | meta-llama/Meta-Llama-3-8B-Instruct | 9468 | apache-2.0 | True | False |
| hfl/llama-3-chinese-8b-instruct-v2 | meta-llama/Meta-Llama-3-8B-Instruct | 9332 | apache-2.0 | True | False |
| Kukedlc/NeuralLLaMa-3-8b-ORPO-v0.3 | meta-llama/Llama-3.1-8B-Instruct | 9328 | apache-2.0 | True | False |
| AlicanKiraz0/Cybersecurity-BaronLLM_Offensive_Security_LLM_Q6_K_GGUF | meta-llama/Llama-3.1-8B-Instruct | 5804 | mit | True | False |
| mr-andrey-isachenko/Tenet-8B-Llama3.1-Unslop-v1 | meta-llama/Llama-3.1-8B-Instruct | 4523 | apache-2.0 | True | False |
| microsoft/UserLM-2.0 | meta-llama/Llama-3.1-8B-Instruct | 2926 | mit | True | False |
| QuantFactory/HuatuoGPT-o1-8B-GGUF | meta-llama/Llama-3.1-8B-Instruct | 2620 | apache-2.0 | True | False |
| Salesforce/Llama-Fin-8b | meta-llama/Meta-Llama-3-8B-Instruct | 2398 | cc-by-4.0 | True | False |
| FinGPT/fingpt-forecaster_dow30_llama2-7b_lora | meta-llama/Llama-2-7b-chat-hf | 2231 | apache-2.0 | True | False |
| uygarkurt/Llama-3.1-8B-Instruct-GGUF | meta-llama/Llama-3.1-8B-Instruct | 2145 | mit | True | False |
| DiTy/gemma-2-9b-it-russian-function-calling-GGUF | google/gemma-2-9b-it | 2122 | apache-2.0 | True | False |

## Queries

- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:finetune:meta-llama/Meta-Llama-3-8B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:adapter:meta-llama/Meta-Llama-3-8B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:merge:meta-llama/Meta-Llama-3-8B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:quantized:meta-llama/Meta-Llama-3-8B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:finetune:meta-llama/Llama-3.1-8B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:adapter:meta-llama/Llama-3.1-8B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:merge:meta-llama/Llama-3.1-8B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:quantized:meta-llama/Llama-3.1-8B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:finetune:meta-llama/Llama-3.2-3B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:adapter:meta-llama/Llama-3.2-3B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 29 rows · https://huggingface.co/api/models?filter=base_model:merge:meta-llama/Llama-3.2-3B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:quantized:meta-llama/Llama-3.2-3B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:finetune:google/gemma-2-9b-it&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:adapter:google/gemma-2-9b-it&sort=downloads&limit=100&full=true&cardData=true
- 200 · 20 rows · https://huggingface.co/api/models?filter=base_model:merge:google/gemma-2-9b-it&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:quantized:google/gemma-2-9b-it&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:finetune:Qwen/Qwen2.5-7B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:adapter:Qwen/Qwen2.5-7B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:merge:Qwen/Qwen2.5-7B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:quantized:Qwen/Qwen2.5-7B-Instruct&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:finetune:mistralai/Mistral-7B-Instruct-v0.2&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:adapter:mistralai/Mistral-7B-Instruct-v0.2&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:merge:mistralai/Mistral-7B-Instruct-v0.2&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:quantized:mistralai/Mistral-7B-Instruct-v0.2&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:finetune:meta-llama/Llama-2-7b-chat-hf&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:adapter:meta-llama/Llama-2-7b-chat-hf&sort=downloads&limit=100&full=true&cardData=true
- 200 · 5 rows · https://huggingface.co/api/models?filter=base_model:merge:meta-llama/Llama-2-7b-chat-hf&sort=downloads&limit=100&full=true&cardData=true
- 200 · 100 rows · https://huggingface.co/api/models?filter=base_model:quantized:meta-llama/Llama-2-7b-chat-hf&sort=downloads&limit=100&full=true&cardData=true
