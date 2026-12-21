#!/usr/bin/env python3
"""Optimized Python implementation for the synthetic benchmark workloads.

The hot loops are inlined and assume validated canonical input, while still
performing the exact ledger arithmetic and visibility comparisons.
Usage: python3 optimized.py <workload> <kernel|e2e>
"""
import sys
import time

MOD = 1_000_000_007
INITIAL_CASH = 1_000_000_000_000_000
START_SECONDS = 1_700_006_400
BAR_SPECS = {
    "bars_4h_3y": (6_570, 14_400),
    "bars_1m_3y": (1_576_800, 60),
}


def parse_fills_kernel():
    fills = []
    for line in sys.stdin.buffer:
        parts = line.split()
        if not parts:
            continue
        fills.append((
            int(parts[0]),
            parts[1][0] == 66,
            int(parts[2]),
            int(parts[3]),
            int(parts[4]),
        ))
    return fills


def run_fills_kernel():
    fills = parse_fills_kernel()
    last = 0
    cash = INITIAL_CASH
    units = 0
    cost = 0
    realized = 0
    rejects = 0
    processed = 0
    start = time.perf_counter_ns()
    for seq, buy, qty, gross, fee in fills:
        processed += 1
        if seq != last + 1:
            rejects += 1
            continue
        if buy:
            cash -= gross + fee
            units += qty
            cost += gross + fee
        else:
            removed = cost if qty == units else (cost * qty) // units
            cash += gross - fee
            units -= qty
            cost -= removed
            realized += gross - fee - removed
        last = seq
    elapsed = time.perf_counter_ns() - start
    line = (
        f"ok workload=fills_1m fills={processed} rejects={rejects} "
        f"last={last} cash={cash} units={units} cost={cost} realized={realized}"
    )
    return line, elapsed


def run_fills_e2e():
    last = 0
    cash = INITIAL_CASH
    units = 0
    cost = 0
    realized = 0
    rejects = 0
    processed = 0
    start = time.perf_counter_ns()
    for line in sys.stdin.buffer.read().splitlines():
        parts = line.split()
        if not parts:
            continue
        seq = int(parts[0])
        buy = parts[1][0] == 66
        qty = int(parts[2])
        gross = int(parts[3])
        fee = int(parts[4])
        processed += 1
        if seq != last + 1:
            rejects += 1
            continue
        if buy:
            cash -= gross + fee
            units += qty
            cost += gross + fee
        else:
            removed = cost if qty == units else (cost * qty) // units
            cash += gross - fee
            units -= qty
            cost -= removed
            realized += gross - fee - removed
        last = seq
    elapsed = time.perf_counter_ns() - start
    line = (
        f"ok workload=fills_1m fills={processed} rejects={rejects} "
        f"last={last} cash={cash} units={units} cost={cost} realized={realized}"
    )
    return line, elapsed


def parse_bars_kernel():
    bars = []
    for line in sys.stdin.buffer:
        parts = line.split()
        if not parts:
            continue
        bars.append((int(parts[0]), int(parts[1])))
    return bars


def run_bars(name, phase):
    count, period = BAR_SPECS[name]
    boundary = START_SECONDS + count * period
    if phase == "kernel":
        bars = parse_bars_kernel()
        visible = 0
        latest = 0
        processed = len(bars)
        start = time.perf_counter_ns()
        for open_ts, available in bars:
            if open_ts + period <= boundary and available <= boundary:
                visible += 1
                latest = open_ts
        elapsed = time.perf_counter_ns() - start
    else:
        visible = 0
        latest = 0
        processed = 0
        start = time.perf_counter_ns()
        for line in sys.stdin.buffer.read().splitlines():
            parts = line.split()
            if not parts:
                continue
            open_ts = int(parts[0])
            available = int(parts[1])
            processed += 1
            if open_ts + period <= boundary and available <= boundary:
                visible += 1
                latest = open_ts
        elapsed = time.perf_counter_ns() - start
    line = (
        f"ok workload={name} bars={processed} visible={visible} "
        f"boundary={boundary} latest={latest}"
    )
    return line, elapsed


def parse_params_kernel():
    params = []
    for line in sys.stdin.buffer:
        parts = line.split()
        if not parts:
            continue
        params.append((
            int(parts[1]),
            int(parts[2]),
            int(parts[3]),
            int(parts[4]),
            int(parts[5]),
            int(parts[6]),
        ))
    return params


def run_params_kernel():
    params = parse_params_kernel()
    acc = 0
    total_fills = 0
    rejects = 0
    start = time.perf_counter_ns()
    for qty, buy_gross, sell_high, sell_low, fee, count in params:
        last = 0
        cash = INITIAL_CASH
        units = 0
        cost = 0
        realized = 0
        j = 0
        while j < count:
            m = j & 3
            if m < 2:
                cash -= buy_gross + fee
                units += qty
                cost += buy_gross + fee
            else:
                gross = sell_high if m == 2 else sell_low
                removed = cost if qty == units else (cost * qty) // units
                cash += gross - fee
                units -= qty
                cost -= removed
                realized += gross - fee - removed
            last += 1
            j += 1
        total_fills += count
        part = (
            cash % MOD + realized % MOD + last % MOD + units % MOD + cost % MOD
        ) % MOD
        acc = (acc * 31 + part) % MOD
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
    for line in sys.stdin.buffer.read().splitlines():
        parts = line.split()
        if not parts:
            continue
        qty = int(parts[1])
        buy_gross = int(parts[2])
        sell_high = int(parts[3])
        sell_low = int(parts[4])
        fee = int(parts[5])
        count = int(parts[6])
        last = 0
        cash = INITIAL_CASH
        units = 0
        cost = 0
        realized = 0
        j = 0
        while j < count:
            m = j & 3
            if m < 2:
                cash -= buy_gross + fee
                units += qty
                cost += buy_gross + fee
            else:
                gross = sell_high if m == 2 else sell_low
                removed = cost if qty == units else (cost * qty) // units
                cash += gross - fee
                units -= qty
                cost -= removed
                realized += gross - fee - removed
            last += 1
            j += 1
        total_fills += count
        part = (
            cash % MOD + realized % MOD + last % MOD + units % MOD + cost % MOD
        ) % MOD
        acc = (acc * 31 + part) % MOD
        sets += 1
    elapsed = time.perf_counter_ns() - start
    line = (
        f"ok workload=params_1k sets={sets} fills={total_fills} "
        f"rejects={rejects} checksum={acc}"
    )
    return line, elapsed


def main(argv):
    if len(argv) != 3 or argv[2] not in ("kernel", "e2e"):
        print("usage: optimized.py <workload> <kernel|e2e>", file=sys.stderr)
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
