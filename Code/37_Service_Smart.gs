// Optional deterministic decision engine. No external AI calls.
const WH_SMART_SCHEMA = {
  "Profiles": [
    "Operating Mode",
    "Time Zone",
    "Rotation Strategy",
    "Repeat Cooldown Days",
    "Default Experience",
    "Allow Agent Overrides"
  ],
  "Categories": [
    "Allowed Profiles",
    "Allow AI Analysis",
    "Drive Folder ID",
    "Display Name"
  ],
  "Experiences": [
    "Experience ID",
    "Enabled",
    "Category IDs",
    "Rotation Strategy",
    "Repeat Cooldown Days"
  ],
  "ContextRules": [
    "Rule ID",
    "Enabled",
    "Profile ID",
    "Weekdays",
    "Start Time",
    "End Time",
    "Start Date",
    "End Date",
    "Experience ID",
    "Category ID",
    "Priority"
  ],
  "Overrides": [
    "Override ID",
    "Enabled",
    "Profile ID",
    "Action",
    "Target ID",
    "Start At",
    "Expires At",
    "Priority",
    "Source",
    "Created At",
    "Cancel ID"
  ],
  "SpecialDates": [
    "Event ID",
    "Enabled",
    "Profile ID",
    "Date",
    "Repeat Annually",
    "Experience ID",
    "Category ID",
    "Priority"
  ],
  "SelectionHistory": [
    "Timestamp",
    "Profile ID",
    "File ID",
    "Category ID",
    "Reason",
    "Status"
  ]
};
const WH_SMART_FLAGS = [
  [
    "SMART_ROTATION_ENABLED",
    "FALSE",
    "BOOLEAN",
    "Enable smart profile selection."
  ],
  [
    "CONTEXT_RULES_ENABLED",
    "FALSE",
    "BOOLEAN",
    "Enable contextual rules."
  ],
  [
    "TEMPORARY_OVERRIDES_ENABLED",
    "FALSE",
    "BOOLEAN",
    "Enable profile overrides."
  ],
  [
    "SPECIAL_DATES_ENABLED",
    "FALSE",
    "BOOLEAN",
    "Enable configured occasions."
  ],
  [
    "SELECTION_HISTORY_ENABLED",
    "FALSE",
    "BOOLEAN",
    "Record smart selections, not device application."
  ],
  [
    "AGENT_CONFIG_WRITE_ENABLED",
    "FALSE",
    "BOOLEAN",
    "Allow scoped agent override mutations."
  ],
  [
    "LEGACY_AUTH_REQUIRED",
    "FALSE",
    "BOOLEAN",
    "Require legacy API token; migrate Shortcut before enabling."
  ],
  [
    "DEFAULT_TIMEZONE",
    "Asia/Kolkata",
    "STRING",
    "Default profile timezone."
  ],
  [
    "DEFAULT_REPEAT_COOLDOWN_DAYS",
    "30",
    "NUMBER",
    "Repeat cooldown for smart shuffle."
  ],
  [
    "MAX_OVERRIDE_DURATION_DAYS",
    "30",
    "NUMBER",
    "Maximum agent override duration."
  ],
  [
    "SMART_HISTORY_LIMIT",
    "50",
    "NUMBER",
    "Bounded recent asset count in profile state."
  ],
  [
    "AI_CATEGORY_CONSENT_REQUIRED",
    "FALSE",
    "BOOLEAN",
    "Require explicit category consent; explicit FALSE always blocks."
  ]
];

function whBool(v){return v===true||String(v).trim().toUpperCase()==="TRUE";}

function whList(v){return String(v||"").split(",").map(x=>x.trim()).filter(Boolean);}

function whText(v){return String(v==null?"":v).trim();}

function whNumber(v,fallback,min,max){if(v===""||v==null)return fallback;const n=Number(v);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;}

function whAllowed(row,profile){const p=whList(row["Allowed Profiles"]);return !p.length||p.includes(profile)||p.includes("ALL");}

function whCivilDate(v){const s=whText(v);if(!/^\d{4}-\d\d-\d\d$/.test(s))return "";const ms=Date.parse(s+"T00:00:00Z");return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s?s:"";}

