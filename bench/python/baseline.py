#!/usr/bin/env python3
"""Straightforward validated Python reference for the synthetic benchmark workloads.

Usage: python3 baseline.py <workload> <kernel|e2e>
Input lines are read from stdin in both phases. In kernel phase parsing completes
before the timer; in e2e phase reading and parsing are inside the timer.
"""
import sys
import time

MAX_U64 = (1 << 64) - 1
MIN_I128 = -(1 << 127)
MAX_I128 = (1 << 127) - 1
MOD = 1_000_000_007
INITIAL_CASH = 1_000_000_000_000_000
START_SECONDS = 1_700_006_400
BAR_SPECS = {
    "bars_4h_3y": (6_570, 14_400),
    "bars_1m_3y": (1_576_800, 60),
}
PARAM_FILLS = 1_000
PARAM_SETS = 1_000


def step_cost(state, seq, side, qty, gross, fee):
    last, cash, units, cost, realized = state
    if last == MAX_U64 or seq != last + 1:
        return False, state
    if side != "BUY" and side != "SELL":
        return False, state
    if qty == 0 or gross == 0:
        return False, state
    if side == "BUY":
        if gross > cash:
            return False, state
        after_gross = cash - gross
        if fee > after_gross:
            return False, state
        next_cash = after_gross - fee
        if qty > MAX_U64 - units:
            return False, state
        next_units = units + qty
        if cost + gross > MAX_U64 or cost + gross + fee > MAX_U64:
            return False, state
        next_cost = cost + gross + fee
        return True, (seq, next_cash, next_units, next_cost, realized)
    if qty > units:
        return False, state
    next_cash = cash + gross - fee
    if next_cash < 0 or next_cash > MAX_U64:
        return False, state
    removed = cost if qty == units else (cost * qty) // units
    next_cost = cost - removed
    next_realized = realized + (gross - fee) - removed
    if next_realized < MIN_I128 or next_realized > MAX_I128:
        return False, state
    return True, (seq, next_cash, units - qty, next_cost, next_realized)


def is_visible(open_ts, available, boundary, period):
    return open_ts + period <= boundary and available <= boundary


def parse_fill(line):
    parts = line.split()
    return (
        int(parts[0]),
        parts[1],
        int(parts[2]),
        int(parts[3]),
        int(parts[4]),
    )


def parse_bar(line):
    parts = line.split()
    return int(parts[0]), int(parts[1])


def parse_param(line):
    parts = line.split()
    return (
        int(parts[0]),
        int(parts[1]),
        int(parts[2]),
        int(parts[3]),
        int(parts[4]),
        int(parts[5]),
        int(parts[6]),
    )


def param_checksum_part(state):
    last, cash, units, cost, realized = state
    return (cash % MOD + realized % MOD + last % MOD + units % MOD + cost % MOD) % MOD


def run_fills_kernel():
    fills = [parse_fill(line) for line in sys.stdin if line.strip()]
    state = (0, INITIAL_CASH, 0, 0, 0)
    rejects = 0
    processed = 0
    start = time.perf_counter_ns()
    for seq, side, qty, gross, fee in fills:
        ok, state = step_cost(state, seq, side, qty, gross, fee)
        if not ok:
            rejects += 1
        processed += 1
    elapsed = time.perf_counter_ns() - start
    last, cash, units, cost, realized = state
    line = (
        f"ok workload=fills_1m fills={processed} rejects={rejects} "
        f"last={last} cash={cash} units={units} cost={cost} realized={realized}"
    )
    return line, elapsed


def run_fills_e2e():
    state = (0, INITIAL_CASH, 0, 0, 0)
    rejects = 0
    processed = 0
    start = time.perf_counter_ns()
    for line in sys.stdin:
        if not line.strip():
            continue
        seq, side, qty, gross, fee = parse_fill(line)
        ok, state = step_cost(state, seq, side, qty, gross, fee)
        if not ok:
            rejects += 1
        processed += 1
    elapsed = time.perf_counter_ns() - start
    last, cash, units, cost, realized = state
    line = (
        f"ok workload=fills_1m fills={processed} rejects={rejects} "
        f"last={last} cash={cash} units={units} cost={cost} realized={realized}"
    )
    return line, elapsed


