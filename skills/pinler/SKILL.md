---
name: pinler
description: Work with Pinler through its MCP server. Research search rankings, site health and visibility in AI answers, get a product listed on curated lists, registries and directories, plan, write, approve and publish articles, draft press releases, and follow alerts. Use when the person mentions Pinler, their Pinler projects, rankings, citations in AI answers, getting listed, a press release or their content queue.
license: Apache-2.0
---

# Pinler

Pinler keeps a workspace of projects, one per site. Every tool named here belongs to the Pinler MCP server and acts on that workspace with the access of the key it was given.

## Connection

- The hosted server is `https://mcp.pinler.com/mcp`, over streamable HTTP. A self-hosted Pinler serves its own address.
- Each request carries `Authorization: Bearer` and a workspace key, read from the `PINLER_WORKSPACE_KEY` environment variable. Where the operator enabled OAuth, the client signs in instead.
- When no Pinler tool is available, the server is not connected. Point the person to https://docs.pinler.com/agent-skill/ and stop there. Never ask for the key in the conversation.
- The key decides which tools appear. An integration key with Read-only access lists reads only. Research access adds `estimate_research`, `run_research`, `create_brief` and `run_watch`. Everything else, including submissions, content drafts, schedules and alerts, needs a machine credential the installation provides. When a tool the task needs is missing, tell the person which access it needs.
- An error that names HTTP 401 or 403 means the key is wrong or lacks access. Report it and stop.

## Rules

1. **Show before you approve.** Before `approve_submission`, `approve_content_article`, `approve_press_release`, `approve_pitch` or `approve_pitches`, show the person the exact text of the version you are about to approve (every one of them for `approve_pitches`), with its problems or checks, and wait for their yes. Pass the `contentHash` of that version. If the text changes after they read it, show it again.
2. **Ask before anything leaves the workspace or costs money.** Never send an entry or a pitch, publish or unpublish an article, create or resume a schedule, run a paid check or ask Pinler to write without the person's yes to that exact action. One yes covers one action.
3. **Ask before removing or disconnecting:** `withdraw_submission`, `skip_submission`, `decline_content_headline`, `remove_article_cover`, `remove_content_webhook`, `remove_content_cms_connection`, `disconnect_provider`, `disconnect_github`, `revoke_agency_share`, `revoke_agency_invitation`, `withdraw_agency_approval` and `delete_outreach_reply`.
4. **Keep credentials out of the conversation.** Never ask for a provider key, a sign-in or a GitHub token: `connect_provider` returns the workspace link where the person enters them. `create_content_webhook` returns the signing secret once: hand it to the person at once and never repeat it.
5. **Report what the evidence says.** Name the run and the observation each claim comes from. Unknown stays unknown: a missing source list differs from a list checked with zero citations, and a rank change needs two completed runs in the same series. Never fill a gap with a guess.

## Spending

These tools can cost money:

- `run_research` and `run_watch`: the supplier can charge for the call.
- `create_schedule`, `schedule_watch` and `track_buyer_questions`: every scheduled run can charge. Say how many runs the interval makes: every 1440 minutes is about 30 runs a month.
- `write_content_article`, `write_article_tool`, `write_pitch` and `suggest_submission_summary`: spend model tokens on the workspace's own account.

Before a paid run:

1. Call `estimate_research` with the same `providerId`, `capability` and `input`. It saves an estimate and contacts no supplier. A saved check is estimated with the provider, capability and input it was saved with.
2. Show the estimate and the allowance from `get_usage`, then ask.
3. On a yes, call `run_research` or `run_watch` with a `requestKey`, and reuse that key on a retry so the run is queued once. Follow it with `get_run` until it is completed or failed.

Before `write_content_article`, `write_article_tool`, `write_pitch` or `suggest_submission_summary`, name the writer from `list_content_writers` and say that the article, the mini-tool, the pitch or the summary spends tokens on that account. Pinler gives no estimate for writing.

## Research and answer tracking

1. `list_projects`, then `get_project`. `create_project` takes a name and a domain, with an optional market and language.
2. `list_providers` lists the configured providers, their capabilities and required inputs. Use only what it lists. `get_provider_settings`, `update_provider_settings` and `list_reporting_properties` read and adjust a provider without its secrets.
3. Estimate, ask, then run, as in Spending. `get_run` returns observations, citations and recommendations. `create_brief` saves the evidence for a handoff and `list_briefs` reads saved briefs. `list_estimates` reads past estimates.
4. Keep checks. `save_watch` stores a keyword, buyer question, page, domain or custom check, and `list_watchlist` reads them. `prepare_keyword_rank_watch`, then `save_keyword_rank_watch`, tracks a keyword found in a run. `list_research_packs` and `preview_research_pack` show ready-made checks, and `apply_research_pack` saves them without any supplier call. `list_schedules` reads repeats and `update_schedule` pauses or resumes one.
5. Track answers. `get_dashboard` gives rank, citation and mention coverage for a window of days, and the site's authority score from its latest backlink research run. `compare_answer_cohorts` compares answers in two date windows. `compare_runs` compares two completed runs of the same series.
6. Act on findings. `list_actions` reads recommended actions and `update_action` records status, priority or owner. An action is marked verified only with a later completed run of the same measurement.
7. Audits, reports and sharing: `list_audit_history`, `get_audit_campaign`, `compare_audit_findings`, `list_reports`, `get_report`, `list_saved_views` and `get_saved_view` read stored results. `get_site_ownership` gives the record or tag that proves the person set the site up, and `check_site_ownership` looks again once they added it. Agency sharing, such as `issue_agency_share` or `approve_agency_source`, happens only when the person asks for it.

