import fs from "node:fs";
import vm from "node:vm";

const [seed = "", mode = "standard"] = process.argv.slice(2);
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const core = html.match(/\/\/ CORE_ENGINE_START([\s\S]*?)\/\/ CORE_ENGINE_END/);
if (!core) throw new Error("core engine markers missing");

const sandbox = { window: {}, console };
vm.createContext(sandbox);
vm.runInContext('"use strict";' + core[1], sandbox);

const engine = sandbox.window.MysteryGame;
const game = engine.generateCase(seed, mode);
const killer = engine.findPerson(game, game.truth.killerId);
const weapon = engine.findWeapon(game, game.truth.weaponId);

console.log(JSON.stringify({
  seed: game.seed,
  mode: game.mode,
  caseId: game.caseId,
  killerId: game.truth.killerId,
  killer: killer.name,
  weaponId: game.truth.weaponId,
  weapon: weapon.name,
  time: game.truth.time
}, null, 2));
