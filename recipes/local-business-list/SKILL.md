---
name: local-business-list
description: Find businesses of one kind in a place, with the contacts they publish on their own sites. Use when somebody asks for local leads, shops, restaurants or firms in an area.
---

# Local businesses with their contacts

1. Ask for the kind of business, the city or area, the country and how many are wanted (at most 100).
2. Run `place.find` with `run_job`. Show the list with rating, number of reviews, address, phone and site.
3. Ask whether to read the contacts each business publishes on its own site: one `page.contacts` call per business with a site. Show the price and wait for a yes.
4. Keep only what the business itself publishes. A personal address or a mobile number of an owner stays out.
5. Offer a monthly schedule that adds only new businesses.
