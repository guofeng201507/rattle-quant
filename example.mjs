import {replay} from "./ledger.mjs";

const initial = ["0", "1000", "0"];
const fills = [
  ["1", "BUY",  "2", "500", "3"],
  ["2", "SELL", "1", "350", "2"],
  ["3", "SELL", "1", "300", "1"],
];
console.log("Round trip", replay(initial, fills));
console.log("Duplicate", replay(initial, [fills[0], ...fills]));
