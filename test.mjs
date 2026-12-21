import {readFileSync} from "node:fs";
import {check} from "./checks.mjs";
import {checkVisibility} from "./visibility-checks.mjs";
const rows = JSON.parse(readFileSync(new URL("./vectors.json", import.meta.url), "utf8"));
console.log(check(rows));
console.log(checkVisibility());
