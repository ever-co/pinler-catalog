---
name: lead-list
description: Build a list of people by job title, country, industry and company size, with their checked work addresses. Use when somebody asks for leads, prospects or contacts at companies.
---

# List of people with work addresses

1. Ask for the job titles, the countries, the industries, the company size and how many people are wanted (at most 100).
2. Run `people.find` with `run_job`. Show the first rows and the price of the next step: one `email.find` call for each person who has a company domain and no address yet.
3. After a yes, run `email.find` for each of them. Keep the status of every address (valid, risky, invalid or unknown) beside it, and never send to an invalid one.
4. Only work addresses. Never look up a private address, and never a mobile number unless the customer has an own contract for it.
5. Offer a monthly schedule that adds only new people, keyed by name and domain.
