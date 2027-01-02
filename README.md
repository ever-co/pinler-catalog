# Pinler catalog

What [Pinler](https://pinler.com) knows about the outside world, written down as data: which services can find a work email, read
a page or list the ads of a company, what they cost, what their terms allow, and where a product can be listed.

Nothing here is a program you have to understand. Each service, each thing it can do and each directory is one short text file.
When a price changes or a directory closes, somebody corrects one line, and every Pinler gets it with the next release.

| Folder | What is in it |
|---|---|
| `jobs/` | What people want done, such as "find a work email", with the answer they expect. One file per area. |
| `providers/<name>/provider.yaml` | One outside service: its address, how a key is sent, its limits and terms. |
| `providers/<name>/tools/` | One file for each thing that service can do, with its price. |
| `examples/` | A made-up answer for each tool. The checks run on them. |
| `destinations/` | Curated lists, registries, directories and launch sites, with the rules each of them publishes. |
| `recipes/` | Several steps for one result, such as "local businesses with their emails". |
| `skills/` | Texts that teach an agent how to work with Pinler. |
| `assistant-packs/` | Ready assistants for Pinler: what each one does, what it cannot do, and its plan step by step. |
| `worked-example/` | A small complete catalog around a service that does not exist. Start here. |
| `schema/` | The exact form of each kind of file, as JSON Schema. |
| `tools/` | Four small scripts: check, bundle, try and import. |

## Change something

[CONTRIBUTING.md](CONTRIBUTING.md) explains every field. The short way:

1. Open the file on GitHub, press the pencil, correct it and set `checked` to today.
2. Say in the pull request which public page says so.

With Node 26 and pnpm on your computer you can check the files first:

```sh
pnpm install
pnpm check            # reads every file and names each problem with its file
pnpm test             # tests the scripts and the worked example
```

Try a service that needs no key, or one with your own key from the environment:

```sh
node tools/try.mjs example.email-find '{"domain":"example.com","fullName":"Jane Roe"}'
```

## How Pinler gets it

`pnpm bundle` checks everything and writes one compressed file to `dist/`, with a version and a content hash. Pinler keeps a
copy of that file, so it works without a network and without this repository. Set `PINLER_CATALOG` to use a newer file or a
folder of your own. A workspace can also add private providers and tools in the app; they use the same form and stay there.

## Rules we keep

- Check each entry against the service’s public pages. Record the source and review date when available.
- A price, an address or a field nobody could read is left out, never guessed.
- People in examples are made up. Services that sell data about people say so (`personal: true`), and those with doubtful
  sources are not listed.
- Pinler never passes on a service where its terms do not allow it. `terms.resale` says which is the case.

## License

The catalog tools and data use the [Apache License 2.0](LICENSE) except for the
[98 original destination playbooks and their guide](destinations/ATTRIBUTION.md), which retain
[CC BY-SA 4.0](destinations/LICENSE). See [credits](CREDITS.md) for sources and changes.
Service names belong to their owners.

[Run Pinler](https://github.com/ever-co/pinler) · [Propose a destination](destinations/README.md#proposing-a-change)
