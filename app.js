const UUID={service:"4fafc201-1fb5-459e-8fcc-c5c9c331914b",status:"beb5483e-36e1-4688-b7f5-ea07361b26a8",config:"cba1d466-344c-4be3-ab3f-189f80dd7518"};
const DEFAULT={
  bleAdvTimeout:120,lightSleepEn:false,alarmTime:30,doorDelay:60,doorWarnRepeatEn:true,doorInt:120,
  lockDelay:0,lockDoorPause:.5,engDelay:1.6,engLoopStartDelay:2.5,engLoopTime:0,debounce:30,
  alarmOn:200,alarmOff:300,beepOn:100,beepOff:120,turnOn:200,turnOff:300,engLoopOn:200,engLoopOff:3000,
  silentLock:false,turnLock:true,turnAlarm:true,turnEng:true,cntLock:1,cntUnlock:2,cntDoorW:2,cntLockD:2,
  rndLockD:3,cntClsEng:3,cntEng1st:1,cntEngSt:3
};
let config={...DEFAULT},status={locked:false,doorOpen:false,engineOn:false,alarmActive:false,silentLock:false};
let device,statusChar,configChar,connected=false;
const enc=new TextEncoder(),dec=new TextDecoder();

const bleRows=[
  {key:"bleAdvTimeout",label:"เวลาโฆษณา BLE",min:0,max:600,step:10,unit:"วินาที"},
  {key:"debounce",label:"Debounce อินพุต",min:10,max:500,step:5,unit:"ms"}
];
const modeRows=[
  {key:"silentLock",label:"โหมดล็อกเงียบ"},
  {key:"turnLock",label:"ไฟเลี้ยวตอนล็อก / ปลดล็อก"},
  {key:"turnAlarm",label:"ไฟเลี้ยวตอนกันขโมยดัง"},
  {key:"turnEng",label:"ไฟเลี้ยวตอนสตาร์ทขณะล็อก"},
  {key:"doorWarnRepeatEn",label:"เตือนซ้ำเมื่อประตูเปิดค้าง"}
];
const timingRows=[
  {key:"alarmTime",label:"เวลาไซเรนดัง",min:3,max:120,step:1,unit:"วิ"},
  {key:"doorDelay",label:"หน่วงเตือนประตู",min:1,max:60,step:1,unit:"วิ"},
  {key:"doorInt",label:"ระยะเตือนซ้ำ",min:1,max:120,step:1,unit:"วิ"},
  {key:"lockDelay",label:"หน่วงเสียงล็อก",min:0,max:5,step:.1,unit:"วิ"},
  {key:"engDelay",label:"หน่วงสตาร์ท",min:0,max:10,step:.1,unit:"วิ"},
  {key:"engLoopTime",label:"เวลาทำงานไฟเลี้ยววน",min:0,max:300,step:5,unit:"วิ"},
  {key:"beepOn",label:"เสียงบี๊บติด",min:20,max:1000,step:10,unit:"ms"},
  {key:"beepOff",label:"เสียงบี๊บดับ",min:20,max:1000,step:10,unit:"ms"}
];

