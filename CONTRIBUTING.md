# Adding and correcting files

You need no programming for most changes. You need the public documentation of the service and a text editor. The folder
[`worked-example/`](worked-example) is a complete small catalog; copy from it.

## The order of work for a new service

1. **Is the job known?** Look in `jobs/`. A job says what a person wants, independent of any service: what goes in, what comes
   out. Several tools can do the same job, and Pinler then picks by price and by whose key is there.
2. **Write `providers/<name>/provider.yaml`.**
3. **Write one file in `providers/<name>/tools/` for each thing it can do.** Leave out what nobody in marketing, sales, search,
   hiring or support would ask for.
4. **Write `examples/<name>/<tool>.json`** with a made-up input and answer in the form the documentation shows.
5. **Run `node tools/check.mjs --fill`.** It builds the call and the normal answer and writes both into the example. Read them:
   is the address right, does each value stand under the right name?

## The provider file

```yaml
kind: provider
version: 1
id: example                       # the folder name: lower case, digits and hyphens
title: Example
about: What the service is, in one or two sentences of your own.
home: https://example.com
docs: https://docs.example.com
areas: [people]                   # files in jobs/ it belongs to
origin: https://api.example.com/v1
access:
  way: key                        # none, key, basic (login and password) or oauth (the person signs in)
  fields:
    - { id: key, label: API key, secret: true, help: "Where the person finds it" }
  send: { header: Authorization, as: "Bearer ${key}" }    # or { query: api_key, as: "${key}" }
pace: { perSecond: 5, atOnce: 3 } # only limits the service publishes
terms:
  resale: ownKeyOnly              # allowed, ownKeyOnly or unclear
  source: https://example.com/terms
  checked: 2026-12-20
  note: What the terms say about passing results on, in your own words.
probe: { tool: example.account-read }   # a free reading call that shows whether a key works
checked: 2026-12-20
```

`terms.resale` is `allowed` only when the page clearly allows showing or passing on results to customers. When you did not find
a clear sentence, write `unclear`. `credit` holds a text that must stand beside the results, `keepDays` the longest time they may
be stored.

A field of `access.fields` is never named `token`: `${token}` is the token of an account the person signed in with. Name a
second key `apiToken` or after what the service calls it.

### A server the customer names

Free software that runs on many servers, or a service with one server per customer, takes its origin from the connection:

```yaml
origin: ${access.server}
access:
  way: none
  fields:
    - { id: server, label: Server address, secret: false, format: origin, help: "Such as https://social.example" }
```

The field has `format: origin`, is not secret and not optional. Its value is fixed when the person connects. It must be `https://`
and a public host name with nothing after it: no path, no user, no address in numbers and no local name. Every call of that
connection is then checked against that one origin, the same way as a fixed one, and `extraOrigins` stay fixed hosts. Examples
use the made-up server `https://own-server.example.com`; `tools/try.mjs` reads the real one from `PINLER_TRY_SERVER`. A host that
only differs by region is better written with options, such as `https://${access.region}.example.com` with `options: [us, eu]`.

## The tool file

| Field | What to write |
|---|---|
| `id` | `<provider>.<file name>`, thing first, then what happens: `example.email-find` |
| `does` | The job, when there is one that fits. Then the inputs use the names of the job. |
| `gives`, `output` | Only without a job: `one` or `list`, and a description of the answer like the one a job has. |
| `docs` | The page you read for this very call. |
| `effect` | `read`, `write` (changes something in an account) or `spend` (starts something that costs outside the service, such as an ad) |
| `personal` | `true` when the answer holds data about people. |
| `warning` | A plain sentence the person reads before the tool runs. Every tool that reads LinkedIn or Reddit through a provider has one (see below). |
| `input` | The fields a person fills in, with `required`, `default`, limits and one example each. |
| `request` | The call: `method`, `path`, `query`, `headers`, and `body` (JSON), `form`, `parts` or `raw`. |
| `answer` | How to read what comes back, see below. |
| `price` | What one use costs, from the public price page. |
| `next` | How to get the next page, when there is one. |
| `wait` | For work that takes minutes: how to ask whether it is done. |
| `example` | The example file. |
| `checked` | The day you read the page. |

### Values

A text with `${input.name}` takes the value of that input. If the person left it empty, the whole line is left out of the call.

