---
name: ad-research
description: Read the running ads of a company in the public ad library and take each ad apart into promise, hook, proof and call to act. Use when somebody asks what a competitor advertises or wants ideas for their own ads.
---

# What a company advertises

1. Ask for the company's domain, the country and how many ads to read (at most 50).
2. Run `adlibrary.meta` with `run_job` and show the ads found. Taking each ad apart costs one model call per ad: show that price and wait for a yes.
3. Run `ad.breakdown` for each ad with a text.
4. Group the ads by promise and say which ones run longest, which is a sign that they work. Quote the ads as they are and link each to its page in the library.
5. Never copy an ad for the customer. Use what you found to explain what works, then write new ones in the customer's own words.