function whNormalizeCell(key,value,zone){if(!(value instanceof Date))return value;if(!Number.isFinite(value.getTime()))return "";if(["Start Time","End Time"].includes(key))return Utilities.formatDate(value,zone,"HH:mm");if(["Start Date","End Date","Date"].includes(key))return Utilities.formatDate(value,zone,"yyyy-MM-dd");return value;}

function whTime(v){if(v instanceof Date)return null;const m=whText(v).match(/^([01]\d|2[0-3]):([0-5]\d)$/);return m?Number(m[1])*60+Number(m[2]):null;}

function whRuleMatches(row,ctx){if(!whBool(row.Enabled)||!["ALL",ctx.profile].includes(whText(row["Profile ID"])))return false;const days=whList(row.Weekdays);const start=whTime(row["Start Time"]),end=whTime(row["End Time"]);if((whText(row["Start Time"])&&start===null)||(whText(row["End Time"])&&end===null))return false;const overnight=start!==null&&end!==null&&start>end;const afterMidnight=overnight&&ctx.minute<end;const day=afterMidnight?ctx.previousDay:ctx.day;const date=afterMidnight?ctx.previousDate:ctx.date;if(days.length&&!days.includes(day))return false;const sd=whCivilDate(row["Start Date"]),ed=whCivilDate(row["End Date"]);if((whText(row["Start Date"])&&!sd)||(whText(row["End Date"])&&!ed)||(sd&&ed&&sd>ed))return false;if(sd&&date<sd)return false;if(ed&&date>ed)return false;if(overnight)return ctx.minute>=start||ctx.minute<end;return (start===null||ctx.minute>=start)&&(end===null||ctx.minute<end);}

function whInstant(v){if(v instanceof Date)return v.getTime();const s=whText(v);return /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(s)?Date.parse(s):NaN;}

function whRank(rows,id){return rows.slice().sort((a,b)=>whNumber(b.Priority,0,-10000,10000)-whNumber(a.Priority,0,-10000,10000)||whText(a[id]).localeCompare(whText(b[id])));}

function whActiveOverrides(rows,profile,now){const own=rows.filter(x=>whText(x["Profile ID"])===profile&&whBool(x.Enabled));const cancelled=new Set(own.filter(x=>x.Action==="CANCEL").map(x=>whText(x["Cancel ID"])));return whRank(own.filter(x=>["SET_CATEGORY","SET_EXPERIENCE","PAUSE_ROTATION","PIN_WALLPAPER"].includes(x.Action)&&!cancelled.has(whText(x["Override ID"]))&&Number.isFinite(whInstant(x["Start At"]))&&whInstant(x["Start At"])<=now&&(!whText(x["Expires At"])||(Number.isFinite(whInstant(x["Expires At"]))&&now<whInstant(x["Expires At"])))),"Override ID");}

function whPick(assets,lastId,recent,strategy,cooldown,now,random){if(!assets.length)throw Error("No eligible wallpapers.");const index=assets.findIndex(a=>a.id===lastId);if(strategy!=="SHUFFLE_NO_REPEAT")return assets[(index+1)%assets.length];const recentMap=new Map(recent.map(x=>[x.id,x.at]));const cutoff=now-cooldown*86400000;let pool=assets.filter(a=>a.id!==lastId&&(!recentMap.has(a.id)||recentMap.get(a.id)<cutoff));if(!pool.length){pool=assets.filter(a=>a.id!==lastId).sort((a,b)=>(recentMap.get(a.id)||0)-(recentMap.get(b.id)||0));return pool[0]||assets[0];}return pool[Math.min(pool.length-1,Math.floor(random()*pool.length))];}

function whEventMatches(row,ctx){if(!whBool(row.Enabled)||!["ALL",ctx.profile].includes(whText(row["Profile ID"])))return false;const d=whCivilDate(row.Date);if(!d)return false;return whBool(row["Repeat Annually"])?d.slice(5)===ctx.date.slice(5):d===ctx.date;}

