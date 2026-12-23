# 05: Check against live jobs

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

## Acceptance criteria

- The check passes for the current week, or the reason for each mismatch is known.
- A changed value in the test data gives a warning in the output and on the page.

## Out of scope

- Finding the new rule automatically.
