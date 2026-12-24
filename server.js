const express=require("express"),http=require("http"),{Server}=require("socket.io"),crypto=require("crypto");
const app=express(),server=http.createServer(app),io=new Server(server);
app.use(express.static("public"));

const rooms=new Map();
const symbols=[
  "วงรี","วงกลม","สามเหลี่ยม","สี่เหลี่ยม","หัวใจ","หัวใจแบบเหลี่ยม",
  "ใบหญ้า","ใบโพธิ์","ใบโคเวอร์สี่แฉก","ใบโคเวอร์ห้าแฉก",
  "ไม้","มีด","ซามูไร"
];
const skillTypes=[
  {id:"fight",name:"จะสู้หรอ!",count:10},
  {id:"block",name:"บล็อก (BLOCK)",count:16},
  {id:"pass-free",name:"ให้คุณผ่านไปได้เลย",count:8},
  {id:"draw-3",name:"ขอหยิบเพิ่ม 3 ใบ (+3)",count:10},
  {id:"trash",name:"ถังขยะ",count:8}
];
function shuffle(cards){
  for(let i=cards.length-1;i>0;i--){
    const j=crypto.randomInt(i+1);
    [cards[i],cards[j]]=[cards[j],cards[i]];
  }
  return cards;
}
function deck(){
  const cards=[];
  for(const symbol of symbols){
    for(let rank=1;rank<=12;rank++){
      cards.push({id:crypto.randomUUID(),type:"number",symbol,rank});
    }
  }
  for(const skill of skillTypes){
    for(let i=0;i<skill.count;i++){
      cards.push({id:crypto.randomUUID(),type:"skill",skillId:skill.id,name:skill.name});
    }
  }
  return shuffle(cards);
}
function takeOpeningNumber(cards){
  const index=cards.findIndex(c=>c.type==="number");
  return index<0?null:cards.splice(index,1)[0];
}
function classifyNumberCards(cards){
  if(!Array.isArray(cards)||cards.length===0||cards.some(c=>!c||c.type!=="number"))return null;
  const ranks=cards.map(c=>c.rank).sort((a,b)=>a-b);
  if(cards.length===1)return "single";
  if(cards.length===2&&ranks[0]===ranks[1])return "pair";
  if(cards.length===3&&ranks.every(n=>n===ranks[0]))return "triple";
  if(cards.length===5&&ranks.every(n=>n===ranks[0]))return "five-kind";
  if((cards.length===4||cards.length===5)&&new Set(cards.map(c=>c.symbol)).size===1&&ranks.every((n,i)=>i===0||n===ranks[i-1]+1))return cards.length===4?"straight4":"straight5";
  return null;
}
function cardLabel(card){
  if(!card)return "-";
  return card.type==="skill"?card.name:card.symbol+" · "+card.rank;
}
function view(r){
  return{
    code:r.code,hostId:r.hostId,started:r.started,currentTurn:r.currentTurn,
    topCard:r.topCard?{type:r.topCard.type,symbol:r.topCard.symbol,rank:r.topCard.rank,name:r.topCard.name}:null,\n    topCards:(r.topCards||[]).map(c=>({type:c.type,symbol:c.symbol,rank:c.rank,name:c.name})),topPlayType:r.topPlayType||null,
    players:r.players.map(p=>({id:p.id,name:p.name,handCount:p.hand.length,connected:p.connected,won:!!p.won})),
    winners:r.winners,
    log:r.log.slice(-15)
  };
}
function send(r){
  io.to(r.code).emit("room:update",view(r));
  for(const p of r.players)io.to(p.id).emit("hand:update",r.started?p.hand:[]);
}
function log(r,message){
  r.log.push(message);
  if(r.log.length>40)r.log.shift();
}
function activeIndexes(r){return r.players.map((p,i)=>p.won?-1:i).filter(i=>i>=0)}
function nextActive(r,from){for(let step=1;step<=r.players.length;step++){const i=(from+step)%r.players.length;if(!r.players[i].won)return i}return -1}
function allOthersPassed(r){
  const active=activeIndexes(r).filter(i=>r.players[i].id!==r.lastPlayPlayerId);
  return active.every(i=>r.passed.includes(r.players[i].id));
}

