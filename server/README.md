# Oval GT3 leaderboard v1

Godot 4.8 and Node 24. From the project root run
`BOARD_DB=/absolute/writable/path/board.sqlite node server/board.mjs`.
Without BOARD_DB the table resets on exit. Keep the database outside the web root and back it up.
Native development targets loopback port 8787. For web, reverse proxy
`/api/oval-gt3-v1` on the game's HTTPS origin to that same path on 127.0.0.1:8787.
Static hosting alone cannot run this API. Before public use configure request rate and size limits,
isolate the unprivileged verifier process, and avoid logging request bodies. No paid services required.

After three laps choose View rankings or Share run. Only Share run sends inputs and a random local
driver key. The board displays the first eight hex digits of its SHA-256 digest. Clearing local data
starts a new identity. The server stores only the digest and fastest lap in milliseconds.
Reset during a race or exceeding 36,000 ticks disables upload until the next race.
The API replays the full run at 60 Hz using race_sim.gd, including its existing checkpoint rules.
Server time is authoritative. This does not detect bots, copied inputs, alternate identities or
shortcuts allowed by the simulator. Version the endpoint and table when physics or layout changes.

Run `node tests/board_test.mjs` and `godot --headless --script tests/board_ui.gd`.
