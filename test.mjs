import {readFileSync} from "node:fs";
import {check} from "./checks.mjs";
import {checkCost} from "./cost-checks.mjs";
import {checkVisibility} from "./visibility-checks.mjs";
const rows = JSON.parse(readFileSync(new URL("./vectors.json", import.meta.url), "utf8"));
const costRows = JSON.parse(readFileSync(new URL("./vectors-cost.json", import.meta.url), "utf8"));
console.log(check(rows));
console.log(checkCost(costRows));
console.log(checkVisibility());