function toast(message,type="info"){
  const box=document.querySelector("#toasts"),el=document.createElement("div");
  const color=type==="success"?"border-emerald-500/50 text-emerald-300":type==="error"?"border-red-500/50 text-red-300":"border-cyan/40 text-cyan";
  el.className=`toast glass ${color} rounded-2xl border px-4 py-3 text-sm shadow-xl`;
  el.textContent=message;box.appendChild(el);setTimeout(()=>el.remove(),3000);
}
function openDrawer(open){
  document.querySelector("#drawer").classList.toggle("-translate-x-full",!open);
  document.querySelector("#backdrop").classList.toggle("pointer-events-none",!open);
  document.querySelector("#backdrop").classList.toggle("opacity-70",open);
  document.querySelector("#backdrop").classList.toggle("opacity-0",!open);
}
function navigate(page){
  document.querySelector("#dashboardPage").classList.toggle("hidden",page!=="dashboard");
  document.querySelector("#settingsPage").classList.toggle("hidden",page!=="settings");
  document.querySelector("#stickyBar").classList.toggle("hidden",page!=="settings");
  openDrawer(false);window.scrollTo({top:0,behavior:"smooth"});
}
function renderSettings(){
  document.querySelector("#bleSettings").innerHTML=`
    ${bleRows.map(r=>rangeRow(r)).join("")}
    <div class="flex items-center justify-between"><div><p class="text-sm">โหมดประหยัดไฟ (Light Sleep)</p></div><input type="checkbox" data-key="lightSleepEn" class="accent-cyan" ${config.lightSleepEn?"checked":""}></div>`;
  document.querySelector("#modeSettings").innerHTML=modeRows.map(r=>`
    <div class="flex items-center justify-between gap-4"><p class="text-sm">${r.label}</p><input type="checkbox" data-key="${r.key}" class="accent-cyan" ${config[r.key]?"checked":""}></div>`).join("");
  document.querySelector("#timingSettings").innerHTML=timingRows.map(r=>rangeRow(r)).join("");
  document.querySelectorAll("[data-key]").forEach(el=>{
    el.addEventListener(el.type==="range"?"input":"change",()=>{
      config[el.dataset.key]=el.type==="checkbox"?el.checked:Number(el.value);
      if(el.type==="range"){
        const number=document.querySelector(`[data-number="${el.dataset.key}"]`);
        if(number)number.textContent=el.value;
      }
      if(el.dataset.key==="silentLock"){status.silentLock=el.checked;document.querySelector("#silentToggle").checked=el.checked;updateDashboard()}
    });
  });
}
function rangeRow(r){
  return `<div><div class="mb-2 flex justify-between gap-3"><p class="text-sm">${r.label}</p><span class="text-xs text-cyan"><b data-number="${r.key}">${config[r.key]}</b> ${r.unit}</span></div><input type="range" data-key="${r.key}" min="${r.min}" max="${r.max}" step="${r.step}" value="${config[r.key]}"></div>`;
}
function syncSettings(){
  document.querySelectorAll("[data-key]").forEach(el=>{
    if(el.type==="checkbox")el.checked=Boolean(config[el.dataset.key]);else el.value=config[el.dataset.key];
  });
  document.querySelectorAll("[data-number]").forEach(el=>el.textContent=config[el.dataset.number]??el.textContent);
  document.querySelector("#silentToggle").checked=Boolean(status.silentLock);
}
function updateDashboard(){
  const {locked,doorOpen,engineOn,alarmActive,silentLock}=status;
  document.querySelector("#heroCard").classList.toggle("alarm-card",alarmActive);
  document.querySelector("#alarmBadge").classList.toggle("hidden",!alarmActive);
  document.querySelector("#heroTitle").textContent=alarmActive?"ตรวจพบการบุกรุก!":locked?"ระบบล็อกป้องกันอยู่":"ระบบปกติ (ปลดล็อก)";
  document.querySelector("#heroTitle").className=`text-xl sm:text-2xl font-bold mt-1 ${alarmActive?"text-red-400":locked?"text-safe":"text-white"}`;
  document.querySelector("#doorLeft").setAttribute("opacity",doorOpen?".85":"0");
  document.querySelector("#doorRight").setAttribute("opacity",doorOpen?".85":"0");
  document.querySelector("#engineGlow").setAttribute("opacity",engineOn?".35":"0");
  document.querySelector("#lockValue").textContent=locked?"ล็อกแล้ว":"ปลดล็อก";
  document.querySelector("#lockValue").className=`mt-5 text-lg font-bold ${locked?"text-safe":"text-white"}`;
  document.querySelector("#lockSub").textContent=locked?"เปิดกันขโมยทำงาน":"พร้อมใช้งาน";
  document.querySelector("#doorValue").textContent=doorOpen?"เปิดอยู่!":"ปิดสนิท";
  document.querySelector("#doorValue").className=`mt-5 text-lg font-bold ${doorOpen?"text-warn":"text-white"}`;
  document.querySelector("#doorSub").textContent=doorOpen?"กรุณาตรวจสอบประตู":"ปลอดภัย";
  document.querySelector("#engineValue").textContent=engineOn?"สตาร์ทอยู่":"ดับเครื่อง";
  document.querySelector("#engineValue").className=`mt-5 text-lg font-bold ${engineOn?"text-cyan":"text-white"}`;
  document.querySelector("#engineSub").textContent=engineOn?"ACC / IG ON":"ACC OFF";
  document.querySelector("#silentValue").textContent=silentLock?"โหมดเงียบ":"ปกติ";
  document.querySelector("#silentValue").className=`mt-5 text-lg font-bold ${silentLock?"text-cyan":"text-white"}`;
  document.querySelector("#silentSub").textContent=silentLock?"ปิดเสียงบี๊บเตือน":"มีเสียงบี๊บเตือน";
  document.querySelector("#lockShackle").setAttribute("d",locked?"M8 14V9A8 8 0 0 1 24 9V14":"M8 14V9A8 8 0 0 1 24 9V7");
}
function bleUI(on){
  connected=on;
  document.querySelector("#bleDot").className=`w-2 h-2 rounded-full ${on?"bg-safe shadow-[0_0_8px_#10b981]":"bg-slate-500"}`;
  document.querySelector("#bleText").textContent=on?"เชื่อมต่อแล้ว":"เชื่อมต่อ BLE";
  document.querySelector("#bleBtn").className=`flex items-center gap-2 rounded-full border px-3 py-2 text-xs ${on?"border-safe/40 bg-safe/15 text-safe":"border-slate-700 bg-slate-800/80 text-slate-300"}`;
}
async function toggleBLE(){
  if(connected&&device?.gatt.connected){device.gatt.disconnect();bleUI(false);toast("ตัดการเชื่อมต่อ BLE แล้ว","info");return}
  if(!navigator.bluetooth){toast("เบราว์เซอร์นี้ไม่รองรับ Web Bluetooth ใช้ Chrome บน Android/Desktop","error");return}
  try{
    toast("กำลังค้นหา SmartAlarm...");
    device=await navigator.bluetooth.requestDevice({filters:[{name:"SmartAlarm"},{services:[UUID.service]}],optionalServices:[UUID.service]});
    device.addEventListener("gattserverdisconnected",()=>{bleUI(false);toast("สัญญาณ BLE ขาดการเชื่อมต่อ","error")});
    const server=await device.gatt.connect(),service=await server.getPrimaryService(UUID.service);
    statusChar=await service.getCharacteristic(UUID.status);configChar=await service.getCharacteristic(UUID.config);
    await statusChar.startNotifications();statusChar.addEventListener("characteristicvaluechanged",e=>parseStatus(dec.decode(e.target.value)));
    await configChar.startNotifications();configChar.addEventListener("characteristicvaluechanged",e=>parseConfig(dec.decode(e.target.value)));
    parseStatus(dec.decode(await statusChar.readValue()));parseConfig(dec.decode(await configChar.readValue()));
    bleUI(true);toast("เชื่อมต่อ SmartAlarm สำเร็จ","success");
  }catch(e){if(e.name!=="NotFoundError")toast("เชื่อมต่อไม่สำเร็จ: "+(e.message||e),"error")}
}
function parseStatus(raw){try{status={...status,...JSON.parse(raw)};updateDashboard()}catch{}}
function parseConfig(raw){try{config={...config,...JSON.parse(raw)};if(typeof config.silentLock==="boolean")status.silentLock=config.silentLock;syncSettings();updateDashboard()}catch{}}
async function writeConfig(payload){
  if(!connected||!configChar)return toast("กรุณาเชื่อมต่อ BLE ก่อนบันทึก","error");
  const bytes=enc.encode(JSON.stringify(payload));
  for(let i=0;i<bytes.length;i+=180){
    const chunk=bytes.slice(i,i+180);
    if(configChar.writeValueWithoutResponse)await configChar.writeValueWithoutResponse(chunk);else await configChar.writeValue(chunk);
  }
  return true;
}

