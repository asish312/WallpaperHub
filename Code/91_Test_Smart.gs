function testWallpaperSmartRules(){
 const assert=(v,m)=>{if(!v)throw Error(m);};
 const now=Date.parse("2026-12-13T00:00:00Z");
 const ctx={profile:"a",day:"Sunday",previousDay:"Saturday",date:"2026-12-13",previousDate:"2026-12-12",minute:30};
 assert(whRuleMatches({Enabled:true,"Profile ID":"a",Weekdays:"Saturday","Start Time":"22:00","End Time":"02:00"},ctx),"overnight previous weekday");
 assert(!whRuleMatches({Enabled:true,"Profile ID":"b"},ctx),"profile isolation");
 assert(!whRuleMatches({Enabled:true,"Profile ID":"a","Start Time":"invalid"},ctx),"invalid time rejected");
 assert(!whAllowed({"Allowed Profiles":"b"},"a"),"category restriction");
 const row={"Override ID":"r",Enabled:true,"Profile ID":"a",Action:"SET_CATEGORY","Start At":"2026-12-12T00:00:00Z","Expires At":"2026-12-14T00:00:00Z"};
 assert(whActiveOverrides([row],"a",now).length===1,"active override");
 assert(whActiveOverrides([row],"b",now).length===0,"override profile isolation");
 assert(whActiveOverrides([row],"a",Date.parse(row["Expires At"])).length===0,"expiry exclusive");
 assert(whActiveOverrides([row,{Enabled:true,"Profile ID":"a",Action:"CANCEL","Cancel ID":"r"}],"a",now).length===0,"cancel");
 assert(whActiveOverrides([row,{Enabled:true,"Profile ID":"b",Action:"CANCEL","Cancel ID":"r"}],"a",now).length===1,"cross-profile cancel ignored");
 const assets=[{id:"a"},{id:"b"},{id:"c"}];assert(whPick(assets,"a",[],"SEQUENTIAL",30,now,()=>0).id==="b","legacy order");
 assert(whPick(assets,"a",[{id:"b",at:now}],"SHUFFLE_NO_REPEAT",30,now,()=>0).id==="c","cooldown");
 assert(whPick([{id:"a"}],"a",[],"SHUFFLE_NO_REPEAT",30,now,()=>0).id==="a","single asset fallback");
 assert(whEventMatches({Enabled:true,"Profile ID":"ALL",Date:"2020-12-13","Repeat Annually":true},ctx),"annual event");
 assert(whAgentFields({requestId:"request_123",overrideAction:"PAUSE_ROTATION",expiresAt:"2026-12-14T00:00:00Z"},now,30).action==="PAUSE_ROTATION","pause validation");
 let rejected=false;try{whAgentFields({requestId:"request_123",overrideAction:"SET_CATEGORY",targetId:"=formula",expiresAt:"2026-12-14T00:00:00Z"},now,30);}catch(e){rejected=true;}assert(rejected,"formula injection target");
 assert(whCivilDate("2026-02-30")==="","invalid calendar date");
 assert(whCivilDate("2028-02-29")==="2028-02-29","valid leap date");
 assert(!whRuleMatches({Enabled:true,"Profile ID":"a","Start Date":"2026-02-30"},ctx),"malformed date rejected");
 assert(!whRuleMatches({Enabled:true,"Profile ID":"a","Start Date":"2026-12-14","End Date":"2026-12-12"},ctx),"reversed date interval rejected");
 assert(!whEventMatches({Enabled:true,"Profile ID":"ALL",Date:"2026-02-30","Repeat Annually":true},ctx),"invalid event date");
 return {success:true,assertions:20};
}