function whAgentFields(p,now,maxDays){const action=whText(p.overrideAction),target=whText(p.targetId),id=whText(p.requestId);if(!/^[A-Za-z0-9_-]{8,80}$/.test(id))throw Error("A stable requestId (8-80 safe characters) is required.");if(!["SET_CATEGORY","SET_EXPERIENCE","PAUSE_ROTATION","PIN_WALLPAPER","CANCEL"].includes(action))throw Error("Unsupported override action.");if(action!=="PAUSE_ROTATION"&&!/^[A-Za-z0-9_-]{1,150}$/.test(target))throw Error("Invalid target ID.");if(action==="PAUSE_ROTATION"&&target)throw Error("Pause must not have a target.");if(action==="CANCEL")return {id,action,target,start:"",end:""};const start=p.startAt?whInstant(p.startAt):now,end=whInstant(p.expiresAt);if(!Number.isFinite(start)||!Number.isFinite(end)||end<=Math.max(start,now)||start<now-300000||end>now+maxDays*86400000)throw Error("Invalid override interval or duration.");return {id,action,target,start:new Date(start).toISOString(),end:new Date(end).toISOString()};}

class WallpaperSmart {
  static rows(name, required) {
    const ss=SettingsRepository.getSpreadsheet(),sheet=ss.getSheetByName(name);
    if(!sheet){if(required)throw Error("Missing sheet: "+name);return [];}
    const values=sheet.getDataRange().getValues(), headers=values.shift().map(whText);
    const expected=WH_SMART_SCHEMA[name]||[];
    if(expected.some(h=>!headers.includes(h))){if(required)throw Error("Incomplete schema: "+name);return [];}
    if(new Set(headers).size!==headers.length)throw Error("Duplicate headers: "+name);
    const zone=ss.getSpreadsheetTimeZone();
    const result=values.filter(r=>r.some(v=>whText(v))).map(r=>{const row=Object.create(null);headers.forEach((h,i)=>{if(h)row[h]=whNormalizeCell(h,r[i],zone);});return row;});
    const id=expected[0];
    if(id && ["Experiences","ContextRules","Overrides","SpecialDates"].includes(name)){const ids=result.map(row=>whText(row[id]));if(ids.some(v=>!v)||new Set(ids).size!==ids.length)throw Error("Blank or duplicate IDs: "+name);}
    return result;
  }
  static categoryRows() {
    const sheet=SettingsRepository.getCategoriesSheet();
    if(!sheet)throw Error("Missing Categories sheet.");
    const vals=sheet.getDataRange().getValues(), h=vals.shift().map(whText);
    if(!h.includes("Category ID")||!h.includes("Enabled")||new Set(h).size!==h.length)throw Error("Invalid Categories headers.");
    const result=vals.filter(r=>whText(r[h.indexOf("Category ID")])).map(r=>Object.fromEntries(h.map((key,i)=>[key,r[i]])));
    const ids=result.map(r=>whText(r["Category ID"]));if(new Set(ids).size!==ids.length)throw Error("Duplicate category IDs.");
    return result;
  }
  static categoryAllowed(categoryId,profileId,rows) {
    const matches=(rows||this.categoryRows()).filter(r=>whText(r["Category ID"])===categoryId);
    return matches.length===1&&whBool(matches[0].Enabled)&&whAllowed(matches[0],profileId);
  }
  static aiAllowed(categoryId,config) {
    const matches=this.categoryRows().filter(r=>whText(r["Category ID"])===categoryId);
    if(matches.length!==1||!whBool(matches[0].Enabled))return false;
    const value=matches[0]["Allow AI Analysis"];
    if(value===false||whText(value).toUpperCase()==="FALSE")return false;
    // Legacy consent remains compatible until strict category opt-in is enabled.
    return config.AI_CATEGORY_CONSENT_REQUIRED!==true||whBool(value);
  }
  static context(profileId,profile,config,now) {
    const zone=whText(profile["Time Zone"])||config.DEFAULT_TIMEZONE||Session.getScriptTimeZone();
    const d=new Date(now), date=Utilities.formatDate(d,zone,"yyyy-MM-dd");
    const previousDate=new Date(Date.parse(date+"T00:00:00Z")-86400000).toISOString().slice(0,10);
    const names=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
    return {profile:profileId,date,previousDate,day:names[new Date(date+"T00:00:00Z").getUTCDay()],previousDay:names[new Date(previousDate+"T00:00:00Z").getUTCDay()],minute:whTime(Utilities.formatDate(d,zone,"HH:mm"))};
  }
  static experience(id) {
    const rows=this.rows("Experiences",false).filter(x=>whText(x["Experience ID"])===id&&whBool(x.Enabled));
    return rows.length===1?rows[0]:null;
  }
  static resolve(profileId,profile,requested,config,now) {
    const ctx=this.context(profileId,profile,config,now), categories=this.categoryRows();
    const eligible=id=>this.categoryAllowed(id,profileId,categories)?CategoryResolver.tryCategory(id,profileId):null;
    const from=(categoryId,experienceId,reason)=>{
      const e=experienceId?this.experience(experienceId):null;
      const ids=categoryId?[categoryId]:e?whList(e["Category IDs"]):[];
      const available=ids.map(eligible).filter(Boolean);
      if(!available.length)return null;
      // Stable ordering, rotate through available categories using the last selected category.
      const prior=StateRepository.load(profileId).activeCategoryId;
      const index=available.findIndex(c=>c.id===prior);
      return {category:available[(index+1)%available.length],experience:e,reason};
    };
    if(requested){const d=from(requested,"","MANUAL_CATEGORY");if(!d)throw Error("Requested category unavailable.");return d;}
    if(config.TEMPORARY_OVERRIDES_ENABLED===true){
      for(const o of whActiveOverrides(this.rows("Overrides",false),profileId,now)){
        if(o.Action==="PAUSE_ROTATION")return {skip:true,reason:"PAUSED"};
        if(o.Action==="PIN_WALLPAPER"){
          // Restrict search to authorized enabled categories.
          for(const c of DriveRepository.getCategories()){
            if(!this.categoryAllowed(c.id,profileId,categories))continue;
            const asset=DriveRepository.getWallpaperAssets(c).find(a=>a.id===whText(o["Target ID"]));
            if(asset)return {category:c,pinned:asset,reason:"OVERRIDE:"+o["Override ID"]};
          }
        }
        const d=from(o.Action==="SET_CATEGORY"?whText(o["Target ID"]):"",o.Action==="SET_EXPERIENCE"?whText(o["Target ID"]):"","OVERRIDE:"+o["Override ID"]);
        if(d)return d;
      }
    }
    if(config.SPECIAL_DATES_ENABLED===true)for(const o of whRank(this.rows("SpecialDates",false).filter(x=>whEventMatches(x,ctx)),"Event ID")){const d=from(whText(o["Category ID"]),whText(o["Experience ID"]),"EVENT:"+o["Event ID"]);if(d)return d;}
    if(config.CONTEXT_RULES_ENABLED===true)for(const o of whRank(this.rows("ContextRules",false).filter(x=>whRuleMatches(x,ctx)),"Rule ID")){const d=from(whText(o["Category ID"]),whText(o["Experience ID"]),"RULE:"+o["Rule ID"]);if(d)return d;}
    const day=whText(profile[ctx.day]);
    if(day.toUpperCase()==="OFF")return {skip:true,reason:"SCHEDULE_OFF"};
    if(day&&day.toUpperCase()!=="DEFAULT"){const d=from(day,"","WEEKDAY");if(d)return d;}
    const d=from("",whText(profile["Default Experience"]),"DEFAULT_EXPERIENCE")||from(whText(profile["Default Category"]),"","DEFAULT_CATEGORY");
    if(d)return d;
    const fallback=CategoryResolver.findFirstAvailableCategory(profileId);
    if(!fallback)throw Error("No eligible wallpapers.");
    return {category:fallback,reason:"FALLBACK"};
  }
  static next(profileId,profile,requested,config) {
    const now=Date.now(),lock=LockService.getScriptLock();
    if(!lock.tryLock(5000))throw Error("Wallpaper selection busy; retry.");
    let asset,decision;
    try {
      decision=this.resolve(profileId,profile,requested,config,now);
      if(decision.skip)return {skip:true,reason:decision.reason};
      const state=StateRepository.load(profileId),c=decision.category;
      const recent=Array.isArray(state.recent)?state.recent:[];
      const e=decision.experience||{};
      const strategy=whText(e["Rotation Strategy"])||whText(profile["Rotation Strategy"])||"SEQUENTIAL";
      const cooldown=whNumber(e["Repeat Cooldown Days"],whNumber(profile["Repeat Cooldown Days"],whNumber(config.DEFAULT_REPEAT_COOLDOWN_DAYS,30,0,365),0,365),0,365);
      asset=decision.pinned||whPick(DriveRepository.getWallpaperAssets(c),state.lastPlayed[c.id],recent,strategy,cooldown,now,Math.random);
      state.lastPlayed[c.id]=asset.id;state.activeCategoryId=c.id;
      const limit=whNumber(config.SMART_HISTORY_LIMIT,50,1,75);
      state.recent=recent.filter(x=>x.id!==asset.id).concat([{id:asset.id,at:now}]).slice(-limit);
      StateRepository.save(profileId,state);
    } finally {lock.releaseLock();}
    if(config.SELECTION_HISTORY_ENABLED===true){
      try {const sheet=SettingsRepository.getSpreadsheet().getSheetByName("SelectionHistory");if(sheet){const h=sheet.getRange(1,1,1,WH_SMART_SCHEMA.SelectionHistory.length).getValues()[0];if(h.join("|")===WH_SMART_SCHEMA.SelectionHistory.join("|"))sheet.appendRow([new Date(now),profileId,asset.id,asset.categoryId,decision.reason,"SELECTED"]);}}catch(e){console.warn("Selection history unavailable");}
    }
    return asset;
  }
  static authorizeOverride(payload,config){
    if(config.AGENT_API_ENABLED!==true||config.AGENT_WRITE_ENABLED!==true||config.AGENT_CONFIG_WRITE_ENABLED!==true||config.SMART_ROTATION_ENABLED!==true||config.TEMPORARY_OVERRIDES_ENABLED!==true)throw Error("Agent overrides disabled.");
    const profileId=whText(payload.profileId);
    if(!/^[A-Za-z0-9_-]{1,100}$/.test(profileId))throw Error("Invalid profile ID.");
    const profile=SettingsRepository.getProfile(profileId);
    if(!whBool(profile["Allow Agent Overrides"])||!["SMART","AI_ENHANCED"].includes(whText(profile["Operating Mode"])))throw Error("Profile has not enabled agent overrides.");
    const token=PropertiesService.getScriptProperties().getProperty("WH_PROFILE_AGENT_TOKEN_"+profileId);
    if(!token||String(payload.profileToken||"")!==token)throw Error("Unauthorized profile.");
    return profileId;
  }
  static agentOverride(payload){
    const config=SettingsRepository.getSystemConfig(true),profileId=this.authorizeOverride(payload,config);
    const now=Date.now(),max=whNumber(config.MAX_OVERRIDE_DURATION_DAYS,30,1,90);
    const req=whAgentFields(payload,now,max);
    const lock=LockService.getScriptLock();if(!lock.tryLock(5000))throw Error("Override busy; retry.");
    try{
      const rows=this.rows("Overrides",true),existing=rows.find(o=>whText(o["Override ID"])===req.id);
      if(existing){
        if(existing["Profile ID"]!==profileId||existing.Action!==req.action||whText(existing["Target ID"])!==(req.action==="CANCEL"?"":req.target)||whText(existing["Cancel ID"])!==(req.action==="CANCEL"?req.target:"")||(req.action!=="CANCEL"&&(whInstant(existing["Expires At"])!==whInstant(req.end)||(payload.startAt&&whInstant(existing["Start At"])!==whInstant(req.start)))))throw Error("requestId already used with different data.");
        return {saved:true,duplicate:true,overrideId:req.id};
      }
      if(req.action==="CANCEL"&&!rows.some(o=>o["Profile ID"]===profileId&&o["Override ID"]===req.target&&o.Action!=="CANCEL"))throw Error("Unknown override for profile.");
      if(req.action==="SET_CATEGORY"&&!CategoryResolver.tryCategory(req.target,profileId))throw Error("Category unavailable.");
      if(req.action==="SET_EXPERIENCE"){const e=this.experience(req.target);if(!e||!whList(e["Category IDs"]).some(id=>CategoryResolver.tryCategory(id,profileId)))throw Error("Experience unavailable.");}
      if(req.action==="PIN_WALLPAPER"&&!DriveRepository.getCategories().some(c=>this.categoryAllowed(c.id,profileId)&&DriveRepository.getWallpaperAssets(c).some(a=>a.id===req.target)))throw Error("Wallpaper unavailable.");
      if(payload.confirmed!==true)return {requiresConfirmation:true,profileId,override:req};
      const sheet=SettingsRepository.getSpreadsheet().getSheetByName("Overrides"),h=sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0].map(whText);
      const record={"Override ID":req.id,Enabled:true,"Profile ID":profileId,Action:req.action,"Target ID":req.action==="CANCEL"?"":req.target,"Start At":req.start,"Expires At":req.end,Priority:0,Source:"AGENT","Created At":new Date(now),"Cancel ID":req.action==="CANCEL"?req.target:""};
      sheet.appendRow(h.map(k=>record[k]===undefined?"":record[k]));
      return {saved:true,overrideId:req.id,profileId,action:req.action};
    } finally {lock.releaseLock();}
  }
}