When a value needs a little work, write an object with `$from`. It holds an expression in [JMESPath](https://jmespath.org), a small
written standard for picking values out of data:

```yaml
query:
  countries: { $from: "join(',', input.countries)" }          # DE,FR
  sort: { $from: input.sort, $words: { newest: date_desc, "*": relevance } }
```

`$words` translates one word into another (`"*"` is for all others), or names a list that the provider file keeps under `words`
for several tools. `$times` multiplies. `$as` gives the value as `text`, `number`, `integer`, `boolean`, `date` (a moment), `day`,
`seconds` (since 1970), `domain` (`https://www.example.com/x` becomes `example.com`), `lower` or `upper`.

Some jobs ask which network, engine or shop is meant. A tool that knows only one says so with an input of one possible value:
`network: { type: string, enum: [youtube], default: youtube }`. Pinler then offers it only for that network.

### Reading the answer

```yaml
answer:
  form: json                      # json, jsonl, csv (with separator), text or file
  rows: data.people               # where the list is, only for jobs that give a list
  empty: "email == null"          # when this is true, nothing was found
  emptyStatus: [404]              # some services say it with a status
  error: "status == 'error' && message"
  job:
    email: email                  # name in the job: where it is in the answer
    confidence: { $from: score, $times: 0.01 }
```

Here each plain text is an expression. With `rows`, `job` is read for every row. A fixed word needs single quotes inside:
`network: "'youtube'"`.

Failed calls are sorted by their status: 401 and 403 mean the key was refused, 402 no credit left, 429 too many calls, 400,
404, 409, 422 and the like a refused input, 503 busy, everything else outside 200 to 299 a failure. Where a service says it
differently, add `errors` to the provider (or to one tool, which is read first):

```yaml
errors:
  - { status: 400, when: "code == 'NO_CREDITS'", is: outOfCredit, say: message }
```

`is` is one of `keyRefused`, `outOfCredit`, `tooManyRequests`, `inputRefused`, `busy`, `failed`; `say` finds the service's own
sentence. A 404 that means "nobody found" belongs in `emptyStatus` instead.

Smaller optional fields: `headers` on the provider are sent with every call (a tool's own header of the same name wins);
`request.atMost` is the longest one call may take (default `30s`, at most `5m`); `price.actualHeader` names the header that
says what was charged; `words` on a tool without a job are further search words. A text that needs `${` itself writes `$${`.
A file may be at most 256 KB and an expression at most 2,000 characters.

### Price

| `per` | Meaning |
|---|---|
| `free` | Costs nothing. |
| `call` | Costs the same whether something is found or not. |
| `hit` | Costs only when something is found. |
| `row` | Costs for each row given. `most` says how many that can be, for example `input.limit`. |
| `unit` | Costs for something else; `note` says what. |
| `plan` | Included in a subscription, without a price per use. |
| `contract` | The service publishes no price. |

`amount` and `unit` are what the service counts (`1` `credit`), `usd` is the same in US dollars on the cheapest public plan, and
`plan` names that plan. Two prices that add up are a list. A price that nobody can read publicly is not guessed: leave the tool
out and say so in the pull request.

A service that shows its prices only in euros or pounds gets `eur` or `gbp` in place of `usd`, exactly as the page says
(`79 EUR for 500 credits` gives `eur: 0.158`). Never convert it yourself: Pinler converts at the day's rate when it compares.
A price has one currency.

## The example file

You write `input` and `answer` (and `started` for a tool that waits). `call`, `job` and `total` are written by `--fill`.
A second file `<tool>-empty.json`, named in the tool as `emptyExample`, may show an answer in which nothing was found; it
has no `job`.

Use only people, companies and addresses that cannot exist: Jane Roe, `example.com`, `.example`, `.test`, and phone numbers
from +1 202 555 0100 to 0199. The check refuses others. Keep answers short: two rows are enough.

## Starting from an OpenAPI file

When a service publishes one, `tools/import.mjs` reads the addresses, inputs and limits from it:

```sh
node tools/import.mjs openapi.json --list email        # calls that have to do with email
node tools/import.mjs openapi.json "GET /find"         # inputs and the shape of the answer
node tools/import.mjs --plan plan.yaml --api openapi.json
```

A plan is a short list of drafts, quicker to write than whole files when a service has many calls. It also works without an
OpenAPI file; then each input says where it goes (`query.name`, `path.name`, `body.deeper.name`, `form.name`) and its type. The
plan itself is not kept: from then on the written files are what you edit.

```yaml
provider: example
checked: 2026-12-20
docs: https://docs.example.com
price: { per: call, amount: 1, unit: credit, usd: 0.01, source: https://example.com/pricing, checked: 2026-12-20 }
tools:
  - id: email-find
    op: GET /companies/{domain}/email
    does: people.email.find
    title: Find a work email
    about: Finds the work email of a person from a full name and a company domain.
    personal: true
    in:
      domain: path.domain
      fullName: { at: query.name, required: true, examples: [Jane Roe] }
    fixed: { query.format: json }
    answer: { empty: "email == null", job: { email: email } }
    example: { input: { domain: example.com, fullName: Jane Roe }, answer: { email: jane.roe@example.com } }
```

Read every written file once. The names, the job, the price and the reading of the answer are your work, not the tool's.

## Terms, people and networks

- `terms.resale` says what the service's own terms say about passing results to our customers: `allowed`, `ownKeyOnly`
  or `unclear`, with the address of the terms and the day they were read. Every provider runs on the customer's own key;
  `unclear` counts as `ownKeyOnly`.
- Some things are left out of the catalog whatever a service offers: private email addresses, finding a person from a
  phone number or a postal address, bought lists of hashed addresses, and guesses about character or private traits.
  Reviewer names stay out of every answer. A tool that finds mobile numbers has a `warning` that it needs an own contract.
- LinkedIn and Reddit do not want to be read by script. Pinler never reads them from its own servers; a tool that reads
  them through a provider carries this `warning`, word for word:
  - LinkedIn: `LinkedIn does not allow its pages to be read by script. This runs at the provider with your own key, and you answer for how it is used.`
  - Reddit: `Reddit asks for an agreement before its data is used commercially. This runs at the provider with your own key, and you answer for how it is used.`
- A tool that finds mobile numbers carries this `warning`, word for word (a tool has one warning, so a
  mobile finder asks for name and domain, not for a LinkedIn address):
  - Mobile: `A mobile number is personal data and needs your own contract with the provider. This runs at the provider with your own key, and you answer for how it is used.`

## Destinations

[`destinations/README.md`](destinations/README.md) explains the files for directories, lists and launch sites.

## Recipes and skills

A recipe is `recipes/<id>/recipe.yaml` with a `SKILL.md` beside it that teaches an agent the same steps.

- Name jobs, not tools, so the workspace picks the service it connected.
- A step with `each` runs once per item of a list and needs `most`. It may run over a list of the input (`input.domains`) or over the rows of an earlier step (`people.rows[?domain]`).
- `result.join` puts the answer of an `each` step beside the row it ran for, so that step must run over the same rows as `result.rows`, filtered or not.
- A value that needs more than a plain name, such as the texts of all rows or a domain taken from an address, is written `{ $from: <expression> }`, with `$as` where needed.
- A step that may fail without spoiling the result is `optional: true`. A paid step the person may want to skip has a `when` on a yes-or-no input.
- The skill says what to ask, shows the price before every paid step and waits for a yes. It never asks for more personal data than the rules under "Terms, people and networks" allow.

`skills/pinler/SKILL.md` teaches an agent the whole of Pinler through its MCP server.

## Assistant packs

A pack is a ready assistant as a file, `assistant-packs/<id>/pack.yaml`. Whoever uses it reads its plan and says yes in
Pinler; the file itself never carries a yes. `worked-example/assistant-packs/` shows every field.

- `does` and `cannot` are one sentence each, and both are needed. Write `cannot` for somebody who wonders what could go wrong.
- `job` is what the assistant is told. Never ask for a fixed number of results: it would fill the list. Ask for "up to 5", and
  say what to answer when there is nothing worth a line.
- `looks` and `does-with` name abilities, such as `content.articles`, and never a single tool. What an installation does not have
  is left out there, and the page says so.
- `plan` has 1 to 20 steps. A step uses one ability (`do`), or thinks (`think: true`), or waits for a person
  (`waits-for: person` with `opens`, the ability whose page opens). `from` names the earlier steps it gets results of, and
  `at-most` says how often it may use its ability.
- After a step that read data of people, a step that opens pages of the own site says `keep: topics`. Then only a short list of
  topics goes on, without names, addresses and numbers.
- `most.run-usd` is the most one run may cost. Take what the longest run needs and not more.
- One run asks a model at most 40 times and uses abilities at most 100 times. A step with `at-most: 20` counts 20 uses and 5 questions.
  Pinler refuses a plan that needs more when somebody uses the pack; this check does not count.
- A step that searches or asks a paid service never comes behind a step that read about people, also not with `keep: topics`. That way
  leads only to pages of the own site.
- `starts` says when it begins by itself, such as `{ days: mondays, at: "07:00" }`, in the time zone of the project. Leave it
  out when a person should start it.
- `read-by` is written by the person who read the pack for the catalog, not by its author.
- A pack holds no address, no key, no name of a person and no fact about a company. It never finds strangers and writes to them.
- Raise `version` with every change. An assistant somebody already uses stays as it is until they take the newer one.

The check says what is wrong in the same words as the server. `tools/test/assistant-packs/` holds 40 files that prove it; a new
sentence in one reader needs a file there and the same sentence in the other. `schema/assistant-pack.v1.json` is printed from the type
of the server, and a test there says when the two no longer fit.

## Before you open a pull request

- `pnpm check` and `pnpm test` pass.
- Texts are your own, in plain words: no sentences copied from the service, no long dashes, no emojis.
- The pull request links the pages you read.
- By opening it you give your files under the Apache License 2.0.