io.on("connection",s=>{
  s.on("room:create",({name},cb)=>{
    let code;
    do{code=crypto.randomBytes(3).toString("hex").slice(0,5).toUpperCase()}while(rooms.has(code));
    const r={code,hostId:s.id,players:[{id:s.id,name:String(name||"เจ้าของห้อง").slice(0,20),hand:[],connected:true}],started:false,currentTurn:0,deck:[],topCard:null,topCards:[],topPlayType:null,lastPlayPlayerId:null,passed:[],winners:[],log:[]};
    rooms.set(code,r);s.join(code);log(r,"สร้างห้องแล้ว");send(r);cb({ok:true,code});
  });
  s.on("room:join",({code,name},cb)=>{
    const r=rooms.get(String(code||"").toUpperCase());
    if(!r)return cb({ok:false,error:"ไม่พบห้อง"});
    if(r.started)return cb({ok:false,error:"เกมเริ่มแล้ว"});
    if(r.players.length>=6)return cb({ok:false,error:"ห้องเต็ม"});
    r.players.push({id:s.id,name:String(name||"ผู้เล่น").slice(0,20),hand:[],connected:true});
    s.join(r.code);log(r,String(name||"ผู้เล่น")+" เข้าร่วมห้อง");send(r);cb({ok:true,code:r.code});
  });
  s.on("game:start",(_,cb)=>{
    const r=[...rooms.values()].find(x=>x.hostId===s.id);
    if(!r)return cb({ok:false,error:"เฉพาะเจ้าของห้อง"});
    if(r.players.length<2)return cb({ok:false,error:"ต้องมีอย่างน้อย 2 คน"});
    if(r.started)return cb({ok:false,error:"เกมเริ่มแล้ว"});
    r.deck=deck();
    const opening=r.players.map(p=>({player:p,card:takeOpeningNumber(r.deck)}));
    if(opening.some(x=>!x.card))return cb({ok:false,error:"ไม่พบไพ่ตัวเลขสำหรับจัดลำดับผู้เล่น"});
    opening.forEach(x=>x.player.hand=[x.card]);
    r.players.forEach(p=>p.hand.push(...r.deck.splice(0,13)));
    const symbolRank=new Map(symbols.map((symbol,index)=>[symbol,index]));
    const order=[...opening].sort((a,b)=>
      b.card.rank-a.card.rank ||
      symbolRank.get(b.card.symbol)-symbolRank.get(a.card.symbol)
    );
    r.topCard=takeOpeningNumber(r.deck);
    if(!r.topCard)return cb({ok:false,error:"ไม่พบไพ่ตัวเลขสำหรับเปิดเกม"});
    r.started=true;
    r.currentTurn=r.players.findIndex(p=>p.id===order[0].player.id);
    r.lastPlayPlayerId=order[0].player.id;r.passed=[];r.winners=[];
    log(r,"เริ่มเกม: ผู้เล่นเปิดไพ่จัดลำดับคนละ 1 ใบ และเก็บไว้ในมือ จากนั้นรับเพิ่มอีก 13 ใบ รวม 14 ใบต่อคน");
    order.forEach((x,index)=>log(r,"ลำดับที่ "+(index+1)+": "+x.player.name+" เปิด "+cardLabel(x.card)));
    log(r,"ไพ่เปิดโต๊ะ: "+cardLabel(r.topCard));
    send(r);cb({ok:true});
  });
  s.on("skill:use",({cardId},cb)=>{
    const r=[...rooms.values()].find(x=>x.started&&x.players.some(p=>p.id===s.id));
    if(!r)return cb({ok:false,error:"ยังไม่มีเกม"});
    const i=r.players.findIndex(p=>p.id===s.id);
    if(i!==r.currentTurn)return cb({ok:false,error:"ยังไม่ใช่เทิร์นของคุณ"});
    const p=r.players[i];if(p.won)return cb({ok:false,error:"คุณชนะแล้ว ไม่ต้องเล่นต่อ"});
    const j=p.hand.findIndex(c=>c.id===cardId);
    if(j<0)return cb({ok:false,error:"ไม่พบไพ่สกิล"});
    const card=p.hand[j];
    if(card.type!=="skill")return cb({ok:false,error:"ไพ่ใบนี้ไม่ใช่ไพ่สกิล"});
    if(card.skillId!=="draw-3")return cb({ok:false,error:"สกิลนี้ยังอยู่ระหว่างพัฒนา"});
    p.hand.splice(j,1);
    const drawn=r.deck.splice(0,3);
    p.hand.push(...drawn);
    log(r,p.name+" ใช้ "+card.name+" และจั่ว "+drawn.length+" ใบ (ยังไม่จบเทิร์น)");
    send(r);cb({ok:true,drawn:drawn.length});
  });
  s.on("card:play",({cardId,cardIds},cb)=>{
    const r=[...rooms.values()].find(x=>x.started&&x.players.some(p=>p.id===s.id));
    if(!r)return cb({ok:false,error:"ยังไม่มีเกม"});
    const i=r.players.findIndex(p=>p.id===s.id);
    if(i!==r.currentTurn)return cb({ok:false,error:"ยังไม่ใช่เทิร์นของคุณ"});
    const p=r.players[i];if(p.won)return cb({ok:false,error:"คุณชนะแล้ว ไม่ต้องเล่นต่อ"});
    const ids=Array.isArray(cardIds)&&cardIds.length?cardIds:[cardId];
    if(new Set(ids).size!==ids.length)return cb({ok:false,error:"เลือกไพ่ซ้ำกันไม่ได้"});
    const chosen=ids.map(id=>p.hand.find(c=>c.id===id));
    if(chosen.some(c=>!c))return cb({ok:false,error:"ไม่พบไพ่ที่เลือก"});
    const type=classifyNumberCards(chosen);
    if(!type)return cb({ok:false,error:"ชุดไพ่ไม่ถูกต้อง: ใช้เดี่ยว, คู่, ตอง, เรียง 4/5 (เลขติดกันสัญลักษณ์เดียวกัน) หรือห้าใบเลขเดียวกัน"});
    const chosenIds=new Set(ids);
    p.hand=p.hand.filter(c=>!chosenIds.has(c.id));
    r.topCards=chosen;r.topCard=chosen[0];r.topPlayType=type;
    r.lastPlayPlayerId=p.id;r.passed=[];
    log(r,p.name+" ลงชุด "+type+" จำนวน "+chosen.length+" ใบ");
    if(p.hand.length===0){p.won=true;r.winners.push(p.name);log(r,p.name+" ไพ่หมดมือและได้อันดับผู้ชนะที่ "+r.winners.length)}
    const remaining=activeIndexes(r);
    if(remaining.length<=1){if(remaining.length===1){const last=r.players[remaining[0]];last.won=true;r.winners.push(last.name);log(r,last.name+" ได้อันดับสุดท้าย")}log(r,"เกมจบแล้ว");r.started=false;}
    else r.currentTurn=nextActive(r,i);
    send(r);cb({ok:true,playType:type,count:chosen.length});
  });
  s.on("turn:pass",(_,cb)=>{
    const r=[...rooms.values()].find(x=>x.started&&x.players.some(p=>p.id===s.id));
    if(!r)return cb({ok:false,error:"ยังไม่มีเกม"});
    const i=r.players.findIndex(p=>p.id===s.id);
    if(i!==r.currentTurn)return cb({ok:false,error:"ยังไม่ใช่เทิร์นของคุณ"});
    const p=r.players[i];if(p.won)return cb({ok:false,error:"คุณชนะแล้ว"});
    if(!r.passed.includes(p.id))r.passed.push(p.id);
    log(r,p.name+" ผ่าน");
    if(allOthersPassed(r)){
      const lead=r.players.findIndex(x=>x.id===r.lastPlayPlayerId&&!x.won);
      r.passed=[];
      if(lead>=0){r.currentTurn=lead;log(r,r.players[lead].name+" ได้เปิดชุดใหม่")}
      else r.currentTurn=nextActive(r,i);
    }else r.currentTurn=nextActive(r,i);
    send(r);cb({ok:true});
  });
  s.on("disconnect",()=>{
    for(const r of rooms.values()){
      const p=r.players.find(x=>x.id===s.id);
      if(p){p.connected=false;log(r,p.name+" หลุดการเชื่อมต่อ");send(r)}
    }
  });
});
server.listen(process.env.PORT||3000,"0.0.0.0");