document.addEventListener("DOMContentLoaded",()=>{
  renderSettings();updateDashboard();
  document.querySelector("#menuBtn").onclick=()=>openDrawer(true);
  document.querySelector("#closeMenu").onclick=()=>openDrawer(false);
  document.querySelector("#backdrop").onclick=()=>openDrawer(false);
  document.querySelectorAll(".navBtn").forEach(b=>b.onclick=()=>navigate(b.dataset.page));
  document.querySelector("#bleBtn").onclick=toggleBLE;
  document.querySelector("#drawerBle").onclick=toggleBLE;
  document.querySelector("#silentToggle").onchange=async e=>{
    if(!connected){e.target.checked=!e.target.checked;return toast("กรุณาเชื่อมต่อ BLE ก่อนเปลี่ยนโหมด","error")}
    status.silentLock=e.target.checked;config.silentLock=e.target.checked;syncSettings();updateDashboard();
    await writeConfig({silentLock:e.target.checked});toast(e.target.checked?"เปิดโหมดล็อกเงียบแล้ว":"ปิดโหมดล็อกเงียบแล้ว","success");
  };
  document.querySelector("#saveBtn").onclick=async()=>{if(await writeConfig(config))toast("บันทึกการตั้งค่าลง ESP32-C3 สำเร็จ","success")};
  document.querySelector("#resetBtn").onclick=()=>{document.querySelector("#resetModal").classList.remove("hidden");document.querySelector("#resetModal").classList.add("flex")};
  document.querySelector("#cancelReset").onclick=()=>{document.querySelector("#resetModal").classList.add("hidden");document.querySelector("#resetModal").classList.remove("flex")};
  document.querySelector("#confirmReset").onclick=async()=>{
    document.querySelector("#cancelReset").click();config={...DEFAULT};status.silentLock=false;syncSettings();updateDashboard();
    if(await writeConfig({cmd:"reset"}))toast("รีเซ็ตค่าเริ่มต้นสำเร็จ","success");
  };
  if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
});
