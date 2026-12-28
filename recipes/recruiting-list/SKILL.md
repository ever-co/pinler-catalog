---
name: recruiting-list
description: List people whose public profile fits a role and a place, without contact data. Use when somebody looks for candidates to approach for a job.
---

# People who fit a role

1. Ask for the job titles, the countries or cities and how many people are wanted (at most 50).
2. Run `people.find` with `run_job`, then `people.profile` for each person with a public profile.
3. Show each person with the facts from the profile that fit the role, and the address of the profile as proof. Do not rank or score people: the person who hires decides.
4. Give no contact data in the list. When the person picks somebody to approach, look up that one with `email.find` on a yes.
5. Hiring in the European Union carries extra duties: the person who hires tells candidates where their data came from, keeps it only as long as needed and deletes it on request.