// Editor-only migration. Never run implicitly during a wallpaper request.
function WALLPAPERHUB_MIGRATE_SMART_CONFIG(){
  const lock=LockService.getScriptLock();if(!lock.tryLock(5000))throw Error("Configuration busy.");
  try{
    const ss=SettingsRepository.getSpreadsheet();
    const plans=[];
    Object.keys(WH_SMART_SCHEMA).forEach(name=>{
      const sheet=ss.getSheetByName(name);
      const headers=sheet&&sheet.getLastColumn()?sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0].map(whText):[];
      if(["Profiles","Categories"].includes(name)&&(!sheet||!headers.includes(name==="Profiles"?"Profile":"Category ID")||!headers.includes("Enabled")))throw Error("Existing base schema invalid: "+name);
      if(new Set(headers).size!==headers.length||headers.some(h=>!h))throw Error("Blank or duplicate headers: "+name);
      if(name==="SelectionHistory"&&headers.length&&headers.join("|")!==WH_SMART_SCHEMA[name].join("|"))throw Error("SelectionHistory schema mismatch.");
      plans.push({name,sheet,headers,missing:WH_SMART_SCHEMA[name].filter(h=>!headers.includes(h))});
    });
    const sys=ss.getSheetByName("SystemConfig");
    if(sys&&sys.getLastRow()&&sys.getRange(1,1,1,4).getValues()[0].join("|")!==AI_SYSTEM_CONFIG_HEADERS.join("|"))throw Error("SystemConfig schema mismatch.");
    if(sys&&sys.getLastRow()>1){const keys=sys.getRange(2,1,sys.getLastRow()-1,1).getValues().flat().map(whText).filter(Boolean);if(new Set(keys).size!==keys.length)throw Error("Duplicate SystemConfig keys.");}
    plans.forEach(p=>{const sh=p.sheet||ss.insertSheet(p.name);if(p.missing.length){const start=p.headers.length+1,needed=start+p.missing.length-1;if(sh.getMaxColumns()<needed)sh.insertColumnsAfter(sh.getMaxColumns(),needed-sh.getMaxColumns());sh.getRange(1,start,1,p.missing.length).setValues([p.missing]);}if(!p.headers.length)sh.setFrozenRows(1); if(p.missing.length){p.missing.forEach((h,i)=>{if(["Start Time","End Time","Start Date","End Date","Date","Start At","Expires At"].includes(h)&&sh.getMaxRows()>1)sh.getRange(2,p.headers.length+i+1,sh.getMaxRows()-1,1).setNumberFormat("@");});}});
    const configSheet=AIRepository.ensureSheet("SystemConfig",AI_SYSTEM_CONFIG_HEADERS);
    const existing=new Set(configSheet.getLastRow()>1?configSheet.getRange(2,1,configSheet.getLastRow()-1,1).getValues().flat().map(whText):[]);
    const missing=WallpaperAIService.getDefaultConfigRows().filter(r=>!existing.has(r[0]));
    if(missing.length)configSheet.getRange(configSheet.getLastRow()+1,1,missing.length,4).setValues(missing);
    SettingsRepository.clearSystemConfigCache();
    return {success:true,addedColumns:plans.map(p=>({sheet:p.name,columns:p.missing})),addedConfigKeys:missing.map(r=>r[0])};
  }finally{lock.releaseLock();}
}


