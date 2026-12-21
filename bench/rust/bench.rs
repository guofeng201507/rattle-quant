use std::env;
use std::io::{self, BufRead, BufReader};
use std::time::Instant;

const INITIAL_CASH: u64 = 1_000_000_000_000_000;
const START_SECONDS: u64 = 1_700_006_400;
const CHECKSUM_MOD: u64 = 1_000_000_007;
const BARS_4H_COUNT: u64 = 6_570;
const BARS_4H_PERIOD: u64 = 14_400;
const BARS_1M_COUNT: u64 = 1_576_800;
const BARS_1M_PERIOD: u64 = 60;

#[derive(Clone, Copy)]
struct State {
    last: u64,
    cash: u64,
    units: u64,
    cost: u64,
    realized: i128,
}

#[derive(Clone, Copy)]
struct Fill {
    seq: u64,
    buy: bool,
    qty: u64,
    gross: u64,
    fee: u64,
}

#[derive(Clone, Copy)]
struct BarRow {
    open: u64,
    available: u64,
}

#[derive(Clone, Copy)]
struct Param {
    qty: u64,
    buy_gross: u64,
    sell_high: u64,
    sell_low: u64,
    fee: u64,
    count: u64,
}

fn step(s: &State, f: &Fill) -> Option<State> {
    let seq = f.seq;
    if s.last == u64::MAX || seq != s.last + 1 {
        return None;
    }
    if f.qty == 0 || f.gross == 0 {
        return None;
    }
    if f.buy {
        if f.gross > s.cash {
            return None;
        }
        let after_gross = s.cash - f.gross;
        if f.fee > after_gross {
            return None;
        }
        let cash = after_gross - f.fee;
        if f.qty > u64::MAX - s.units {
            return None;
        }
        let units = s.units + f.qty;
        let with_gross = s.cost.checked_add(f.gross)?;
        let cost = with_gross.checked_add(f.fee)?;
        Some(State { last: seq, cash, units, cost, realized: s.realized })
    } else {
        if f.qty > s.units {
            return None;
        }
        let units = s.units - f.qty;
        let cash = if f.gross >= f.fee {
            let credit = f.gross - f.fee;
            if credit > u64::MAX - s.cash {
                return None;
            }
            s.cash + credit
        } else {
            let debit = f.fee - f.gross;
            if debit > s.cash {
                return None;
            }
            s.cash - debit
        };
        let removed = if f.qty == s.units {
            s.cost
        } else {
            (((s.cost as u128) * (f.qty as u128)) / (s.units as u128)) as u64
        };
        let cost = s.cost - removed;
        let net = (f.gross as i128) - (f.fee as i128);
        let gain = net - (removed as i128);
        let realized = s.realized.checked_add(gain)?;
        Some(State { last: seq, cash, units, cost, realized })
    }
}

fn is_visible(open: u64, available: u64, boundary: u64, period: u64) -> bool {
    open + period <= boundary && available <= boundary
}

fn parse_fill_line(line: &str) -> Fill {
    let mut fields = line.split_ascii_whitespace();
    let seq = fields.next().unwrap().parse::<u64>().unwrap();
    let side = fields.next().unwrap();
    let qty = fields.next().unwrap().parse::<u64>().unwrap();
    let gross = fields.next().unwrap().parse::<u64>().unwrap();
    let fee = fields.next().unwrap().parse::<u64>().unwrap();
    Fill { seq, buy: side == "BUY", qty, gross, fee }
}

fn parse_bar_line(line: &str) -> BarRow {
    let mut fields = line.split_ascii_whitespace();
    let open = fields.next().unwrap().parse::<u64>().unwrap();
    let available = fields.next().unwrap().parse::<u64>().unwrap();
    BarRow { open, available }
}

