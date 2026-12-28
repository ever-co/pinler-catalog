---
name: signal-watch
description: Watch a list of companies for open jobs, news and funding rounds, to know when to reach out. Use when somebody asks for buying signals, trigger events or what changed at their target accounts.
---

# Watch companies for signs to reach out

1. Ask for the company domains (at most 50) and, if wanted, the first day of news to read.
2. Price it first: `describe_tool` or the recipe's own price for one run. Every company costs one call for each of the four jobs. Show the total and wait for a yes.
3. Run `company.profile` for each domain with `run_job`, then `jobs.company`, `news.company` and `company.funding` for each company that has a domain. A failed one of the last three does not stop the rest.
4. Show one line per company: what is new since the last run, with the address of each source. Never guess why a company hires or raised money.
5. Offer a weekly schedule. Each run costs the same again: say so before saving it.
