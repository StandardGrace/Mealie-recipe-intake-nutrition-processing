import json, re
CONT={"onError":"continueRegularOutput"}
AUTH={"authentication":"genericCredentialType","genericAuthType":"httpHeaderAuth"}
M="http://your-server:9925"
def code(n,f,pos,**x):
    d={"parameters":{"jsCode":open(f).read()},"name":n,"type":"n8n-nodes-base.code","typeVersion":2,"position":pos}; d.update(x); return d
def ifn(n,expr,pos): return {"parameters":{"conditions":{"options":{"caseSensitive":True,"leftValue":"","typeValidation":"loose"},"conditions":[{"id":re.sub(r'\W','_',n),"leftValue":expr,"rightValue":"","operator":{"type":"boolean","operation":"true","singleValue":True}}],"combinator":"and"},"options":{}},"name":n,"type":"n8n-nodes-base.if","typeVersion":2,"position":pos}
def http(n,pos,url,method="GET",auth=True,body=None,batch=None,timeout=None,resp=None,**x):
    p={"method":method,"url":url,"options":{}}
    if auth: p.update(AUTH)
    if body: p.update({"sendBody":True,"specifyBody":"json","jsonBody":body})
    if batch is not None: p["options"]["batching"]={"batch":{"batchSize":1,"batchInterval":batch}}
    if timeout: p["options"]["timeout"]=timeout
    if resp: p["options"]["response"]={"response":{"responseFormat":resp,"outputPropertyName":"data"}}
    d={"parameters":p,"name":n,"type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":pos}; d.update(x); return d
loop=lambda n,pos:{"parameters":{"batchSize":1,"options":{}},"name":n,"type":"n8n-nodes-base.splitInBatches","typeVersion":3,"position":pos}
PREVIEW="($('Settings').first().json.previewOnly === true || String($('Settings').first().json.previewOnly).toLowerCase() === 'true')"
settings={"parameters":{"assignments":{"assignments":[
  {"id":"s1","name":"previewOnly","value":True,"type":"boolean"},
  {"id":"s2","name":"maxPerRun","value":10,"type":"number"},
  {"id":"s3","name":"searxngUrl","value":"http://your-server:8081","type":"string"},
  {"id":"s4","name":"visionModel","value":"qwen3-vl:8b-instruct","type":"string"},
  {"id":"s5","name":"candidatesPerRecipe","value":4,"type":"number"},
  {"id":"s6","name":"retryAfterDays","value":30,"type":"number"},
  {"id":"s7","name":"testSlugs","value":"","type":"string"}]},"options":{}},
  "name":"Settings","type":"n8n-nodes-base.set","typeVersion":3.4,"position":[200,0]}
note={"parameters":{"width":640,"height":480,"content":"## Recipe photos\nRuns every night at 4:30 (set in **Every night**), after the intake and nightly care.\n\nFor recipes with no photo (newest first, up to **maxPerRun** a night): searches images with SearXNG, downloads the top few, and asks the vision model to name the dish it sees and say whether that's clearly this recipe (watermarks are fine). Photos from recipe pages for the same dish are tried first, and a photo is never used on two recipes. The best one that passes goes onto the recipe, tagged **Photo: Online**, with a **Photo** note saying where it came from. If none pass, the recipe gets no photo and is tried again after **retryAfterDays**.\n\n**Wrong photo?** Tag the recipe **REPLACE-Photo** in Mealie. The next run searches again (ahead of new recipes), skips the page the wrong photo came from, swaps the photo and removes the tag. If nothing better turns up, the old photo and the tag stay and it's tried again after **retryAfterDays**.\n\nPhotos already in Mealie with no photo tag get **Photo: Online** (recipe imported from a website) or **Photo: Ours** (anything else).\n\nRecipes are loaded from Mealie one at a time (each waits for the one before). After 5 failed loads in a row the rest are skipped, so a stuck Mealie isn't flooded.\n\nAt the end of a real run, the result goes to **Recipe system alerts** (Kuma check-in, and Discord if something went wrong).\n\n**Settings:**\n- **previewOnly** ON = show what would be picked, save nothing.\n- **maxPerRun**: recipes per night. 10 for testing; about 90 clears the backlog in a week.\n- **candidatesPerRecipe**: pictures checked per recipe.\n- **testSlugs**: recipe slugs (comma-separated) to search just those, for testing. In a preview they're searched even if they already have a photo. **Empty it for normal use.**"},
  "name":"How it works","type":"n8n-nodes-base.stickyNote","typeVersion":1,"position":[-60,-520]}