## Submissions (Get listed)

1. `get_product_profile`. When it is missing or out of date, draft it with the person and save it with `save_product_profile`. The summary is one sentence, written the way a list entry describes the product. `refresh_repository_facts` reads stars, age, licence and releases from the profile's repository.
2. `recommend_destinations` ranks destinations with its reasons and unmet requirements. `search_destinations` and `get_destination` read the catalog and a destination's rules.
3. `prepare_submission` prepares the exact entry and sends nothing. Show the person the entry, its problems and the checklist. A duplicate problem means the destination already shows the product: tell the person and stop. `update_submission_draft` picks the section or rewrites the entry, and `refresh_submission` prepares it again against the destination as it is now.
4. Approve with `approve_submission` only under rule 1.
5. Send only on a yes. `get_submission_handoff` gives the branch, file, line and pull request text, or the registry steps. Show the person what you will open, then open the pull request or issue with the GitHub login on this machine. Record the address with `record_submission_result`. Sending from the workspace's own GitHub account happens in the Pinler app.
6. Follow up. `check_submission` reads where a sent entry stands, and `list_submissions`, `get_submission`, `get_submission_summary` and `get_submission_report` report on all of them. The report says, for each live listing, whether its link to the product is one search engines follow and whether search engines may index its page: name the listings where either is not the case. When a maintainer asks for changes, show the comment to the person and reply only with their yes. For a removed or declined entry, `list_submission_replacements` suggests up to three other destinations.

## Content

1. Plan. `get_content_settings` and `save_content_settings` hold the audience, the topics to cover and avoid, the competitors never named and the pace. Autopilot sends new suggestions straight to the writing queue: turn it on only when the person asks.
2. `suggest_content_headlines` turns the latest completed keyword research into headlines. Without autopilot, show them to the person, then `schedule_content_headline` or `decline_content_headline` each one as they decide. `add_content_headlines` adds the person's own headlines, and each skipped one comes back with its reason. `get_content_queue`, `list_content_headlines`, `get_content_headline` and `update_content_headline` read and adjust the queue.
3. Write it yourself: `get_article_brief`, then write Markdown with the title as the page heading and `##` sections, and hand it over with `submit_article_draft`. Show the person the checks it returns, and fix blocking ones with `update_content_article`, passing the revision you read.
4. Or let Pinler write: `list_content_writers`, then `write_content_article` on a yes, as in Spending, then `get_content_writing` until the draft arrives or the attempt fails.
5. Links, covers and videos: `get_content_link_suggestions` suggests pages of the site to link to. `search_cover_images` finds openly licensed photos: show a few, and set the one the person picks with `set_article_cover` and an alt text that says what the photo shows. `list_video_options` lists the videos a finished video search found, a search that is itself a `run_research` run, and `read_video` reads a video address the person gave.
6. Mini-tools: write the calculator or checker yourself and set it with `set_article_tool`, or let Pinler write it from one line with `write_article_tool` on a yes, as in Spending, then read the article with `get_content_article` until `toolWriting` is done or failed. `remove_article_tool` takes it off.
7. Approve. `get_content_article` reads the article with its checks and content hash, and `list_content_article_versions` and `get_content_article_version` read earlier versions. Approve with `approve_content_article` only under rule 1. Any later change returns the article to draft.
8. Publish only on a yes, every time. `publish_content_article` takes the `contentHash` of the approved version and reaches the content API, every webhook and every connected repository or site. `unpublish_content_article` also needs a yes.
9. After publishing, `list_published_content`, `list_content_deliveries`, `list_content_repository_syncs`, `list_content_cms_syncs` and `list_content_index_checks` show where the article went and what failed. `list_content_updates` lists published articles worth updating.

## Mentions