def run_bars(name, phase):
    count, period = BAR_SPECS[name]
    boundary = START_SECONDS + count * period
    bars = []
    if phase == "kernel":
        bars = [parse_bar(line) for line in sys.stdin if line.strip()]
        visible = 0
        latest = 0
        start = time.perf_counter_ns()
        for open_ts, available in bars:
            if is_visible(open_ts, available, boundary, period):
                visible += 1
                latest = open_ts
        elapsed = time.perf_counter_ns() - start
        processed = len(bars)
    else:
        visible = 0
        latest = 0
        processed = 0
        start = time.perf_counter_ns()
        for line in sys.stdin:
            if not line.strip():
                continue
            open_ts, available = parse_bar(line)
            if is_visible(open_ts, available, boundary, period):
                visible += 1
                latest = open_ts
            processed += 1
        elapsed = time.perf_counter_ns() - start
    line = (
        f"ok workload={name} bars={processed} visible={visible} "
        f"boundary={boundary} latest={latest}"
    )
    return line, elapsed


def run_params_kernel():
    params = [parse_param(line) for line in sys.stdin if line.strip()]
    acc = 0
    total_fills = 0
    rejects = 0
    start = time.perf_counter_ns()
    for _pid, qty, buy_gross, sell_high, sell_low, fee, count in params:
        state = (0, INITIAL_CASH, 0, 0, 0)
        seq = 0
        for j in range(count):
            m = j % 4
            side = "BUY" if m < 2 else "SELL"
            gross = buy_gross if m < 2 else (sell_high if m == 2 else sell_low)
            seq += 1
            ok, state = step_cost(state, seq, side, qty, gross, fee)
            if not ok:
                rejects += 1
            total_fills += 1
        acc = (acc * 31 + param_checksum_part(state)) % MOD
    elapsed = time.perf_counter_ns() - start
    line = (
        f"ok workload=params_1k sets={len(params)} fills={total_fills} "
        f"rejects={rejects} checksum={acc}"
    )
    return line, elapsed


def run_params_e2e():
    acc = 0
    total_fills = 0
    rejects = 0
    sets = 0
    start = time.perf_counter_ns()
    for line in sys.stdin:
        if not line.strip():
            continue
        _pid, qty, buy_gross, sell_high, sell_low, fee, count = parse_param(line)
        state = (0, INITIAL_CASH, 0, 0, 0)
        seq = 0
        for j in range(count):
            m = j % 4
            side = "BUY" if m < 2 else "SELL"
            gross = buy_gross if m < 2 else (sell_high if m == 2 else sell_low)
            seq += 1
            ok, state = step_cost(state, seq, side, qty, gross, fee)
            if not ok:
                rejects += 1
            total_fills += 1
        acc = (acc * 31 + param_checksum_part(state)) % MOD
        sets += 1
    elapsed = time.perf_counter_ns() - start
    line = (
        f"ok workload=params_1k sets={sets} fills={total_fills} "
        f"rejects={rejects} checksum={acc}"
    )
    return line, elapsed


def main(argv):
    if len(argv) != 3 or argv[2] not in ("kernel", "e2e"):
        print("usage: baseline.py <workload> <kernel|e2e>", file=sys.stderr)
        return 2
    name, phase = argv[1], argv[2]
    if name == "fills_1m":
        line, elapsed = run_fills_kernel() if phase == "kernel" else run_fills_e2e()
    elif name in BAR_SPECS:
        line, elapsed = run_bars(name, phase)
    elif name == "params_1k":
        line, elapsed = run_params_kernel() if phase == "kernel" else run_params_e2e()
    else:
        print(f"unknown workload: {name}", file=sys.stderr)
        return 2
    print(line)
    print(f"compute_ns={elapsed}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
