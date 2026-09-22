## 5. Cost meter & spend caps (build BEFORE any AI call)

- Every provider call goes through `lib/ai/call.ts`, which: checks applicable `SpendCap`s → performs the call (or mock) → computes cost from `ModelPrice` (never hardcoded) → writes `CostLog` with workspace/lead/user/job attribution → returns typed result.
- If a BLOCK cap is exceeded, throw `SpendCapExceeded`; jobs pause and the admin gets a notification. ALERT caps only notify.
- Cache layer: `cacheKey = sha256(engine + normalizedPrompt + locale + isoWeek)`. Weekly scans reuse cached results across workspaces with the same industry + country + language (+ city for local businesses) — the shared prompt pool. Free checks cache per domain for 30 days.

---
