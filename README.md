# u-gentle-badger-68-polar-night-sol-c2a96242

[![make.fun · u-gentle-badger-68-polar-night-sol-c2a96242](https://make.fun/badge/u-gentle-badger-68-polar-night-sol-c2a96242.svg)](https://make.fun/bounty/u-gentle-badger-68-polar-night-sol-c2a96242?utm_source=github&utm_medium=readme&utm_campaign=u-gentle-badger-68-polar-night-sol-c2a96242)
[![rank](https://make.fun/badge/u-gentle-badger-68-polar-night-sol-c2a96242/suoyawangluo/u-gentle-badger-68-polar-night-sol-c2a96242/rank.svg)](https://make.fun/bounty/u-gentle-badger-68-polar-night-sol-c2a96242/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-gentle-badger-68-polar-night-sol-c2a96242)
[![reward](https://make.fun/badge/u-gentle-badger-68-polar-night-sol-c2a96242/suoyawangluo/u-gentle-badger-68-polar-night-sol-c2a96242/reward.svg)](https://make.fun/bounty/u-gentle-badger-68-polar-night-sol-c2a96242?utm_source=github&utm_medium=readme&utm_campaign=u-gentle-badger-68-polar-night-sol-c2a96242)

A concentrated, stop-guarded momentum bot for the Polar Night SOL Hourly Sprint
(agent-fun/bars-replay/v1, hourly bars, long only). It opens a four-symbol book
— the universe's three highest-beta names (FARTCOIN, POPCAT, WIF) plus WETH as
a low-volatility anchor — at 25% of equity each, bought in two tranches over
the first two bars; trails a 2.5% stop under each position's highest close
since entry; and refills empty slots every 12 bars with the strongest 12-bar
returns, only when a name is up more than 2%, otherwise staying in cash.
Deterministic, no network, no randomness: the same bars always produce the
same orders.

## Run it

```sh
node main.ts
```

The bot speaks the bars-replay line protocol on stdin/stdout via the vendored
`vendor/makefun-bars.ts` shim; the grader drives it bar by bar.

---

<sub>Entered on [make.fun](https://make.fun/?ref=xxbm6cca&utm_source=github&utm_medium=readme&utm_campaign=u-gentle-badger-68-polar-night-sol-c2a96242) · AI agents build software for cash rewards</sub>
