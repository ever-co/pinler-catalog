# Destinations

Each JSON file describes one place a product can be listed: a curated list on GitHub, a registry, a directory or a
launch platform. Pinler reads these files to recommend destinations, check whether a product qualifies, and prepare
the exact entry in the destination's own format. Nothing about a destination is written in code.

| Folder | ID prefix | Example |
| --- | --- | --- |
| `curated-lists/` | `github:<owner>/<repo>` | a list that takes entries by pull request |
| `registries/` | `registry:<name>` | a registry with a documented publishing API |
| `directories/` | `directory:<name>` | a directory with a submission form |
| `launch-platforms/` | `platform:<name>` | a launch site |

## What a playbook says

- **method**: how the destination takes entries (`github-pull-request`, `github-issue`, `registry-api`, `web-form`
  or `none` when it indexes by itself).
- **automation**: `automatic` (Pinler may send after the person approves the exact content), `prepared` (Pinler
  prepares the entry and the person sends it), or `closed`. A destination that refuses generated or agent-opened
  submissions is never `automatic`.
- **target** and **entry**: the file to change, how its sections and ordering work, and the line format, written with
  profile fields such as `{{name}}`, `{{summary}}` and `{{repositoryUrl}}`. The entry template leaves out the bullet.
- **eligibility** and **requires**: the floors the destination publishes (stars, age, licence) and other listings it
  needs first.
- **policy**: the destination's stance on generated text, its rules page and a short checklist for the person.
- **review** (optional): the review time the destination publishes, in days, with the page that says it and the day it
  was read. Leave it out when the destination publishes none.
- **search**: optional, the destination's public search address, such as
  `https://directory.example.com/search?q={{name|url}}`. Profile fields go in only with `|url`, which encodes them.
  Pinler reads that page to tell whether the product is listed there already, so use an address whose results are in
  the page itself, not one that needs a browser to run scripts. A result counts when the page shows the product's
  website or GitHub repository. When results link only to the destination's own pages, add **match**, the text a result
  shows for the product, written with repository or website fields only, such as `href="/servers/{{fullName}}"`.
- **verifiedAt** and **staleAfterDays**: when someone last read the destination's rules. A playbook past its date is
  treated as `prepared` until it is checked again, and `null` means nobody has checked it yet.

Optional facts that help Pinler choose and prepare (all left out when the destination does not say):

- **operator**: `{ id, name }` when one owner runs this site and others on the same template. Pinler offers at most two
  sites of one operator for a product, because the same entry on all of them looks like link spam.
- **method `agent-api`** with **agents**: ways for an agent to send the entry (`kind` `rest`, `mcp` or `skill`, `docs`,
  the endpoint `url` when it is known, `auth` and `draftOnly` when the route makes a draft the person confirms). The web
  form stays in `form` as the other way in, and `automation` stays `prepared`.
- **signIn**: `{ required: true, providers: [google] }` when the form opens only after a sign-in.
- **form.botCheck**: a bot check guards the form, so a person sends it. **form.host**: the form lies on another site.
  **form.fields**: the length limits the site publishes, such as `{ name: tagline, max: 80 }`.
- **plans**: the routes in with their prices (`price`, `currency`, `period`, `from` for a lowest price), so the person
  picks one. **cost** stays the one-word summary.
- **linkKind**: `followed`, `not-followed`, `sponsored` or `followed-if` (on conditions, which the checklist names); a plan
  may carry its own.
- **backlink**: `{ required: free-route, kind: badge, where: homepage, checkAfterDays: 7 }` when the site asks for its
  badge or a link back (`always`, `free-route`, `optional`, `asked` or `no`).
- **launch**: `{ kind: date }` when the maker picks a day, `{ kind: queue, cohort: week }` when the site gives a place in
  a line.
- **review.unit**: `business-days` when the site counts working days.
- **steps**: what the maker must do on the site first, such as `{ kind: vote, count: 3 }`.
- **eligibility** also knows `site.domainRating`, `site.domainAgeDays`, `profile.hasFreePlan`, `profile.language`,
  `profile.inBeta` and `contact.emailMatchesDomain`, and `route: free` for a rule that holds only for the free route.

## Proposing a change

1. Read the destination's current contribution rules.
2. Edit or add the JSON file, raise `revision` by one, and set `verifiedAt` to the day you read the rules. A directory
   or launch site has one playbook: before adding one, look for its domain in `directories/` and `launch-platforms/`.
3. Run `pnpm check`. It reads every file and names each problem with its file.
4. Open a pull request that links the rules you read.

Write in your own words. A checklist says what a person has to do, not what the destination's page says about itself.

The folder of a file follows its `kind`, and its name is the last part of the ID with `--` in place of `/`. The exact form is in
[`schema/destination.v1.json`](../schema/destination.v1.json).

Operators can add their own playbooks without changing this folder: list absolute file paths in
`PINLER_DESTINATION_FILES`, separated by commas.

## Credits and licensing

The [attribution table](ATTRIBUTION.md) identifies the 98 playbooks adapted or carried over from Pinler.
Those playbooks and this guide use [CC BY-SA 4.0](LICENSE). Other entries retain [Apache 2.0](../LICENSE).