fn parse_param_line(line: &str) -> Param {
    let mut fields = line.split_ascii_whitespace();
    let _id = fields.next().unwrap();
    let qty = fields.next().unwrap().parse::<u64>().unwrap();
    let buy_gross = fields.next().unwrap().parse::<u64>().unwrap();
    let sell_high = fields.next().unwrap().parse::<u64>().unwrap();
    let sell_low = fields.next().unwrap().parse::<u64>().unwrap();
    let fee = fields.next().unwrap().parse::<u64>().unwrap();
    let count = fields.next().unwrap().parse::<u64>().unwrap();
    Param { qty, buy_gross, sell_high, sell_low, fee, count }
}

fn read_fills() -> Vec<Fill> {
    let stdin = io::stdin();
    let reader = BufReader::new(stdin.lock());
    let mut fills = Vec::new();
    for line in reader.lines() {
        let line = line.unwrap();
        if line.trim().is_empty() {
            continue;
        }
        fills.push(parse_fill_line(&line));
    }
    fills
}

fn read_bars() -> Vec<BarRow> {
    let stdin = io::stdin();
    let reader = BufReader::new(stdin.lock());
    let mut bars = Vec::new();
    for line in reader.lines() {
        let line = line.unwrap();
        if line.trim().is_empty() {
            continue;
        }
        bars.push(parse_bar_line(&line));
    }
    bars
}

fn read_params() -> Vec<Param> {
    let stdin = io::stdin();
    let reader = BufReader::new(stdin.lock());
    let mut params = Vec::new();
    for line in reader.lines() {
        let line = line.unwrap();
        if line.trim().is_empty() {
            continue;
        }
        params.push(parse_param_line(&line));
    }
    params
}

fn replay_fills(fills: &[Fill]) -> (State, u64, u64) {
    let mut state = State { last: 0, cash: INITIAL_CASH, units: 0, cost: 0, realized: 0 };
    let mut rejects = 0u64;
    let mut processed = 0u64;
    for fill in fills {
        processed += 1;
        match step(&state, fill) {
            Some(after) => state = after,
            None => rejects += 1,
        }
    }
    (state, rejects, processed)
}

fn replay_params(params: &[Param]) -> (u64, u64, u64) {
    let mut acc = 0u64;
    let mut total_fills = 0u64;
    let mut rejects = 0u64;
    for param in params {
        let mut state =
            State { last: 0, cash: INITIAL_CASH, units: 0, cost: 0, realized: 0 };
        let mut seq = 0u64;
        let mut j = 0u64;
        while j < param.count {
            let m = j & 3;
            seq += 1;
            let buy = m < 2;
            let gross = if m < 2 {
                param.buy_gross
            } else if m == 2 {
                param.sell_high
            } else {
                param.sell_low
            };
            let fill = Fill { seq, buy, qty: param.qty, gross, fee: param.fee };
            match step(&state, &fill) {
                Some(after) => state = after,
                None => rejects += 1,
            }
            total_fills += 1;
            j += 1;
        }
        let part = (state.cash % CHECKSUM_MOD
            + ((state.realized as u64) % CHECKSUM_MOD)
            + state.last % CHECKSUM_MOD
            + state.units % CHECKSUM_MOD
            + state.cost % CHECKSUM_MOD)
            % CHECKSUM_MOD;
        acc = (acc * 31 + part) % CHECKSUM_MOD;
    }
    (acc, total_fills, rejects)
}

