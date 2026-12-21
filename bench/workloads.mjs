// Deterministic synthetic workloads and JavaScript-oracle expected results.
// All inputs are generated from constants in this file; nothing is fetched.
import {closeSync, openSync, writeSync} from "node:fs";
import {stepCost} from "../cost-ledger.mjs";
import {isVisible} from "../visibility.mjs";

export const INITIAL_CASH = 1_000_000_000_000_000;
export const FILL_COUNT = 1_000_000;
export const PARAM_SETS = 1_000;
export const PARAM_FILLS = 1_000;
export const CHECKSUM_MOD = 1_000_000_007;
export const START_SECONDS = 1_700_006_400;

export const BAR_SPECS = {
  bars_4h_3y: {count: 6_570, period: 14_400, periodName: "4h"},
  bars_1m_3y: {count: 1_576_800, period: 60, periodName: "1m"},
};

export const WORKLOAD_NAMES = ["fills_1m", "bars_4h_3y", "bars_1m_3y", "params_1k"];

export function barBoundary(name) {
  const spec = BAR_SPECS[name];
  return START_SECONDS + spec.count * spec.period;
}

export function barDelay(index, period) {
  return (index % 4) * (period / 4);
}

export function paramSpec(index) {
  const qty = (index % 4) + 1;
  const fee = (index % 5) + 1;
  return {
    id: index,
    qty,
    buyGross: 1000 * qty,
    sellHigh: 1100 * qty,
    sellLow: 1000 * qty,
    fee,
    count: PARAM_FILLS,
  };
}

function writeChunked(path, totalLines, lineAt, chunkLines = 8192) {
  const fd = openSync(path, "w");
  try {
    let buffer = "";
    let inChunk = 0;
    for (let i = 0; i < totalLines; ++i) {
      buffer += lineAt(i);
      if (++inChunk === chunkLines) {
        writeSync(fd, buffer);
        buffer = "";
        inChunk = 0;
      }
    }
    if (buffer) writeSync(fd, buffer);
  } finally {
    closeSync(fd);
  }
}

export function generateWorkloadFile(name, path) {
  if (name === "fills_1m") {
    writeChunked(path, FILL_COUNT, i => {
      const m = i % 4;
      const side = m < 2 ? "BUY" : "SELL";
      const gross = m === 2 ? 1100 : 1000;
      return `${i + 1} ${side} 2 ${gross} 1\n`;
    });
    return FILL_COUNT;
  }
  if (name === "bars_4h_3y" || name === "bars_1m_3y") {
    const spec = BAR_SPECS[name];
    writeChunked(path, spec.count, i => {
      const open = START_SECONDS + i * spec.period;
      const available = open + spec.period + barDelay(i, spec.period);
      return `${open} ${available}\n`;
    });
    return spec.count;
  }
  if (name === "params_1k") {
    writeChunked(path, PARAM_SETS, i => {
      const p = paramSpec(i);
      return `${p.id} ${p.qty} ${p.buyGross} ${p.sellHigh} ${p.sellLow} ${p.fee} ${p.count}\n`;
    });
    return PARAM_SETS;
  }
  throw new Error(`unknown workload: ${name}`);
}

const expectedCache = new Map();

export function expectedResult(name) {
  if (expectedCache.has(name)) return expectedCache.get(name);
  let result;
  if (name === "fills_1m") {
    let state = ["0", String(INITIAL_CASH), "0", "0", "0"];
    for (let i = 0; i < FILL_COUNT; ++i) {
      const m = i % 4;
      const side = m < 2 ? "BUY" : "SELL";
      const gross = m === 2 ? "1100" : "1000";
      const step = stepCost(state, [String(i + 1), side, "2", gross, "1"]);
      if (!step.ok) throw new Error(`fills_1m oracle rejected at ${i}: ${step.reason}`);
      state = step.state;
    }
    result = `ok workload=fills_1m fills=${FILL_COUNT} rejects=0 ` +
      `last=${state[0]} cash=${state[1]} units=${state[2]} cost=${state[3]} realized=${state[4]}`;
  } else if (name === "bars_4h_3y" || name === "bars_1m_3y") {
    const spec = BAR_SPECS[name];
    const boundary = barBoundary(name);
    let visible = 0;
    let latest = 0;
    for (let i = 0; i < spec.count; ++i) {
      const open = START_SECONDS + i * spec.period;
      const available = open + spec.period + barDelay(i, spec.period);
      if (isVisible({open, availableAt: available}, boundary, spec.periodName)) {
        visible++;
        latest = open;
      }
    }
    result = `ok workload=${name} bars=${spec.count} visible=${visible} boundary=${boundary} latest=${latest}`;
  } else if (name === "params_1k") {
    const MOD = BigInt(CHECKSUM_MOD);
    let acc = 0n;
    let totalFills = 0;
    for (let p = 0; p < PARAM_SETS; ++p) {
      const spec = paramSpec(p);
      let state = ["0", String(INITIAL_CASH), "0", "0", "0"];
      let seq = 0;
      for (let j = 0; j < spec.count; ++j) {
        const m = j % 4;
        const side = m < 2 ? "BUY" : "SELL";
        const gross = m < 2 ? spec.buyGross : (m === 2 ? spec.sellHigh : spec.sellLow);
        ++seq;
        ++totalFills;
        const step = stepCost(state, [String(seq), side, String(spec.qty), String(gross), String(spec.fee)]);
        if (!step.ok) throw new Error(`params_1k oracle rejected at set ${p} fill ${j}: ${step.reason}`);
        state = step.state;
      }
      const part = (BigInt(state[1]) % MOD + BigInt(state[4]) % MOD + BigInt(state[0]) % MOD +
        BigInt(state[2]) % MOD + BigInt(state[3]) % MOD) % MOD;
      acc = (acc * 31n + part) % MOD;
    }
    result = `ok workload=params_1k sets=${PARAM_SETS} fills=${totalFills} rejects=0 checksum=${acc}`;
  } else {
    throw new Error(`unknown workload: ${name}`);
  }
  expectedCache.set(name, result);
  return result;
}
