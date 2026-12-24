const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const source=fs.readFileSync("server.js","utf8");
const match=source.match(/function classifyNumberCards\\(cards\\)\\{[\\s\\S]*?\\n\\}/);
assert.ok(match,"classifier exists");
const classify=vm.runInNewContext("("+match[0].replace("function classifyNumberCards(cards)","function(cards)")+")");
const c=(rank,symbol="วงรี")=>({type:"number",rank,symbol});
const cases=[
 ["single",[c(4)],"single"],
 ["pair",[c(4),c(4,"วงกลม")],"pair"],
 ["triple",[c(4),c(4,"วงกลม"),c(4,"หัวใจ")],"triple"],
 ["straight4",[c(3),c(4),c(5),c(6)],"straight4"],
 ["straight5",[c(7),c(8),c(9),c(10),c(11)],"straight5"],
 ["five-kind",[c(7),c(7,"วงกลม"),c(7,"หัวใจ"),c(7,"มีด"),c(7,"ซามูไร")],"five-kind"],
 ["mixed-suit straight",[c(3),c(4,"วงกลม"),c(5),c(6)],null],
 ["gapped straight",[c(3),c(4),c(6),c(7)],null],
 ["six cards",[1,2,3,4,5,6].map(n=>c(n)),null],
 ["wraparound",[c(11),c(12),c(1),c(2)],null],
 ["skill in set",[{type:"skill"},c(2)],null]
];
for(const [name,cards,expected] of cases)assert.equal(classify(cards),expected,name);
console.log("PASS: "+cases.length+" combination classification tests");
