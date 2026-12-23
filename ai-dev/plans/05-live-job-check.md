# 05: Check against live jobs

**Status:** Done (2026-12-23)

## Context

The amount rule (ticket 02) was worked out from live jobs. If the developers change the rule, the tool would show wrong amounts without an error. `/jobs` in the tools API returns this week's real jobs, so the build can compare them.

In the prototype, all 760 jobs of weeks 151 to 155 match. Weeks 149 and 150 do not fully match, because they were made with older values. So a mismatch does not always mean that the rule is wrong: jobs that were made before a data update keep their old amounts until the week ends.

The quality and fine chances cannot be checked this way. They come straight from the game data.

## Depends on

- 03 and 04 (required).

## Tasks

1. For each job, look for a calculated entry with the same board, difficulty, bonus, item, quality, fine, amount and alternatives.
2. Print the week, the number of matches and mismatches, and the job ids of the mismatches. In CI logs, do not print item names or amounts.
3. Save the result in the data: week, matches, mismatches, date.
4. If there are mismatches, show a short note on the page: how many jobs differ, and that the amounts can be out of date.
5. If `/jobs` is not available (503), build the page anyway and show that the check was not done.
6. Do not fail the build on a mismatch. Add `--strict`, which makes it fail.
7. Tests with made-up jobs: all match, one mismatch, no jobs available.

## Decisions

Checked against the code and a local API on 2026-12-23.

- **The check runs in `build:data`**, because `build:page` does not use the API. The result is `jobCheck` in `out/data.json`, and it is `null` if the check was not done.
- **Shape of `/jobs`:** one object with `weekIndex` and `jobs`, not a list. Each job has `goals`, and each goal has an item with `id`, `quality` and `tag`, a `quantity` and `alternatives`. The tag `fine` is a fine item. All jobs of week 155 have one goal.
- **Quality:** a calculated entry has no quality if the item is not crafted. Then the job must ask for the fixed quality of loot gear, or for `common`.
- **An id that the API does not know is `null`** in a job. Such a job is a mismatch.
- **A job with more than one goal** matches only if each goal has a calculated entry.
- **An ended week is not checked.** The API can send its last known week when it cannot get the new one, so `endsAt` must be later than now.
- **Only a 503, a week without jobs or an ended week means "not done".** Other errors of `/jobs` stop the build, as for the other calls.
- **The output has job ids only**, also on the laptop, so that the log is the same everywhere.
- **`--strict` writes no file on a mismatch**, so the last file stays. It does not fail if the check was not done.
- **The page also says when all jobs match**, with the date of the check.
- **Contract check:** it includes the fields of `/jobs`.

## Acceptance criteria

- The check passes for the current week, or the reason for each mismatch is known.
- A changed value in the test data gives a warning in the output and on the page.

## Out of scope

- Finding the new rule automatically.