/** Editor-only, read-only workbook audit. No image reads, provider calls or row changes. */
function WALLPAPERHUB_VALIDATE_CONFIG(){
  const ss=SettingsRepository.getSpreadsheet(),issues=[];
  const issue=(severity,location,message)=>issues.push({severity,location,message});
  const table=(name,required)=>{
    const sh=ss.getSheetByName(name);
    if(!sh){issue("ERROR",name,"Missing required sheet.");return [];}
    const v=sh.getDataRange().getValues(),h=v.shift().map(whText);
    if(required.some(k=>!h.includes(k))||new Set(h).size!==h.length){issue("ERROR",name,"Missing or duplicate headers.");return [];}
    return v.map((r,i)=>({row:i+2,data:Object.fromEntries(h.map((k,j)=>[k,r[j]]))})).filter(x=>Object.values(x.data).some(whText));
  };
  const profiles=table("Profiles",["Profile","Enabled","Default Category","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].concat(WH_SMART_SCHEMA.Profiles));
  const cats=table("Categories",["Category ID","Enabled"].concat(WH_SMART_SCHEMA.Categories));
  const config=table("SystemConfig",AI_SYSTEM_CONFIG_HEADERS);
  const tables={};
  ["Experiences","ContextRules","Overrides","SpecialDates","SelectionHistory"].forEach(n=>{tables[n]=table(n,WH_SMART_SCHEMA[n]);});
  const index=(entries,key,name)=>{const m=new Map();entries.forEach(({row,data})=>{const id=whText(data[key]);if(!id||m.has(id))issue("ERROR",name+"!"+row,"Missing or duplicate "+key);else m.set(id,data);});return m;};
  const p=index(profiles,"Profile","Profiles"),c=index(cats,"Category ID","Categories"),k=index(config,"Key","SystemConfig"),e=index(tables.Experiences,"Experience ID","Experiences");
  ["ContextRules","Overrides","SpecialDates"].forEach(n=>index(tables[n],WH_SMART_SCHEMA[n][0],n));
  WallpaperAIService.getDefaultConfigRows().forEach(r=>{if(!k.has(r[0]))issue("WARNING","SystemConfig","Missing explicit setting "+r[0]+"; runtime default applies.");});
  try{SettingsRepository.getSystemConfig(true);}catch(err){issue("ERROR","SystemConfig",String(err.message||err));}
  const checkCategory=(id,loc,profile,enabled)=>{if(!id)return;if(!c.has(id)){issue("ERROR",loc,"Unknown category "+id);return;}if(enabled&&(!whBool(c.get(id).Enabled)||(profile&&!whAllowed(c.get(id),profile))))issue("WARNING",loc,"Category disabled or unavailable for profile: "+id);};
  profiles.forEach(({row,data})=>{const id=whText(data.Profile);["Default Category","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].forEach(h=>{const v=whText(data[h]);if(v&&!["OFF","DEFAULT"].includes(v.toUpperCase()))checkCategory(v,"Profiles!"+row+" "+h,id,whBool(data.Enabled));});const ex=whText(data["Default Experience"]);if(ex&&!e.has(ex))issue("ERROR","Profiles!"+row,"Unknown default experience: "+ex);});
  cats.forEach(({row,data})=>{whList(data["Allowed Profiles"]).filter(id=>id!=="ALL").forEach(id=>{if(!p.has(id))issue("ERROR","Categories!"+row,"Unknown allowed profile: "+id);});});
  tables.Experiences.forEach(({row,data})=>whList(data["Category IDs"]).forEach(id=>checkCategory(id,"Experiences!"+row,"",whBool(data.Enabled))));
  ["ContextRules","SpecialDates"].forEach(n=>tables[n].forEach(({row,data})=>{const profile=whText(data["Profile ID"]),cat=whText(data["Category ID"]),ex=whText(data["Experience ID"]);if(profile!=="ALL"&&!p.has(profile))issue("ERROR",n+"!"+row,"Unknown profile.");if(Boolean(cat)===Boolean(ex))issue("ERROR",n+"!"+row,"Specify exactly one category or experience.");if(ex&&!e.has(ex))issue("ERROR",n+"!"+row,"Unknown experience.");checkCategory(cat,n+"!"+row,profile==="ALL"?"":profile,whBool(data.Enabled));}));
  [CONFIGURATION.ai.jobQueueSheetName,CONFIGURATION.ai.assetCatalogSheetName,CONFIGURATION.ai.feedbackSheetName,CONFIGURATION.ai.peopleSheetName].forEach(n=>{if(!ss.getSheetByName(n))issue("WARNING",n,"Optional AI sheet absent; initialize before enabling AI.");});
  return {success:!issues.some(x=>x.severity==="ERROR"),profileCount:p.size,categoryCount:c.size,issues};
}
