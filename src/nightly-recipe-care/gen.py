import json, re
CONT={"onError":"continueRegularOutput"}
AUTH={"authentication":"genericCredentialType","genericAuthType":"httpHeaderAuth"}
M="http://your-server:9925"
def code(n,f,pos): return {"parameters":{"jsCode":open(f).read()},"name":n,"type":"n8n-nodes-base.code","typeVersion":2,"position":pos}
def ifn(n,expr,pos): return {"parameters":{"conditions":{"options":{"caseSensitive":True,"leftValue":"","typeValidation":"loose"},"conditions":[{"id":re.sub(r'\W','_',n),"leftValue":expr,"rightValue":"","operator":{"type":"boolean","operation":"true","singleValue":True}}],"combinator":"and"},"options":{}},"name":n,"type":"n8n-nodes-base.if","typeVersion":2,"position":pos}
def http(n,pos,url,method="GET",auth=True,body=None,batch=None,bsize=1,timeout=None,**x):
    p={"method":method,"url":url,"options":{}}
    if auth: p.update(AUTH)
    if body: p.update({"sendBody":True,"specifyBody":"json","jsonBody":body})
    if batch is not None: p["options"]["batching"]={"batch":{"batchSize":bsize,"batchInterval":batch}}
    if timeout: p["options"]["timeout"]=timeout
    d={"parameters":p,"name":n,"type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":pos}; d.update(x); return d
PREVIEW="($('Settings').first().json.previewOnly === true || String($('Settings').first().json.previewOnly).toLowerCase() === 'true')"
settings={"parameters":{"assignments":{"assignments":[
  {"id":"s1","name":"previewOnly","value":True,"type":"boolean"},
  {"id":"s2","name":"useThinking","value":False,"type":"boolean"}]},"options":{}},
  "name":"Settings","type":"n8n-nodes-base.set","typeVersion":3.4,"position":[220,0]}
note={"parameters":{"width":620,"height":420,"content":"## Nightly recipe care\nRuns every night at 3:00 (set in **Every night**). Looks at every recipe in Mealie:\n- **New recipe** (added in Mealie): AI tags added to yours (once - a tag you remove stays removed), servings estimated if missing, metric/imperial conversions, nutrition. Nutrition that came with the recipe is kept and rated.\n- **Ingredients or servings changed**: conversions and nutrition redone.\n- **\"Database didn't answer\"**: nutrition tried again.\n- Every AI step gets a second try right away in the other mode (with / without thinking); Health Canada and Mealie get a second, slower try.\n- Anything still failing is tried again the next night.\n\nAt the end of a real run, the result goes to **Recipe system alerts** (Kuma check-in, and Discord if something went wrong).\n\n**Settings:**\n- **previewOnly** ON = show what would happen, save nothing. Turn it OFF before switching the workflow on.\n- **useThinking** = slower AI with thinking for nutrition.\n\n**Find work** has an **ONLY** list to test on specific recipes."},
  "name":"How it works","type":"n8n-nodes-base.stickyNote","typeVersion":1,"position":[-60,-480]}