1. Buyer questions. `get_buyer_questions` reads the questions a buyer would ask an answer engine, `suggest_buyer_questions` proposes more and `save_buyer_questions` keeps the person's list. `track_buyer_questions` without `confirm` returns the schedules, the runs they make every 30 days and the estimate: show those, and confirm with the returned `revision` only on a yes. `list_cited_pages` lists the pages the answers cite, and `check_cited_page` reads whether one links or names the product.
2. Prospects. `refresh_prospects` finds pages worth asking in what the project already holds, at no cost, and `import_prospects` adds the person's own addresses. `list_prospects`, `get_prospect` and `check_prospect` read them, and `update_prospect` shortlists or skips one as the person decides. `get_outreach_targeting`, `save_outreach_targeting`, `list_blocked_domains`, `block_domains` and `unblock_domains` hold the rules.
3. Pitch. `get_outreach_sender` and `save_outreach_sender` hold who signs and the footer. `prepare_pitch` starts the pitch for a shortlisted prospect and sends nothing. `list_prospect_contacts` and `refresh_prospect_contacts` read the public contact points of the page. Write it yourself and hand it over with `submit_pitch_draft`, or let Pinler write it with `write_pitch`, as in Spending. `list_pitches`, `get_pitch` and `update_pitch` read and adjust it, and `skip_pitch` drops it.
4. Approve with `approve_pitch`, or several the person read together with `approve_pitches`, only under rule 1. A pitch that offers payment, or quotes the page wrongly, fails its checks and cannot be approved: `approve_pitches` skips it with the reason and approves the others, so tell the person which ones it skipped.
5. Send only on a yes. Pinler holds no mailbox: `get_pitch_handoff` gives the recipient, subject, text and a mailto address. The person sends it from their own mail app, or you send it with your own mail tool on their yes. Then record it with `record_pitch_sent` and the hand-off's `contentHash`.
6. Threads. A sent pitch opens a thread. `list_outreach` lists them with the follow-ups due first, `get_outreach_thread` reads one with its messages, and `get_outreach_report` gives one line per thread for a results report. Paste a reply the person received with `record_outreach_reply`: a reply that asks for money, a link back or a guest post moves the thread to needs-you, and the person answers it from their own mail app. For a thread in replied, `draft_outreach_reply` opens an answer draft, and once a follow-up is due `prepare_follow_up` opens one: write, approve, hand over and record either like a pitch. When a reply names another address and the person confirms it, `redirect_outreach_thread` opens a pitch to it. `update_outreach_thread` sets agreed, declined or no-answer when that is what happened, and the page that carries the mention. Then `check_placement` reads that page: one that names the product makes the thread live, and a live thread whose page stops naming it becomes removed. `get_follow_up_settings` and `save_follow_up_settings` hold the delay and the limit.

## Press releases

1. Ask for the facts first: what happened, the city and the date, the figures, who may be quoted and who answers journalists. `create_press_release` starts the draft from the product profile and the outreach sender.
2. Write with `update_press_release`, passing the revision you read. Use only what the person gave you. Never make up a quote or a figure, put each quote in `quotes` with its speaker and role, and set `confirmed` only when the person tells you the speaker agreed to those words.
3. `get_press_release` returns the checks. Fix the blocking ones, and tell the person about the warnings.
4. Approve with `approve_press_release` only under rule 1. Any later change returns the release to draft.
5. `export_press_release` gives the text as Markdown, HTML or plain text. Pinler sends it nowhere: the person sends it, or you do with your own tools on their yes.
6. `list_press_releases` finds earlier releases. `archive_press_release` puts one away and `restore_press_release` brings it back.

## Toolbox

Where the server lists `find_tools`, `describe_tool`, `run_tool` and `run_job`, the workspace can also use the tools of the services it connected: finding people and companies, checking addresses, reading search and ad data, reviews, social accounts and more.

1. `find_tools` with a few words of the task gives the jobs and tools that fit, with their prices.
2. `describe_tool` gives the input, the output, the price and the services that can do a job. Show the price before any run that costs money, under rule 2.
3. `run_job` runs a job with the best connected service and falls back to the next one when it fails. `run_tool` runs one tool of one service when the person names it.
4. Recipes chain several jobs for one result, such as a lead list or a watch for buying signals. Each recipe of the catalog has its own skill with the steps: follow it, and price all of its steps before the first one.
5. People data: only work addresses, never a private address, never a look-up of a person from a phone number or a postal address, and never a guess about a person's traits. A mobile number needs the customer's own contract. Repeat the warning a tool carries before you use its result.

## Alerts

1. `list_alert_sinks` lists the destinations the workspace may send alerts to, and `list_alert_rules` the rules already set.
2. `create_alert_rule` takes a trigger, `run-failed` or `rank-changed`, and a sink. An external sink receives the alert's details, so confirm the destination with the person first. `set_alert_rule_state` pauses or enables a rule.
3. `list_research_alerts` reads the project inbox. Each alert names its run: open it with `get_run` before you report it. `mark_research_alert_read` marks it read for everyone in the project, so use it once the person has seen the alert. `retry_alert_delivery` sends a failed delivery again.
