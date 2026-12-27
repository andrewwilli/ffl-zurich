# FFL Zurich · The Reckoning

Ten managers can play at different times. Each gets one run and a private link. The league can check the lobby between turns. Scores and awards open together once everyone submits or five days pass.

## Try the game on this device

For a spoiler-free practice game, run the commands below and open `preview/FFL-Zurich-rehearsal-2026.html` in a browser. Choose a team and select **Enter the game**. This file is for the commissioner. It contains the answers and lets you switch teams. Keep the archive, the practice HTML and the edition files private.

- Pick an answer, then **Lock in answer**. The next screen shows the correct answer, your pick and the story. Select **FFL Zurich** at the top, then **Review locked answers** to revisit earlier ones.
- Submit your ballot to see your recap. **Answers** opens the answer book. **What if?** compares lineups and schedules from Weeks 9–14. **My recap** lets you save portrait PNGs or challenge a rival.
- To test a duel, finish a run, send a challenge and switch to the other team. After they finish, they can accept. **Open local finale early** previews the reveal. **Reset all local practice** clears practice runs for this edition in this browser.
- Practice saves locally if the browser permits it. It has no connection to the hosted game. Use your real private invite for league play.

The snapshot covers the 2026 regular season and settled results through Week 15. The semifinals are pairings only. The same ten mystery questions return alongside five lineup decisions, five waiver bids, a tiebreaker and ten optional awards. The existing card sets are separate files.

## Run the checks

Use Node.js 20 or newer. Generate the fictional season once per checkout. These commands only use local files.

```sh
node scripts/rehearsal.mjs
node scripts/preview.mjs editions/rehearsal-2026.json
npm test
```

The tests exercise ten managers, voting, concurrent saves, the two playoff transitions and the Edge Function with a simulated Postgres connection. Real edition and original offline preview checks require the private commissioner files. A fresh checkout skips those two tests. The Pages workflow also checks the fictional game in Chrome at phone width and verifies the live Edge Function rejects an invalid invitation.

## Hosting

The [league site](https://andrewwilli.github.io/ffl-zurich/) opens with a personal invitation. Only `web/` goes into the Pages artifact. Its config contains the public function address. The website never needs a database key. A front-end deployment leaves all games and timers alone.

The [database migration](supabase/migrations/20261227000100_fflz.sql) creates a private `fflz` schema, one `editions` table and the dedicated `fflz_game` login. It is a one-time initialization. Keep the schema outside the Data API. Set the login password separately through a secure database administration channel and store the same value in the Edge Function secret `FFLZ_DB_PASSWORD`. Keep the password out of Git, SQL migration files and chat. The role can select invited games and update only their state and revision.

[fflz-game](supabase/functions/fflz-game/) connects with the restricted role over TLS. It takes the database endpoint from the runtime, with no fallback to the project's privileged login. The function authenticates each request using an edition-specific random invitation. The platform JWT check is disabled only for this function. A transaction sets the invitation hash, locks the single game row, checks the move and saves it. Only the manager's permitted response is returned. The database owner can inspect raw votes. Other managers see aggregate results when the finale opens.

For a different deployment, adjust the allowed site origin in `index.ts` and the function URL in `web/config.js`. Deploy the function before publishing the web app. Select GitHub Actions in Pages settings. The [workflow](.github/workflows/pages.yml) runs on web changes and can also be started manually. There is no scheduled task.

## Commissioner launch checklist

1. Test with the separate fictional rehearsal on two devices. Check a pick survives refresh, the other device sees the lobby update and the next question stays hidden until the preceding answer is locked.
2. Confirm which season snapshot to use. The original edition includes the semifinal pairings. Give a new competition a unique ID. An existing edition keeps its own invitations, state and deadline.
3. On the commissioner's machine, generate the private competition files once. The launch command creates files locally and refuses to overwrite invites.

```sh
npm run launch -- editions/semis-2026.json https://andrewwilli.github.io/ffl-zurich/
```

4. **Only when ready to start**, insert that edition by executing `.private/semis-2026/launch.sql` once in the configured database. This starts the five-day clock. Verify the edition ID, deadline and ten invitations.
5. Send each manager just their own link from `.private/semis-2026/invites.txt` privately. Keep a secure backup. Anyone holding the link can play as that manager. The browser removes the invitation fragment from the address bar and remembers a successful invite. Select **Leave this device** on a shared computer.

A correct multiple-choice pick earns 100 points. Bids earn 100 minus 10 per dollar off, down to zero. The closest tiebreak guess decides tied scores. Equal distances share a rank. Only submitted entries count. Awards need at least three nonblank votes each. Managers cannot vote for themselves. **Refresh** or reopen your invitation to see new activity. Wait until the reveal to share roast images that could give away answers.

## Add the finalists and champion later

Run the following stages separately, after Sleeper confirms each result. These commands read the public Sleeper bracket and scores, write local files and leave the hosted game unchanged. They stop if results are unsettled or inconsistent. A completed export does not overwrite an existing edition.

| Milestone | Command | SQL for the existing game |
| --- | --- | --- |
| Week 16 finalists | `npm run season -- finalists` | `.private/semis-2026-show-finalists.sql` |
| Week 17 champion | `npm run season -- champion` | `.private/semis-2026-show-champion.sql` |

**Keep the same links and scores.** Once all ten managers have submitted, run the corresponding SQL in the same database. The update changes the playoff display only. It checks the league, edition, week and all ten submissions. A deadline with unfinished entries does not meet this condition. Players can select **Refresh** for the updated bracket. If you launched with a custom ID, append it to the season command.

**Optional rematch.** The season command also writes a separate edition with the original questions and new playoff bonuses. Preview it locally before deciding whether to run another competition.

```sh
npm run preview -- editions/finalists-2026.json
npm run launch -- editions/finalists-2026.json https://andrewwilli.github.io/ffl-zurich/
```

Run that edition's launch SQL only if you want a fresh scoreboard and fresh invites. Substitute `champion-2026` for the championship replay. Each edition keeps its own picks, votes and deadline.

## Keep the owner files private

Git ignores `editions/*.json`, `preview/`, `.private/` and local environment files. Keep a private copy of the original season pack for future updates. Never upload the full owner ZIP to the repository or a group chat. The bundled fonts have their own [Lato](web/fonts/Lato-license.txt) and [Noto](web/fonts/Noto-license.txt) license notices.