nodes=[note,
 {"parameters":{"rule":{"interval":[{"field":"days","triggerAtHour":3}]}},"name":"Every night","type":"n8n-nodes-base.scheduleTrigger","typeVersion":1.2,"position":[0,-100]},
 {"parameters":{},"name":"Start (manual)","type":"n8n-nodes-base.manualTrigger","typeVersion":1,"position":[0,100]},
 settings,
 http("Get CNF foods",[440,0],"https://food-nutrition.canada.ca/api/canadian-nutrient-file/food/?lang=en&type=json",auth=False,timeout=60000,retryOnFail=True,maxTries=3,waitBetweenTries=5000,alwaysOutputData=True,**CONT),
 code("Check food list","check_cnf.js",[560,0]),
 ifn("Food list OK?","={{ $json.ok }}",[680,0]),
 {"parameters":{"amount":60,"unit":"seconds"},"name":"Wait 1 minute","type":"n8n-nodes-base.wait","typeVersion":1.1,"position":[800,150],"webhookId":"7c1f1d5e-nightly-wait-cnf"},
 http("Get CNF foods (retry)",[920,150],"https://food-nutrition.canada.ca/api/canadian-nutrient-file/food/?lang=en&type=json",auth=False,timeout=90000,alwaysOutputData=True,**CONT),
 http("Get tag list",[1040,0],M+"/api/organizers/tags?perPage=-1",executeOnce=True),
 http("Get all recipes",[880,0],M+"/api/recipes?perPage=-1",executeOnce=True),
 code("List recipes","list.js",[1100,0]),
 http("Get full recipes",[1320,0],"="+M+"/api/recipes/{{ $json.slug }}",batch=50,bsize=1,timeout=30000,**CONT),
 code("Failed loads","failed_loads.js",[1440,0]),
 ifn("Any failed loads?","={{ $json.retry === true }}",[1540,0]),
 {"parameters":{"amount":30,"unit":"seconds"},"name":"Wait before reloading","type":"n8n-nodes-base.wait","typeVersion":1.1,"position":[1640,150],"webhookId":"7c1f1d5e-nightly-wait-load"},
 http("Get full recipes (retry)",[1740,150],"="+M+"/api/recipes/{{ $json.slug }}",batch=500,bsize=1,timeout=60000,**CONT),
 {**code("Find work","find.js",[1860,0]),"executeOnce":True},
 ifn("Existing recipe?","={{ $json.baseline === true }}",[1760,0]),
 ifn("Record fingerprint?","={{ !"+PREVIEW+" }}",[1980,-250]),
 {"parameters":{"batchSize":1,"options":{}},"name":"Loop Over Fingerprints","type":"n8n-nodes-base.splitInBatches","typeVersion":3,"position":[2200,-250]},
 http("Save fingerprint",[2420,-150],"="+M+"/api/recipes/{{ $json.slug }}",method="PATCH",body="={{ JSON.stringify($json.payload) }}",timeout=60000,**CONT),
 code("Fingerprints saved","fp_count.js",[2420,-350]),
 {"parameters":{"batchSize":1,"options":{}},"name":"Loop Over Recipes","type":"n8n-nodes-base.splitInBatches","typeVersion":3,"position":[1980,150]},
 code("Final report","report.js",[2200,0]),
 ifn("Tags?","={{ $json.plan.tags === true }}",[2200,300]),
 code("Build tag request","tags_build.js",[2420,200]),
 http("Ask Ollama (tags)",[2640,200],"http://your-server:11434/api/chat",method="POST",auth=False,body="={{ JSON.stringify($json.body) }}",timeout=900000,**CONT),
 code("Read tags","tags_read.js",[2860,200]),
 ifn("Try tags again?","={{ $json.tagRetry === true }}",[2980,100]),
 code("Build tag request (no thinking)","tags_build_retry.js",[3100,0]),
 http("Ask Ollama (tags, no thinking)",[3220,0],"http://your-server:11434/api/chat",method="POST",auth=False,body="={{ JSON.stringify($json.body) }}",timeout=600000,**CONT),
 code("Read tags (retry)","tags_read_retry.js",[3340,0]),
 ifn("Convert?","={{ $json.plan.convert === true }}",[3080,300]),
 code("Convert units","convert.js",[3300,200]),
 ifn("Nutrition?","={{ $json.plan.nutrition === true }}",[3520,300]),
 ifn("Own numbers?","={{ $json.plan.ownNumbers === true }}",[3740,200]),
 code("Rate own numbers","own.js",[3960,0]),
 code("Build AI request","build.js",[3960,300]),
 ifn("Ready for AI?","={{ $json.ready }}",[4180,300]),
 http("Ask Ollama",[4400,250],"http://your-server:11434/api/chat",method="POST",auth=False,body="={{ JSON.stringify($json.body) }}",timeout=600000,**CONT),
 code("Read AI picks","read.js",[4620,250]),
 ifn("Parsed OK?","={{ !$json.error }}",[4840,250]),
 code("Build AI request (retry)","build_retry.js",[4960,450]),
 http("Ask Ollama (retry)",[5080,450],"http://your-server:11434/api/chat",method="POST",auth=False,body="={{ JSON.stringify($json.body) }}",timeout=900000,**CONT),
 code("Read AI picks (retry)","read_retry.js",[5200,450]),
 ifn("Parsed OK (retry)?","={{ !$json.error }}",[5320,450]),
 code("Foods to look up","foods.js",[5060,200]),
 http("Get nutrients",[5280,200],"=https://food-nutrition.canada.ca/api/canadian-nutrient-file/nutrientamount/?lang=en&id={{ $json.food_code }}&type=json",auth=False,batch=250,timeout=30000,retryOnFail=True,maxTries=3,waitBetweenTries=3000,alwaysOutputData=True,**CONT),
 code("Missing lookups","missing.js",[5500,200]),
 http("Get nutrients (retry)",[5720,200],"=https://food-nutrition.canada.ca/api/canadian-nutrient-file/nutrientamount/?lang=en&id={{ $json.food_code }}&type=json",auth=False,batch=1500,timeout=45000,alwaysOutputData=True,**CONT),
 code("Calculate","calc.js",[5940,200]),
 code("Nutrition not done","nut_fail.js",[5500,600]),
 code("Prepare save","prep.js",[6160,300]),
 ifn("Save?","={{ $json.save === true }}",[6380,300]),
 http("Save to Mealie",[6600,200],"="+M+"/api/recipes/{{ $json.slug }}",method="PATCH",body="={{ JSON.stringify($json.payload) }}",timeout=60000,**CONT),
 ifn("Save failed?","={{ !!$json.error }}",[6720,200]),
 {"parameters":{"amount":30,"unit":"seconds"},"name":"Wait 30 seconds","type":"n8n-nodes-base.wait","typeVersion":1.1,"position":[6840,100],"webhookId":"7c1f1d5e-nightly-wait-save"},
 http("Check if saved",[6900,0],"="+M+"/api/recipes/{{ $('Prepare save').first().json.slug }}",timeout=60000,**CONT),
 code("Did first save land?","landed.js",[7000,100]),
 ifn("Save again?","={{ $json.tryAgain === true }}",[7100,100]),
 http("Save to Mealie (retry)",[7200,0],"="+M+"/api/recipes/{{ $('Prepare save').first().json.slug }}",method="PATCH",body="={{ JSON.stringify($('Prepare save').first().json.payload) }}",timeout=60000,**CONT),
 code("Record result","record.js",[7100,300]),
]
c=lambda *t:{"main":[[{"node":x,"type":"main","index":0} for x in ts] for ts in t]}
conn={"Every night":c(["Settings"]),"Start (manual)":c(["Settings"]),"Settings":c(["Get CNF foods"]),"Get CNF foods":c(["Check food list"]),"Check food list":c(["Food list OK?"]),
 "Food list OK?":c(["Get tag list"],["Wait 1 minute"]),"Wait 1 minute":c(["Get CNF foods (retry)"]),"Get CNF foods (retry)":c(["Get tag list"]),
 "Get tag list":c(["Get all recipes"]),"Get all recipes":c(["List recipes"]),"List recipes":c(["Get full recipes"]),"Get full recipes":c(["Failed loads"]),"Failed loads":c(["Any failed loads?"]),"Any failed loads?":c(["Wait before reloading"],["Find work"]),
 "Wait before reloading":c(["Get full recipes (retry)"]),"Get full recipes (retry)":c(["Find work"]),
 "Find work":c(["Existing recipe?"]),"Existing recipe?":c(["Record fingerprint?"],["Loop Over Recipes"]),"Record fingerprint?":c(["Loop Over Fingerprints"],[]),"Loop Over Fingerprints":c(["Fingerprints saved"],["Save fingerprint"]),"Save fingerprint":c(["Loop Over Fingerprints"]),
 "Loop Over Recipes":c(["Final report"],["Tags?"]),
 "Tags?":c(["Build tag request"],["Convert?"]),"Build tag request":c(["Ask Ollama (tags)"]),"Ask Ollama (tags)":c(["Read tags"]),"Read tags":c(["Try tags again?"]),"Try tags again?":c(["Build tag request (no thinking)"],["Convert?"]),
 "Build tag request (no thinking)":c(["Ask Ollama (tags, no thinking)"]),"Ask Ollama (tags, no thinking)":c(["Read tags (retry)"]),"Read tags (retry)":c(["Convert?"]),
 "Convert?":c(["Convert units"],["Nutrition?"]),"Convert units":c(["Nutrition?"]),
 "Nutrition?":c(["Own numbers?"],["Prepare save"]),"Own numbers?":c(["Rate own numbers"],["Build AI request"]),"Rate own numbers":c(["Prepare save"]),
 "Build AI request":c(["Ready for AI?"]),"Ready for AI?":c(["Ask Ollama"],["Nutrition not done"]),"Ask Ollama":c(["Read AI picks"]),"Read AI picks":c(["Parsed OK?"]),
 "Parsed OK?":c(["Foods to look up"],["Build AI request (retry)"]),
 "Build AI request (retry)":c(["Ask Ollama (retry)"]),"Ask Ollama (retry)":c(["Read AI picks (retry)"]),"Read AI picks (retry)":c(["Parsed OK (retry)?"]),
 "Parsed OK (retry)?":c(["Foods to look up"],["Nutrition not done"]),"Foods to look up":c(["Get nutrients"]),"Get nutrients":c(["Missing lookups"]),
 "Missing lookups":c(["Get nutrients (retry)"]),"Get nutrients (retry)":c(["Calculate"]),"Calculate":c(["Prepare save"]),"Nutrition not done":c(["Prepare save"]),
 "Prepare save":c(["Save?"]),"Save?":c(["Save to Mealie"],["Record result"]),"Save to Mealie":c(["Save failed?"]),"Save failed?":c(["Wait 30 seconds"],["Record result"]),"Wait 30 seconds":c(["Check if saved"]),"Check if saved":c(["Did first save land?"]),"Did first save land?":c(["Save again?"]),"Save again?":c(["Save to Mealie (retry)"],["Record result"]),"Save to Mealie (retry)":c(["Record result"]),"Record result":c(["Loop Over Recipes"])}
