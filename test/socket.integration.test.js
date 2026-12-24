const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const {io}=require("socket.io-client");
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
async function until(fn,timeout=10000){
 const end=Date.now()+timeout;
 while(Date.now()<end){const v=await fn();if(v)return v;await wait(50)}
 throw new Error("Timed out waiting for game event");
}
(async()=>{
 const server=spawn(process.execPath,["server.js"],{stdio:"ignore"});
 const clients=[];
 try{
  await until(async()=>{try{return (await fetch("http://127.0.0.1:3000/")).ok}catch{return false}},15000);
  const connect=()=>new Promise((resolve,reject)=>{
   const s=io("http://127.0.0.1:3000",{transports:["websocket"],reconnection:false,timeout:5000});
   s.once("connect",()=>resolve(s));s.once("connect_error",reject);clients.push(s);
  });
  const a=await connect(), b=await connect();
  const state=new Map(),hands=new Map();
  for(const s of clients){
   s.on("room:update",r=>state.set(s.id,r));
   s.on("hand:update",h=>hands.set(s.id,h));
  }
  const ack=(s,event,data)=>new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error(event+" ack timeout")),5000);
   s.emit(event,data,result=>{clearTimeout(timer);resolve(result)});
  });
  const created=await ack(a,"room:create",{name:"Test A"});
  assert.equal(created.ok,true,"host creates room");
  const joined=await ack(b,"room:join",{code:created.code,name:"Test B"});
  assert.equal(joined.ok,true,"second player joins");
  const started=await ack(a,"game:start",{});
  assert.equal(started.ok,true,"host starts game");
  await until(()=>hands.get(a.id)?.length===14&&hands.get(b.id)?.length===14);
  let r=await until(()=>{const v=state.get(a.id);return v?.started&&v.players.length===2?v:null});
  assert.equal(r.players.reduce((n,p)=>n+p.handCount,0),28,"two players receive 14 cards each");
  const leadId=r.players[r.currentTurn].id;
  const lead=clients.find(s=>s.id===leadId);
  const leadHand=hands.get(leadId);
  const one=leadHand.find(c=>c.type==="number");
  assert.ok(one,"lead player has a number card");
  const played=await ack(lead,"card:play",{cardIds:[one.id]});
  assert.equal(played.ok,true,"single card can be played");
  await until(()=>state.get(a.id)?.topPlayType==="single"&&state.get(a.id)?.topCards?.length===1);
  const after=state.get(a.id);
  const nextId=after.players[after.currentTurn].id;
  const next=clients.find(s=>s.id===nextId);
  const passed=await ack(next,"turn:pass",{});
  assert.equal(passed.ok,true,"next player can pass");
  await until(()=>state.get(a.id)?.currentTurn===after.players.findIndex(p=>p.id===leadId));
  console.log("PASS: room create/join, 14-card deal, single-card play, and pass-cycle integration");
 }finally{
  for(const s of clients)s.close();
  server.kill();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