# Everything from Pick recipes on is moved right by 1492 to make room for the two one-at-a-time loading loops.
X=lambda i:220*(i if i<8 else i+4)+(1492 if i>=8 else 0)
R=lambda i:220*i
nodes=[note,
 {"parameters":{"rule":{"interval":[{"field":"days","triggerAtHour":4,"triggerAtMinute":30}]}},"name":"Every night","type":"n8n-nodes-base.scheduleTrigger","typeVersion":1.2,"position":[0,-100]},
 {"parameters":{},"name":"Start (manual)","type":"n8n-nodes-base.manualTrigger","typeVersion":1,"position":[0,100]},
 settings,
 http("Get tag list",[X(2),0],M+"/api/organizers/tags?perPage=-1",executeOnce=True),
 http("Get all recipes",[X(3),0],M+"/api/recipes?perPage=-1",executeOnce=True),
 code("Tag fixes","tag_fixes.js",[X(4),0]),
 loop("Loop Over Tag Fixes",[X(5),0]),
 ifn("Tag it?","={{ $json.none !== true && !"+PREVIEW+" }}",[X(6),150]),
 http("Save tag",[X(7),100],"="+M+"/api/recipes/{{ $json.slug }}",method="PATCH",body="={{ JSON.stringify($json.payload) }}",timeout=60000,**CONT),
 code("Need photos","need_photos.js",[X(6),-200]),
 # Recipes are loaded one at a time: each request waits for the one before (n8n's batching only spaces out
 # when requests start, so a slow Mealie got flooded). After 5 failed loads in a row the rest are skipped.
 loop("Loop: load recipes",[1540,-200]),
 code("Failures in a row","streak.js",[1748,-8]),
 ifn("Keep loading?","={{ $json.keepGoing === true }}",[1956,-8]),
 http("Load recipe",[2164,-104],"="+M+"/api/recipes/{{ $json.slug }}",timeout=30000,**CONT),
 code("Note load result","note_load.js",[2372,-104]),
 code("Skip, Mealie not answering","skip_load.js",[2164,88]),
 code("Get full recipes","loaded.js",[2164,-296]),
 code("Failed loads","failed_loads.js",[2580,-200]),
 ifn("Any failed loads?","={{ $json.retry === true }}",[2756,-200]),
 {"parameters":{"amount":30,"unit":"seconds"},"name":"Wait before reloading","type":"n8n-nodes-base.wait","typeVersion":1.1,"position":[2916,184],"webhookId":"3b9e2a61-photos-wait-load"},
 loop("Loop: reload recipes",[3092,184]),
 code("Failures in a row (retry)","streak_retry.js",[3300,376]),
 ifn("Keep reloading?","={{ $json.keepGoing === true }}",[3508,376]),
 http("Reload recipe",[3716,280],"="+M+"/api/recipes/{{ $json.slug }}",timeout=60000,**CONT),
 code("Note reload result","note_load_retry.js",[3924,280]),
 code("Skip, Mealie not answering (retry)","skip_load.js",[3716,472]),
 code("Get full recipes (retry)","loaded.js",[3716,88]),
 {**code("Pick recipes","pick.js",[X(8),-200]),"executeOnce":True},
 loop("Loop Over Recipes",[X(9),-200]),
 code("Final report","report.js",[X(10),-400]),
 ifn("Has recipe?","={{ $json.idle !== true }}",[X(10),-100]),
 {"parameters":{"url":"={{ $('Settings').first().json.searxngUrl }}/search","sendQuery":True,"queryParameters":{"parameters":[
   {"name":"q","value":"={{ $json.query }}"},{"name":"categories","value":"images"},{"name":"format","value":"json"},{"name":"safesearch","value":"1"},{"name":"language","value":"en"}]},
   "options":{"timeout":30000}},"name":"Search images","type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":[X(11),-100],**CONT},
 code("Candidates","candidates.js",[X(12),-100]),
 ifn("Any candidates?","={{ $json.none !== true }}",[X(13),-100]),
 {"parameters":{"url":"={{ $json.img }}","sendHeaders":True,"headerParameters":{"parameters":[
   {"name":"User-Agent","value":"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36"},{"name":"Accept","value":"image/jpeg,image/png;q=0.9,*/*;q=0.5"}]},
   "options":{"batching":{"batch":{"batchSize":1,"batchInterval":300}},"timeout":20000,"response":{"response":{"responseFormat":"file","outputPropertyName":"data"}}}},
   "name":"Download images","type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":[X(14),-200],"alwaysOutputData":True,**CONT},
 code("Prepare checks","prepare_checks.js",[X(15),-200]),
 ifn("Any usable?","={{ $json.none !== true }}",[X(16),-200]),
 {"parameters":{"method":"POST","url":"http://your-server:11434/api/chat","sendHeaders":True,"headerParameters":{"parameters":[{"name":"Content-Type","value":"application/json"}]},
   "sendBody":True,"contentType":"binaryData","inputDataFieldName":"request","options":{"batching":{"batch":{"batchSize":1,"batchInterval":500}},"timeout":300000}},
   "name":"Ask vision model","type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":[X(17),-300],"alwaysOutputData":True,**CONT},
 code("Pick winner","winner.js",[X(18),-300]),
 code("Outcome","outcome.js",[X(19),-100]),
 ifn("Save?","={{ $json.save === true }}",[X(20),-100]),
 ifn("Found?","={{ $json.found === true }}",[X(21),-200]),
 {"parameters":{"method":"PUT","url":"="+M+"/api/recipes/{{ $('Outcome').first().json.slug }}/image",**AUTH,"sendBody":True,"contentType":"multipart-form-data",
   "bodyParameters":{"parameters":[{"parameterType":"formBinaryData","name":"image","inputDataFieldName":"photo"},{"name":"extension","value":"={{ $('Outcome').first().json.ext }}"}]},
   "options":{"timeout":120000}},"name":"Upload photo","type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":[X(22),-300],**CONT},
 http("Get recipe again",[X(23),-200],"="+M+"/api/recipes/{{ $('Outcome').first().json.slug }}",timeout=60000,**CONT),
 code("Build update","build_update.js",[X(24),-200]),
 ifn("Can update?","={{ $json.skip !== true }}",[X(25),-200]),
 http("Save update",[X(26),-300],"="+M+"/api/recipes/{{ $json.slug }}",method="PATCH",body="={{ JSON.stringify($json.payload) }}",timeout=60000,**CONT),
 code("Record result","record.js",[X(27),-100]),
]
c=lambda *t:{"main":[[{"node":x,"type":"main","index":0} for x in ts] for ts in t]}
conn={"Every night":c(["Settings"]),"Start (manual)":c(["Settings"]),"Settings":c(["Get tag list"]),"Get tag list":c(["Get all recipes"]),"Get all recipes":c(["Tag fixes"]),
 "Tag fixes":c(["Loop Over Tag Fixes"]),"Loop Over Tag Fixes":c(["Need photos"],["Tag it?"]),"Tag it?":c(["Save tag"],["Loop Over Tag Fixes"]),"Save tag":c(["Loop Over Tag Fixes"]),
 "Need photos":c(["Loop: load recipes"]),
 "Loop: load recipes":c(["Get full recipes"],["Failures in a row"]),"Failures in a row":c(["Keep loading?"]),"Keep loading?":c(["Load recipe"],["Skip, Mealie not answering"]),
 "Load recipe":c(["Note load result"]),"Note load result":c(["Loop: load recipes"]),"Skip, Mealie not answering":c(["Loop: load recipes"]),"Get full recipes":c(["Failed loads"]),"Failed loads":c(["Any failed loads?"]),"Any failed loads?":c(["Wait before reloading"],["Pick recipes"]),
 "Wait before reloading":c(["Loop: reload recipes"]),
 "Loop: reload recipes":c(["Get full recipes (retry)"],["Failures in a row (retry)"]),"Failures in a row (retry)":c(["Keep reloading?"]),"Keep reloading?":c(["Reload recipe"],["Skip, Mealie not answering (retry)"]),
 "Reload recipe":c(["Note reload result"]),"Note reload result":c(["Loop: reload recipes"]),"Skip, Mealie not answering (retry)":c(["Loop: reload recipes"]),"Get full recipes (retry)":c(["Pick recipes"]),"Pick recipes":c(["Loop Over Recipes"]),
 "Loop Over Recipes":c(["Final report"],["Has recipe?"]),"Has recipe?":c(["Search images"],["Loop Over Recipes"]),
 "Search images":c(["Candidates"]),"Candidates":c(["Any candidates?"]),"Any candidates?":c(["Download images"],["Outcome"]),
 "Download images":c(["Prepare checks"]),"Prepare checks":c(["Any usable?"]),"Any usable?":c(["Ask vision model"],["Outcome"]),
 "Ask vision model":c(["Pick winner"]),"Pick winner":c(["Outcome"]),"Outcome":c(["Save?"]),"Save?":c(["Found?"],["Record result"]),
 "Found?":c(["Upload photo"],["Get recipe again"]),"Upload photo":c(["Get recipe again"]),"Get recipe again":c(["Build update"]),"Build update":c(["Can update?"]),
 "Can update?":c(["Save update"],["Record result"]),"Save update":c(["Record result"]),"Record result":c(["Loop Over Recipes"])}
names=[n['name'] for n in nodes]; assert len(set(names))==len(names)
for k,v in conn.items():
    assert k in names,k
    for o in v["main"]:
        for t in o: assert t["node"] in names,t
import sys; sys.path.insert(0,'..'); import add_alert
json.dump(add_alert.add({"nodes":nodes,"connections":conn,"pinData":{}},0,-220),open('recipe_photos.json','w'),indent=2,ensure_ascii=False)
print(len(nodes),'nodes')