# Layout: the start runs left to right with no lines doubling back.
POS={"Every night":[0,-100],"Start (manual)":[0,100],"Settings":[200,0],"Get CNF foods":[380,0],"Check food list":[560,0],"Food list OK?":[740,0],
 "Wait 1 minute":[900,200],"Get CNF foods (retry)":[1080,200],"Get tag list":[1260,0],"Get all recipes":[1440,0],"List recipes":[1620,0],
 "Get full recipes":[1800,0],"Failed loads":[1980,0],"Any failed loads?":[2160,0],"Wait before reloading":[2320,200],"Get full recipes (retry)":[2500,200],"Loop Over Fingerprints":[3360,-300],"Save fingerprint":[3580,-200],"Fingerprints saved":[3580,-420],
 "Find work":[2680,0],"How it works":[-60,-520]}
for n in nodes:
    if n['name'] in POS: n['position']=POS[n['name']]
    elif n['position'][0]>=1760: n['position']=[n['position'][0]+1160,n['position'][1]]
names={n['name'] for n in nodes}
assert len(names)==len(nodes)
for k,v in conn.items():
    assert k in names,k
    for o in v["main"]:
        for t in o: assert t["node"] in names,t
import sys; sys.path.insert(0,'..'); import add_alert
json.dump(add_alert.add({"nodes":nodes,"connections":conn,"pinData":{}},220,0),open('nightly_recipe_care.json','w'),indent=2,ensure_ascii=False)
print(len(nodes),'nodes')
