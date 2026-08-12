import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.resolve(here,"..","index.html");
const html = fs.readFileSync(htmlPath,"utf8");

assert.match(html,/<!DOCTYPE html>/i);
assert.match(html,/<html lang="zh-CN">/);
assert.match(html,/name="viewport"/);
assert.match(html,/GNU Affero General Public License/);
assert.match(html,/mystery-o-matic\/mystery-o-matic\.github\.io/);
assert.match(html,/data-testid="start-case-button"/);
assert.match(html,/data-testid="accuse-button"/);
assert.match(html,/data-testid="motive-select"/);
assert.match(html,/data-testid="accomplice-select"/);
assert.match(html,/data-testid="tab-investigate"/);
assert.match(html,/id="caseNotes"/);
assert.match(html,/id="interrogateModal"/);
assert.doesNotMatch(html,/https?:\/\/[^"']+\.(?:js|css)(?:["'])/i);

const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(scriptMatch,"inline script missing");
new vm.Script(scriptMatch[1],{filename:"谜案生成器.inline.js"});

const coreMatch = html.match(/\/\/ CORE_ENGINE_START([\s\S]*?)\/\/ CORE_ENGINE_END/);
assert.ok(coreMatch,"core engine markers missing");
const sandbox = {window:{},console};
vm.createContext(sandbox);
vm.runInContext('"use strict";'+coreMatch[1],sandbox,{filename:"mystery-core.js"});
const engine = sandbox.window.MysteryGame;
assert.ok(engine && typeof engine.generateCase==="function");
assert.ok(engine.modes.accomplice,"accomplice mode missing");

let generated = 0;
let maxClues = 0;
let minClues = Infinity;
for (const mode of ["standard","liar","accomplice"]) {
  for (let i=0;i<500;i++) {
    const seed = "BATCH-"+mode.toUpperCase()+"-"+String(i).padStart(4,"0");
    const game = engine.generateCase(seed,mode);
    assert.equal(engine.validateCase(game),true,seed+" did not validate");
    const answers = engine.solveCandidates(game);
    assert.equal(answers.length,1,seed+" did not have one answer");
    assert.equal(answers[0].personId,game.truth.killerId);
    assert.equal(answers[0].weaponId,game.truth.weaponId);
    assert.equal(answers[0].time,game.truth.time);
    assert.notEqual(game.truth.killerId,game.victimId);
    assert.ok(game.clues.length>=5 && game.clues.length<=14,seed+" clue count out of range");
    assert.ok(game.clues.every(clue => clue.after<clue.before),seed+" contains a non-reducing clue");
    assert.equal(game.clues[game.clues.length-1].after,1,seed+" final clue did not converge");
    assert.equal(new Set(game.people.map(person => person.name)).size,game.people.length);
    assert.equal(game.statements.filter(statement => statement.isLie).length,mode==="liar"?1:0);
    // 作案时间不得等于尸体发现时间（否则等于泄露真相时刻）
    assert.notEqual(game.discoveryTime,game.truth.time,seed+" discovery time leaked murder time");
    assert.ok(game.times.includes(game.discoveryTime),seed+" discovery time not in schedule");
    // 排除类线索（notPerson/notWeapon）不得把作案时刻当成时间戳写进正文
    for (const clue of game.clues) {
      if (clue.type==="notPerson" || clue.type==="notWeapon") {
        assert.ok(!clue.text.includes(game.truth.time),seed+" elimination clue leaks murder time");
      }
    }
    // 每名嫌疑人都应有完整的叙事小传，且不指向凶手
    assert.equal(Object.keys(game.dossiers).length,game.suspectIds.length,seed+" dossier count mismatch");
    for (const id of game.suspectIds) {
      const d = game.dossiers[id];
      assert.ok(d && d.relation && d.friction && d.demeanor,seed+" incomplete dossier for "+id);
    }
    // v2：每条逻辑线索必须有可调查的来源
    assert.ok(game.clues.every(clue => clue.source && ["initial","room","person","weapon","tech"].includes(clue.source.kind)),seed+" clue without source");
    // v2：前三条基础线索免费公开（影像/创口/死亡窗口）
    assert.equal(game.clues.filter(clue => clue.source.kind==="initial").length,3,seed+" initial clue count wrong");
    // v2：来源指向必须真实存在
    for (const clue of game.clues) {
      if (clue.source.kind==="room") assert.ok(game.scenario.rooms.includes(clue.source.id),seed+" clue source room invalid");
      if (clue.source.kind==="person") assert.ok(game.suspectIds.includes(clue.source.id),seed+" clue source person invalid");
      if (clue.source.kind==="weapon") assert.ok(game.weapons.some(w => w.id===clue.source.id),seed+" clue source weapon invalid");
    }
    // v2：行动点预算必须足以覆盖所有线索来源并留有余量
    const targets = new Set();
    for (const clue of game.clues.concat(game.accompliceClues||[])) {
      if (clue.source.kind!=="initial") targets.add(clue.source.kind+":"+(clue.source.id||""));
    }
    assert.ok(game.apBudget>=targets.size+2,seed+" ap budget too tight");
    assert.ok(game.apBudget<=14,seed+" ap budget too large");
    // v2：动机互不相同，凶手动机在案
    const motiveValues = game.suspectIds.map(id => game.motiveMap[id]);
    assert.equal(new Set(motiveValues).size,motiveValues.length,seed+" duplicate motives");
    assert.equal(game.truth.motiveId,game.motiveMap[game.truth.killerId],seed+" killer motive mismatch");
    // v2：现场遗留物指向凶手动机；谎言案必须有可发现的口供缺口
    const motiveLead = game.leads.find(lead => lead.kind==="motive");
    assert.ok(motiveLead && motiveLead.room===game.truth.room,seed+" motive lead missing");
    if (mode==="liar") {
      const lieLead = game.leads.find(lead => lead.kind==="lie");
      const lie = game.statements.find(s => s.isLie);
      assert.ok(lieLead && lieLead.personId===game.truth.killerId && lieLead.room===lie.claimedRoom,seed+" lie lead wrong");
    }
    // v2：共犯案线索必须唯一收敛到共犯
    if (mode==="accomplice") {
      assert.ok(game.truth.accompliceId && game.truth.accompliceId!==game.truth.killerId,seed+" accomplice invalid");
      let pool = game.suspectIds.slice();
      for (const clue of game.accompliceClues) {
        pool = pool.filter(id => engine.accClueMatches(game,clue,id));
        assert.ok(pool.includes(game.truth.accompliceId),seed+" accomplice clue excludes the accomplice");
      }
      const finals = pool.filter(id => id!==game.truth.killerId);
      assert.equal(finals.length,1,seed+" accomplice clues did not converge");
      assert.equal(finals[0],game.truth.accompliceId,seed+" accomplice clues converged to wrong person");
    }
    // v2：solveWithClues 与顺序求解一致；冗余线索移除后仍保持唯一解
    const allIds = game.clues.map(clue => clue.id);
    const viaSet = engine.solveWithClues(game,allIds);
    assert.equal(viaSet.length,1,seed+" solveWithClues did not converge");
    const redundant = engine.redundantClueIds(game,[]);
    for (const id of redundant.slice(0,2)) {
      const rest = allIds.filter(item => item!==id);
      assert.equal(engine.solveWithClues(game,rest).length,1,seed+" redundant clue removal broke uniqueness");
    }
    if (i%125===0) {
      assert.deepEqual(game,engine.generateCase(seed,mode),seed+" was not deterministic");
    }
    maxClues = Math.max(maxClues,game.clues.length);
    minClues = Math.min(minClues,game.clues.length);
    generated++;
  }
}

// 评分函数：单调性与边界（v2：行动点制）
assert.equal(typeof engine.scoreResult,"function","scoreResult missing");
assert.equal(engine.scoreResult({solved:false,mode:"standard",apBudget:8,apLeft:8,attempts:0}),0,"unsolved must score 0");
assert.equal(engine.scoreResult({solved:true,revealedSolution:true,mode:"standard",apBudget:8,apLeft:8,attempts:0}),0,"revealed solution must score 0");
const sBase = engine.scoreResult({solved:true,mode:"standard",apBudget:8,apLeft:5,attempts:0});
const sLessAp = engine.scoreResult({solved:true,mode:"standard",apBudget:8,apLeft:2,attempts:0});
const sMoreTries = engine.scoreResult({solved:true,mode:"standard",apBudget:8,apLeft:5,attempts:2});
const sLiar = engine.scoreResult({solved:true,mode:"liar",apBudget:8,apLeft:5,attempts:0});
const sAcc = engine.scoreResult({solved:true,mode:"accomplice",apBudget:8,apLeft:5,attempts:0});
const sMotive = engine.scoreResult({solved:true,mode:"standard",apBudget:8,apLeft:5,attempts:0,motiveCorrect:true});
const sLie = engine.scoreResult({solved:true,mode:"liar",apBudget:8,apLeft:5,attempts:0,lieCaught:true});
assert.ok(sLessAp<sBase,"fewer ap left should lower score");
assert.ok(sMoreTries<sBase,"more attempts should lower score");
assert.ok(sLiar>sBase,"liar mode bonus should raise score");
assert.ok(sAcc>sLiar,"accomplice mode bonus should be highest");
assert.equal(sMotive-sBase,150,"motive bonus should be +150");
assert.equal(sLie-sLiar,100,"lie-caught bonus should be +100");
assert.ok(engine.scoreResult({solved:true,mode:"standard",apBudget:8,apLeft:0,attempts:9})>=50,"score has a floor of 50");

const sample = engine.generateCase("WC-SMOKE-2026","accomplice");
const sampleKiller = sample.people.find(person => person.id===sample.truth.killerId);
const sampleWeapon = sample.weapons.find(weapon => weapon.id===sample.truth.weaponId);
const sampleAccomplice = sample.people.find(person => person.id===sample.truth.accompliceId);
console.log("mystery validation passed",{
  generated,
  clueRange:[minClues,maxClues],
  sample:{
    seed:sample.seed,
    mode:sample.mode,
    killer:sampleKiller.name,
    weapon:sampleWeapon.name,
    time:sample.truth.time,
    motive:sample.truth.motiveId,
    accomplice:sampleAccomplice.name,
    apBudget:sample.apBudget,
    clueCount:sample.clues.length,
    accClueCount:sample.accompliceClues.length
  }
});