fn main() {
    let args: Vec<String> = env::args().collect();
    if args.len() != 3 || (args[2] != "kernel" && args[2] != "e2e") {
        eprintln!("usage: bench <workload> <kernel|e2e>");
        std::process::exit(2);
    }
    let workload = args[1].as_str();
    let phase = args[2].as_str();

    if workload == "fills_1m" {
        if phase == "kernel" {
            let fills = read_fills();
            let start = Instant::now();
            let (state, rejects, processed) = replay_fills(&fills);
            let elapsed = start.elapsed().as_nanos();
            println!(
                "ok workload=fills_1m fills={} rejects={} last={} cash={} units={} cost={} realized={}",
                processed, rejects, state.last, state.cash, state.units, state.cost, state.realized
            );
            eprintln!("compute_ns={}", elapsed);
        } else {
            let start = Instant::now();
            let stdin = io::stdin();
            let reader = BufReader::new(stdin.lock());
            let mut state =
                State { last: 0, cash: INITIAL_CASH, units: 0, cost: 0, realized: 0 };
            let mut rejects = 0u64;
            let mut processed = 0u64;
            for line in reader.lines() {
                let line = line.unwrap();
                if line.trim().is_empty() {
                    continue;
                }
                let fill = parse_fill_line(&line);
                processed += 1;
                match step(&state, &fill) {
                    Some(after) => state = after,
                    None => rejects += 1,
                }
            }
            let elapsed = start.elapsed().as_nanos();
            println!(
                "ok workload=fills_1m fills={} rejects={} last={} cash={} units={} cost={} realized={}",
                processed, rejects, state.last, state.cash, state.units, state.cost, state.realized
            );
            eprintln!("compute_ns={}", elapsed);
        }
    } else if workload == "bars_4h_3y" || workload == "bars_1m_3y" {
        let (count, period) = if workload == "bars_4h_3y" {
            (BARS_4H_COUNT, BARS_4H_PERIOD)
        } else {
            (BARS_1M_COUNT, BARS_1M_PERIOD)
        };
        let boundary = START_SECONDS + count * period;
        if phase == "kernel" {
            let bars = read_bars();
            let processed = bars.len() as u64;
            let mut visible = 0u64;
            let mut latest = 0u64;
            let start = Instant::now();
            for bar in &bars {
                if is_visible(bar.open, bar.available, boundary, period) {
                    visible += 1;
                    latest = bar.open;
                }
            }
            let elapsed = start.elapsed().as_nanos();
            println!(
                "ok workload={} bars={} visible={} boundary={} latest={}",
                workload, processed, visible, boundary, latest
            );
            eprintln!("compute_ns={}", elapsed);
        } else {
            let start = Instant::now();
            let stdin = io::stdin();
            let reader = BufReader::new(stdin.lock());
            let mut visible = 0u64;
            let mut latest = 0u64;
            let mut processed = 0u64;
            for line in reader.lines() {
                let line = line.unwrap();
                if line.trim().is_empty() {
                    continue;
                }
                let bar = parse_bar_line(&line);
                processed += 1;
                if is_visible(bar.open, bar.available, boundary, period) {
                    visible += 1;
                    latest = bar.open;
                }
            }
            let elapsed = start.elapsed().as_nanos();
            println!(
                "ok workload={} bars={} visible={} boundary={} latest={}",
                workload, processed, visible, boundary, latest
            );
            eprintln!("compute_ns={}", elapsed);
        }
    } else if workload == "params_1k" {
        if phase == "kernel" {
            let params = read_params();
            let sets = params.len() as u64;
            let start = Instant::now();
            let (acc, total_fills, rejects) = replay_params(&params);
            let elapsed = start.elapsed().as_nanos();
            println!(
                "ok workload=params_1k sets={} fills={} rejects={} checksum={}",
                sets, total_fills, rejects, acc
            );
            eprintln!("compute_ns={}", elapsed);
        } else {
            let start = Instant::now();
            let stdin = io::stdin();
            let reader = BufReader::new(stdin.lock());
            let mut acc = 0u64;
            let mut total_fills = 0u64;
            let mut rejects = 0u64;
            let mut sets = 0u64;
            for line in reader.lines() {
                let line = line.unwrap();
                if line.trim().is_empty() {
                    continue;
                }
                let param = parse_param_line(&line);
                let param_slice = [param];
                let (part_acc, fills, set_rejects) = replay_params(&param_slice);
                acc = (acc * 31 + part_acc) % CHECKSUM_MOD;
                total_fills += fills;
                rejects += set_rejects;
                sets += 1;
            }
            let elapsed = start.elapsed().as_nanos();
            println!(
                "ok workload=params_1k sets={} fills={} rejects={} checksum={}",
                sets, total_fills, rejects, acc
            );
            eprintln!("compute_ns={}", elapsed);
        }
    } else {
        eprintln!("unknown workload: {}", workload);
        std::process::exit(2);
    }
}
