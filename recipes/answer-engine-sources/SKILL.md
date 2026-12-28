---
name: answer-engine-sources
description: Find the questions people ask about a topic, ask an AI engine each of them, and list the sources and brands the answers name. Use when somebody asks how visible they are in AI answers, or which pages AI engines cite.
---

# Which sources AI answers cite on a topic

1. Ask for the topic, the engine, the country, the language and how many questions (at most 25).
2. Run `answer.questions` with `run_job`. Show the questions and the price of asking each one, and wait for a yes.
3. Run `answer.ask` for each question.
4. Show, for each question, the brands the answer names and the sources it cites. Then count across all answers: which domains are cited most, and whether the customer's own site is among them.
5. Answers change from day to day. Offer a monthly schedule and compare only runs with the same engine, country and language.
