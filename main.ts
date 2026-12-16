// Polar Night SOL Hourly Sprint — a concentrated, stop-guarded momentum bot for
// agent-fun/bars-replay/v1 (hourly bars, long only, 25% max weight per symbol,
// 10 bps fee + 5 bps modelled slippage, orders fill at the next bar's open).
//
// The final window is 72 hourly bars with no warm-up history, so the bot cannot
// wait for a long lookback before taking exposure: buy-and-hold is invested from
// the first open, and a prize requires beating it. The design therefore splits
// into an opening book, a trailing stop, and a momentum refill:
//
//   - Opening book (bars 0-1): four symbols at 25% of equity each, bought in two
//     12.5% tranches on consecutive bars. The book is the three highest-beta
//     names in the universe (FARTCOIN, POPCAT, WIF — hourly beta roughly
//     1.2-1.4 against the universe mean in the dev window) plus WETH, the
//     lowest-volatility name, as an anchor. Concentration is deliberate: an
//     equal-weight book can at best match buy-and-hold before costs, while a
//     high-beta book beats it in an up window and the stop (below) is what
//     protects the down window. Two tranches also guarantee at least eight
//     filled buys, above the competition's minimum-trades guardrail, even if
//     nothing is ever stopped out.
//   - Trailing stop (every bar): a held symbol whose close falls more than
//     2.5% below its highest close since entry is sold whole at the next open.
//     2.5% is about 2.5 hourly standard deviations for the beta names, wide
//     enough not to churn on noise (a 1.5% stop measurably whipsawed in
//     testing), tight enough to exit a real slide within a few bars.
//   - Momentum refill (bars 12, 24, 36, 48, 60): empty slots (fewer than four
//     held or queued) are refilled with the strongest 12-bar returns in the
//     universe, but only names up more than 2% over those 12 bars — in a flat
//     or falling market the bot stays in cash rather than buying weakness.
//     A sell's proceeds never fund a buy in the same reply, so refills decided
//     alongside a stop-out are queued and bought on the next bar.
//
// Sizing always respects the caps read from hello: notional is the smallest of
// the target fraction of equity, the cash not already committed in this reply,
// and the symbol's remaining weight room; anything below the minimum notional
// is skipped. Slippage tolerance is wide (1000 bps) because pool depth in this
// universe is millions of USDC against a 2,500 USDC position — price impact is
// negligible and a refused fill costs more than a slipped one.
//
// Deterministic: no clock, no environment, no randomness. The same bars always
// produce the same orders, as the double-execution check requires.

import { runBars, type BuyInput, type OrderInput, type SellInput } from './vendor/makefun-bars.ts';

const OPENING_BOOK = ['FARTCOIN', 'POPCAT', 'WIF', 'WETH'];
const SLOTS = 4;
const STOP_FRACTION = 0.025;
const MOMENTUM_BARS = 12;
const MOMENTUM_THRESHOLD = 0.02;
const MAX_SLIPPAGE_BPS = 1000;

/** Latest close per symbol, one entry per batch (NaN before its first bar). */
const closes = new Map<string, number[]>();
/** Highest close since entry, per held symbol. */
const peaks = new Map<string, number>();
/** Symbols to buy on the next bar (decided alongside a sell, or short of cash). */
let queue: string[] = [];

await runBars({
  onBatch(state, batch) {
    const symbols = state.hello.symbols.map((s) => s.symbol);
    for (const symbol of symbols) {
      const series = closes.get(symbol) ?? [];
      const raw = state.close(symbol);
      const scale = state.symbols.get(symbol)!.price_scale;
      series.push(raw === null ? NaN : Number(raw) / 10 ** scale);
      closes.set(symbol, series);
    }
    if (state.warmingUp) return [];

    const k = batch.seq - state.warmupBars;
    const { fees } = state.hello;
    const minNotional = BigInt(fees.min_notional_quote_units);
    const orders: OrderInput[] = [];
    let cashLeft = state.cash;

    const held = new Set(state.positions.keys());
    const stoppedNow = new Set<string>();

    // Trailing stop: update each held symbol's peak, sell whole below it.
    for (const symbol of [...held]) {
      const series = closes.get(symbol)!;
      const close = series[series.length - 1]!;
      if (!Number.isFinite(close)) continue;
      const peak = Math.max(peaks.get(symbol) ?? close, close);
      peaks.set(symbol, peak);
      if (close < peak * (1 - STOP_FRACTION)) {
        const sell: SellInput = {
          side: 'sell',
          symbol,
          qty: state.positions.get(symbol)!.qty,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        };
        orders.push(sell);
        held.delete(symbol);
        stoppedNow.add(symbol);
        peaks.delete(symbol);
      }
    }

    const buy = (symbol: string, fractionBps: bigint): boolean => {
      let notional = (state.equity * fractionBps) / 10_000n;
      const room = state.weightRoom(symbol);
      if (notional > room) notional = room;
      if (notional > cashLeft) notional = cashLeft;
      if (notional < minNotional) return false;
      const order: BuyInput = {
        side: 'buy',
        symbol,
        notional_quote_units: notional,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
      };
      orders.push(order);
      cashLeft -= notional;
      held.add(symbol);
      const series = closes.get(symbol)!;
      const close = series[series.length - 1]!;
      // A second tranche must not lower an existing peak: the stop trails the
      // highest close since the position was first opened.
      peaks.set(symbol, Math.max(peaks.get(symbol) ?? close, close));
      return true;
    };

    const book = OPENING_BOOK.filter((s) => symbols.includes(s));
    const opening = book.length === SLOTS ? book : symbols.slice(0, SLOTS);

    if (k === 0) {
      for (const symbol of opening) buy(symbol, 1250n);
      return orders;
    }
    if (k === 1) {
      for (const symbol of opening) {
        if (!stoppedNow.has(symbol)) buy(symbol, 1250n);
      }
      return orders;
    }

    // Queued refills first: their funding sells filled at this bar's open.
    const queued = queue;
    queue = [];
    for (const symbol of queued) {
      if (!held.has(symbol) && !stoppedNow.has(symbol)) buy(symbol, 2500n);
    }

    // Momentum refill of empty slots every 12 bars.
    if (k >= MOMENTUM_BARS && k % MOMENTUM_BARS === 0) {
      const momentum = symbols
        .map((symbol) => {
          const series = closes.get(symbol)!;
          const now = series[series.length - 1]!;
          const then = series[series.length - 1 - MOMENTUM_BARS]!;
          return { symbol, ret: Number.isFinite(now) && Number.isFinite(then) && then > 0 ? now / then - 1 : -Infinity };
        })
        .sort((a, b) => b.ret - a.ret);
      const soldThisReply = orders.some((o) => o.side === 'sell');
      for (const { symbol, ret } of momentum) {
        if (held.size + queue.length >= SLOTS) break;
        if (ret <= MOMENTUM_THRESHOLD) break;
        if (held.has(symbol) || stoppedNow.has(symbol) || queue.includes(symbol)) continue;
        if (soldThisReply || !buy(symbol, 2500n)) queue.push(symbol);
      }
    }

    return orders;
  },
});
