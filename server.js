const express=require("express"),http=require("http"),{Server}=require("socket.io"),crypto=require("crypto");
const app=express(),server=http.createServer(app),io=new Server(server);app.use(express.static("public"));
const rooms=new Map(),symbols="ABCDEFGHIJKLM".split("");
function deck(){let a=[];for(const s of symbols)for(let n=1;n<=12;n++)a.push({id:crypto.randomUUID(),symbol:s,rank:n});return a.sort(()=>Math.random()-.5)}
function view(r){return{code:r.code,hostId:r.hostId,started:r.started,currentTurn:r.currentTurn,topCard:r.topCard,players:r.players.map(p=>({id:p.id,name:p.name,handCount:p.hand.length,connected:p.connected})),log:r.log.slice(-15)}}
function send(r){io.to(r.code).emit("room:update",view(r));for(const p of r.players)io.to(p.id).emit("hand:update",r.started?p.hand:[])}
function log(r,s){r.log.push(s);if(r.log.length>40)r.log.shift()}
function next(r){r.currentTurn=(r.currentTurn+1)%r.players.length}
io.on("connection",s=>{
 s.on("room:create",({name},cb)=>{let code;do{code=Math.random().toString(36).slice(2,7).toUpperCase()}while(rooms.has(code));let r={code,hostId:s.id,players:[{id:s.id,name:String(name||"เจ้าของห้อง").slice(0,20),hand:[],connected:true}],started:false,currentTurn:0,deck:[],topCard:null,log:[]};rooms.set(code,r);s.join(code);log(r,"สร้างห้องแล้ว");send(r);cb({ok:true,code})});
 s.on("room:join",({code,name},cb)=>{let r=rooms.get(String(code||"").toUpperCase());if(!r)return cb({ok:false,error:"ไม่พบห้อง"});if(r.started)return cb({ok:false,error:"เกมเริ่มแล้ว"});if(r.players.length>=6)return cb({ok:false,error:"ห้องเต็ม"});r.players.push({id:s.id,name:String(name||"ผู้เล่น").slice(0,20),hand:[],connected:true});s.join(r.code);log(r,name+" เข้าร่วมห้อง");send(r);cb({ok:true,code:r.code})});
 s.on("game:start",(_,cb)=>{let r=[...rooms.values()].find(x=>x.hostId===s.id);if(!r)return cb({ok:false,error:"เฉพาะเจ้าของห้อง"});if(r.players.length<2)return cb({ok:false,error:"ต้องมีอย่างน้อย 2 คน"});if(r.started)return cb({ok:false,error:"เกมเริ่มแล้ว"});r.deck=deck();r.players.forEach(p=>p.hand=r.deck.splice(0,7));r.topCard=r.deck.pop();r.started=true;r.currentTurn=0;log(r,"เริ่มเกมและแจกไพ่แล้ว");send(r);cb({ok:true})});
 s.on("card:play",({cardId},cb)=>{let r=[...rooms.values()].find(x=>x.started&&x.players.some(p=>p.id===s.id));if(!r)return cb({ok:false,error:"ยังไม่มีเกม"});let i=r.players.findIndex(p=>p.id===s.id);if(i!==r.currentTurn)return cb({ok:false,error:"ยังไม่ใช่เทิร์นของคุณ"});let p=r.players[i],j=p.hand.findIndex(c=>c.id===cardId);if(j<0)return cb({ok:false,error:"ไม่พบไพ่"});r.topCard=p.hand.splice(j,1)[0];log(r,p.name+" ลง "+r.topCard.symbol+"-"+r.topCard.rank);next(r);send(r);cb({ok:true})});
 s.on("turn:pass",(_,cb)=>{let r=[...rooms.values()].find(x=>x.started&&x.players.some(p=>p.id===s.id));if(!r)return cb({ok:false,error:"ยังไม่มีเกม"});let i=r.players.findIndex(p=>p.id===s.id);if(i!==r.currentTurn)return cb({ok:false,error:"ยังไม่ใช่เทิร์นของคุณ"});log(r,r.players[i].name+" ผ่าน");next(r);send(r);cb({ok:true})});
 s.on("disconnect",()=>{for(const r of rooms.values()){let p=r.players.find(x=>x.id===s.id);if(p){p.connected=false;log(r,p.name+" หลุดการเชื่อมต่อ");send(r)}}});
});
server.listen(process.env.PORT||3000,"0.0.0.0");
