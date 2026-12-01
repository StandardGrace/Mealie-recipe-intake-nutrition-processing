import json, re
CONT={"onError":"continueRegularOutput"}
AUTH={"authentication":"genericCredentialType","genericAuthType":"httpHeaderAuth"}
M="http://your-server:9925"
OLLAMA="http://your-server:11434/api/chat"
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
def stirling(n,pos,endpoint,fields,resp,timeout=120000):
    params=[{"parameterType":"formBinaryData","name":"fileInput","inputDataFieldName":"data"}]+[{"name":k,"value":v} for k,v in fields]
    p={"method":"POST","url":"={{ $('Settings').first().json.stirlingUrl }}"+endpoint,"sendHeaders":True,
       "headerParameters":{"parameters":[{"name":"X-API-KEY","value":"={{ $('Settings').first().json.stirlingApiKey }}"}]},
       "sendBody":True,"contentType":"multipart-form-data","bodyParameters":{"parameters":params},
       "options":{"timeout":timeout,"response":{"response":{"responseFormat":resp,"outputPropertyName":"data"}}}}
    return {"parameters":p,"name":n,"type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":pos,**CONT}
def drive(n,pos,params,**x):
    d={"parameters":params,"name":n,"type":"n8n-nodes-base.googleDrive","typeVersion":3,"position":pos}; d.update(x); return d
fid=lambda expr:{"__rl":True,"value":expr,"mode":"id"}
PREVIEW="($('Settings').first().json.previewOnly === true || String($('Settings').first().json.previewOnly).toLowerCase() === 'true')"
settings={"parameters":{"assignments":{"assignments":[
  {"id":"s1","name":"previewOnly","value":True,"type":"boolean"},
  {"id":"s2","name":"inboxFolderId","value":"YOUR_INBOX_FOLDER_ID","type":"string"},
  {"id":"s3","name":"importedFolderId","value":"YOUR_IMPORTED_FOLDER_ID","type":"string"},
  {"id":"s4","name":"stirlingUrl","value":"http://your-server:8888","type":"string"},
  {"id":"s5","name":"stirlingApiKey","value":"","type":"string"},
  {"id":"s6","name":"visionModel","value":"qwen3-vl:8b-instruct","type":"string"}]},"options":{}},
  "name":"Settings","type":"n8n-nodes-base.set","typeVersion":3.4,"position":[200,0]}
note={"parameters":{"width":640,"height":420,"content":"## Drive Inbox intake\nRuns every night at 2:00 (set in **Every night**), an hour before **Nightly recipe care**, which then adds tags, servings, conversions and nutrition to the new recipes.\n\nReads every file in **INTAKE-Mealie**: Google Docs, PDFs (saved web pages or scans), photos and Word files. Scans and photos are read by the vision model (**visionModel** in Settings; OCR in Stirling PDF is the fallback) and tagged **Needs Review**. Files with several recipes are split, with cross-links. Files with one recipe get a photo: a saved web page's main picture (tagged **Photo: Online**), or the food photo cut out of a scan (tagged **Photo: Scan**). Scans get the photo search in previews too: open **Cut out photo** in the execution to see the cut-out.\n\nAfter import the file moves to **Mealie Imported** (or is renamed \"✓ Imported – ...\" if Drive won't let it move). A file that fails stays in the Inbox and is tried again the next night; nothing half-made is left in Mealie.\n\nAt the end of a real run, the result goes to **Recipe system alerts** (Kuma check-in, and Discord if something went wrong).\n\n**Settings:**\n- **previewOnly** ON = read the files and show the recipes found; save nothing, move nothing. Turn it OFF before publishing.\n- **stirlingApiKey**: only needed if your Stirling PDF asks for a login.\n- **visionModel**: the Ollama model that reads scans. Leave it empty to use OCR only."},
  "name":"How it works","type":"n8n-nodes-base.stickyNote","typeVersion":1,"position":[-60,-500]}
X=lambda i: 220*i
nodes=[note,
 {"parameters":{"rule":{"interval":[{"field":"days","triggerAtHour":2}]}},"name":"Every night","type":"n8n-nodes-base.scheduleTrigger","typeVersion":1.2,"position":[0,-100]},
 {"parameters":{},"name":"Start (manual)","type":"n8n-nodes-base.manualTrigger","typeVersion":1,"position":[0,100]},
 settings,
 http("Get tag list",[X(2),0],M+"/api/organizers/tags?perPage=-1",executeOnce=True),
 http("Get all recipes",[X(3),0],M+"/api/recipes?perPage=-1",executeOnce=True),
 drive("List Inbox files",[X(4),0],{"resource":"fileFolder","operation":"search","searchMethod":"query",
   "queryString":"='{{ $('Settings').first().json.inboxFolderId }}' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed = false",
   "returnAll":True,"filter":{},"options":{"fields":["id","name","mimeType"]}},alwaysOutputData=True,executeOnce=True),
 code("Choose files","choose.js",[X(5),0]),
 # ---- Stage 1: read each file and find its recipes ----
 {"parameters":{"batchSize":1,"options":{}},"name":"Loop Over Files","type":"n8n-nodes-base.splitInBatches","typeVersion":3,"position":[X(6),0]},
 ifn("Has file?","={{ $json.idle !== true }}",[X(7),200]),
 ifn("Google Doc?","={{ $json.kind === 'doc' }}",[X(8),200]),
 drive("Download as text",[X(9),50],{"resource":"file","operation":"download","fileId":fid("={{ $('Loop Over Files').first().json.fileId }}"),
   "options":{"googleFileConversion":{"conversion":{"docsToFormat":"text/plain"}}}},**CONT),
 {"parameters":{"operation":"text","options":{}},"name":"Read Doc text","type":"n8n-nodes-base.extractFromFile","typeVersion":1,"position":[X(10),50],**CONT},
 code("Doc text","doc_text.js",[X(11),50]),
 drive("Download file",[X(9),350],{"resource":"file","operation":"download","fileId":fid("={{ $('Loop Over Files').first().json.fileId }}"),"options":{}},**CONT),
 ifn("Photo file?","={{ $('Loop Over Files').first().json.kind === 'image' }}",[X(10),350]),
 stirling("Photo to PDF",[X(11),250],"/api/v1/convert/img/pdf",[("fitOption","fitDocumentToImage"),("colorType","color"),("autoRotate","true")],"file"),
 ifn("Word or text file?","={{ $('Loop Over Files').first().json.kind === 'office' }}",[X(11),450]),
 stirling("Word to PDF",[X(12),400],"/api/v1/convert/file/pdf",[],"file"),
 code("PDF ready","pdf_ready.js",[X(13),350]),
 stirling("PDF to text",[X(14),350],"/api/v1/convert/pdf/text",[("outputFormat","txt")],"text"),
 code("Check text","check_text.js",[X(15),350]),
 ifn("Needs OCR?","={{ $json.needsOcr === true }}",[X(16),350]),
 ifn("Use vision model?","={{ String($('Settings').first().json.visionModel || '').trim() !== '' }}",[X(17),450]),
 stirling("Pages to images",[X(18),300],"/api/v1/convert/pdf/img",[("imageFormat","jpg"),("singleOrMultiple","multiple"),("colorType","color"),("dpi","200")],"file",timeout=300000),
 ifn("Zipped?","={{ /zip|octet-stream/i.test(($binary.data || {}).mimeType || '') || /\\.zip$/i.test(($binary.data || {}).fileName || '') }}",[X(19),300]),
 {"parameters":{"operation":"decompress","binaryPropertyName":"data","outputPrefix":"page_"},"name":"Unzip pages","type":"n8n-nodes-base.compression","typeVersion":1.1,"position":[X(20),250],**CONT},
 code("Page images","page_images.js",[X(21),300]),
 ifn("Got pages?","={{ $json.noPages !== true }}",[X(21),450]),
 {"parameters":{"method":"POST","url":OLLAMA,"sendHeaders":True,"headerParameters":{"parameters":[{"name":"Content-Type","value":"application/json"}]},
   "sendBody":True,"contentType":"binaryData","inputDataFieldName":"request",
   "options":{"batching":{"batch":{"batchSize":1,"batchInterval":1000}},"timeout":1200000}},"name":"Ask vision model","type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":[X(22),300],"alwaysOutputData":True,**CONT},
 code("Join pages","join_pages.js",[X(23),300]),
 ifn("Vision read it?","={{ $json.visionOk === true }}",[X(24),300]),
 stirling("OCR",[X(17),600],"/api/v1/misc/ocr-pdf",[("languages","eng"),("ocrType","force-ocr"),("ocrRenderType","hocr"),("deskew","true"),("sidecar","false")],"file",timeout=600000),
 stirling("OCR to text",[X(18),600],"/api/v1/convert/pdf/text",[("outputFormat","txt")],"text"),
 code("OCR text","ocr_text.js",[X(19),600]),
 code("Plan recipes","plan.js",[X(26),200]),
 ifn("Several recipes possible?","={{ $json.askAI === true }}",[X(27),200]),
 http("Ask Ollama (plan)",[X(28),100],OLLAMA,method="POST",auth=False,body="={{ JSON.stringify($json.body) }}",timeout=900000,**CONT),
 code("Read recipe list","read_list.js",[X(29),100]),
 # ---- Stage 2: read each recipe ----
 code("Make jobs","jobs.js",[X(7),-300]),
 {"parameters":{"batchSize":1,"options":{}},"name":"Loop Over Recipes","type":"n8n-nodes-base.splitInBatches","typeVersion":3,"position":[X(8),-300]},
 ifn("Has recipe?","={{ $json.idle !== true }}",[X(9),-200]),
 code("Build extraction request","extract.js",[X(10),-200]),
 ifn("Ready?","={{ $json.ready === true }}",[X(11),-200]),
 http("Ask Ollama",[X(12),-250],OLLAMA,method="POST",auth=False,body="={{ JSON.stringify($json.body) }}",timeout=900000,**CONT),
 code("Read recipe","read_recipe.js",[X(13),-250]),
 ifn("Read OK?","={{ !$json.error }}",[X(14),-250]),
 code("Build extraction request (no thinking)","extract_retry.js",[X(15),-150]),
 http("Ask Ollama (no thinking)",[X(16),-150],OLLAMA,method="POST",auth=False,body="={{ JSON.stringify($json.body) }}",timeout=600000,**CONT),
 code("Read recipe (retry)","read_recipe_retry.js",[X(17),-150]),
 # ---- Stage 3: save each file's recipes ----
 code("Group by file","group.js",[X(9),-700]),
 {"parameters":{"batchSize":1,"options":{}},"name":"Loop Over Files to Save","type":"n8n-nodes-base.splitInBatches","typeVersion":3,"position":[X(10),-700]},
 code("Final report","report.js",[X(11),-900]),
 ifn("Has recipes?","={{ $json.idle !== true }}",[X(11),-650]),
 ifn("All read?","={{ $json.ok === true }}",[X(12),-650]),
 code("Record read failure","record_read_failed.js",[X(13),-500]),
 code("Prepare recipes","prepare.js",[X(13),-700]),
 ifn("Save?","={{ !"+PREVIEW+" }}",[X(14),-700]),
 code("Record preview","record_preview.js",[X(17),-500]),
 code("One item per recipe","one_per_recipe.js",[X(15),-760]),
 http("Create recipes",[X(16),-760],M+"/api/recipes",method="POST",body="={{ JSON.stringify({ name: $json.payload.name }) }}",batch=1000,timeout=60000,resp="text",**CONT),
 code("Add cross-links","crosslinks.js",[X(17),-760]),
 http("Fill in recipes",[X(18),-760],"={{ $json.url }}",method="={{ $json.method }}",body="={{ JSON.stringify($json.payload) }}",batch=1500,timeout=60000,**CONT),
 code("Check saves","check_saves.js",[X(19),-760]),
 ifn("All saved?","={{ $json.allSaved === true }}",[X(20),-760]),
 code("Undo","undo.js",[X(21),-600]),
 ifn("Anything to undo?","={{ $json.nothing !== true }}",[X(22),-600]),
 http("Delete recipe",[X(23),-650],"="+M+"/api/recipes/{{ $json.slug }}",method="DELETE",timeout=60000,**CONT),
 code("Record save failure","record_save_failed.js",[X(24),-600]),
 drive("Move file",[X(21),-900],{"resource":"file","operation":"move","fileId":fid("={{ $('Check saves').first().json.fileId }}"),
   "driveId":{"__rl":True,"mode":"list","value":"My Drive"},"folderId":fid("={{ $('Settings').first().json.importedFolderId }}")},**CONT),
 ifn("Moved?","={{ !$json.error }}",[X(22),-900]),
 drive("Rename file",[X(23),-800],{"resource":"file","operation":"update","fileId":fid("={{ $('Check saves').first().json.fileId }}"),
   "newUpdatedFileName":"=✓ Imported – {{ $('Check saves').first().json.docName }}","options":{}},**CONT),
 code("File handled","file_handled.js",[X(24),-900]),
 ifn("Photo wanted?","={{ $('Check saves').first().json.photoWanted === true }}",[X(25),-900]),
 drive("Download PDF again",[X(26),-1000],{"resource":"file","operation":"download","fileId":fid("={{ $('Check saves').first().json.fileId }}"),"options":{}},**CONT),
 stirling("Extract images",[X(27),-1000],"/api/v1/misc/extract-images",[("format","png"),("allowDuplicates","false")],"file",timeout=300000),
 {"parameters":{"operation":"decompress","binaryPropertyName":"data","outputPrefix":"file_"},"name":"Unzip","type":"n8n-nodes-base.compression","typeVersion":1.1,"position":[X(28),-1000],**CONT},
 code("Pick photo","pick_photo.js",[X(29),-1000]),
 ifn("Photo found?","={{ $json.found === true }}",[X(30),-1000]),
 {"parameters":{"method":"PUT","url":"="+M+"/api/recipes/{{ $json.slug }}/image",**AUTH,"sendBody":True,"contentType":"multipart-form-data",
   "bodyParameters":{"parameters":[{"parameterType":"formBinaryData","name":"image","inputDataFieldName":"photo"},{"name":"extension","value":"={{ $json.ext }}"}]},
   "options":{"timeout":120000}},"name":"Upload photo","type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":[X(44),-1100],**CONT},
 code("Photo uploaded","photo_uploaded.js",[X(45),-1100]),
 ifn("Tag photo?","={{ $json.tagIt === true }}",[X(46),-1100]),
 http("Add photo tag",[X(47),-1150],"="+M+"/api/recipes/{{ $json.slug }}",method="PATCH",body="={{ JSON.stringify({ tags: $json.tags }) }}",timeout=60000,**CONT),
 code("Photo done","photo_done.js",[X(48),-1000]),
 code("Record saved","record_saved.js",[X(49),-900]),
 ifn("Scan photo?","={{ $('Check saves').first().json.photoMode === 'scan' }}",[X(25),-1150]),
 ifn("Preview scan photo?","={{ $json.scanned === true && $json.multi !== true && ['pdf', 'image'].includes($json.kind) }}",[X(15),-620]),
 code("Photo job","photo_job.js",[X(26),-1400]),
 drive("Download scan",[X(27),-1400],{"resource":"file","operation":"download","fileId":fid("={{ $('Photo job').first().json.fileId }}"),"options":{}},**CONT),
 ifn("Scan is PDF?","={{ $('Photo job').first().json.kind === 'pdf' }}",[X(28),-1400]),
 stirling("Scan pages to images",[X(29),-1500],"/api/v1/convert/pdf/img",[("imageFormat","jpg"),("singleOrMultiple","multiple"),("colorType","color"),("dpi","200")],"file",timeout=300000),
 ifn("Scan zipped?","={{ /zip|octet-stream/i.test(($binary.data || {}).mimeType || '') || /\\.zip$/i.test(($binary.data || {}).fileName || '') }}",[X(30),-1500]),
 {"parameters":{"operation":"decompress","binaryPropertyName":"data","outputPrefix":"page_"},"name":"Unzip scan pages","type":"n8n-nodes-base.compression","typeVersion":1.1,"position":[X(31),-1550],**CONT},
 code("Find photo","find_photo.js",[X(32),-1400]),
 ifn("Any pages?","={{ $json.noPages !== true }}",[X(33),-1400]),
 {"parameters":{"method":"POST","url":"http://your-server:11434/api/chat","sendHeaders":True,"headerParameters":{"parameters":[{"name":"Content-Type","value":"application/json"}]},
   "sendBody":True,"contentType":"binaryData","inputDataFieldName":"request","options":{"batching":{"batch":{"batchSize":1,"batchInterval":500}},"timeout":600000}},"name":"Ask vision model (find photo)","type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":[X(34),-1450],"alwaysOutputData":True,**CONT},
 code("Choose photo area","choose_area.js",[X(35),-1400]),
 ifn("Area found?","={{ $json.found === true }}",[X(36),-1400]),
 {"parameters":{"operation":"crop","dataPropertyName":"photo","width":"={{ $json.w }}","height":"={{ $json.h }}","positionX":"={{ $json.x }}","positionY":"={{ $json.y }}",
   "options":{"destinationKey":"photo","format":"jpeg","quality":90,"fileName":"photo.jpg"}},"name":"Cut out photo","type":"n8n-nodes-base.editImage","typeVersion":1,"position":[X(37),-1450],**CONT},
 code("Check cut photo","check_cut.js",[X(38),-1450]),
 ifn("Ready to check?","={{ $json.skip !== true }}",[X(39),-1450]),
 {"parameters":{"method":"POST","url":"http://your-server:11434/api/chat","sendHeaders":True,"headerParameters":{"parameters":[{"name":"Content-Type","value":"application/json"}]},
   "sendBody":True,"contentType":"binaryData","inputDataFieldName":"request","options":{"batching":{"batch":{"batchSize":1,"batchInterval":500}},"timeout":600000}},"name":"Ask vision model (check photo)","type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":[X(40),-1500],"alwaysOutputData":True,**CONT},
 code("Scan photo result","scan_result.js",[X(41),-1400]),
 ifn("Use cut photo?","={{ $json.found === true && $json.preview !== true }}",[X(42),-1400]),
 ifn("Scan preview?","={{ $json.preview === true }}",[X(43),-1300]),
]
c=lambda *t:{"main":[[{"node":x,"type":"main","index":0} for x in ts] for ts in t]}
conn={"Every night":c(["Settings"]),"Start (manual)":c(["Settings"]),"Settings":c(["Get tag list"]),"Get tag list":c(["Get all recipes"]),
 "Get all recipes":c(["List Inbox files"]),"List Inbox files":c(["Choose files"]),"Choose files":c(["Loop Over Files"]),
 "Loop Over Files":c(["Make jobs"],["Has file?"]),"Has file?":c(["Google Doc?"],["Loop Over Files"]),
 "Google Doc?":c(["Download as text"],["Download file"]),"Download as text":c(["Read Doc text"]),"Read Doc text":c(["Doc text"]),"Doc text":c(["Plan recipes"]),
 "Download file":c(["Photo file?"]),"Photo file?":c(["Photo to PDF"],["Word or text file?"]),"Photo to PDF":c(["PDF ready"]),
 "Word or text file?":c(["Word to PDF"],["PDF ready"]),"Word to PDF":c(["PDF ready"]),"PDF ready":c(["PDF to text"]),"PDF to text":c(["Check text"]),
 "Check text":c(["Needs OCR?"]),"Needs OCR?":c(["Use vision model?"],["Plan recipes"]),"Use vision model?":c(["Pages to images"],["OCR"]),
 "Pages to images":c(["Zipped?"]),"Zipped?":c(["Unzip pages"],["Page images"]),"Unzip pages":c(["Page images"]),"Page images":c(["Got pages?"]),"Got pages?":c(["Ask vision model"],["Join pages"]),
 "Ask vision model":c(["Join pages"]),"Join pages":c(["Vision read it?"]),"Vision read it?":c(["Plan recipes"],["OCR"]),"OCR":c(["OCR to text"]),"OCR to text":c(["OCR text"]),"OCR text":c(["Plan recipes"]),
 "Plan recipes":c(["Several recipes possible?"]),"Several recipes possible?":c(["Ask Ollama (plan)"],["Loop Over Files"]),
 "Ask Ollama (plan)":c(["Read recipe list"]),"Read recipe list":c(["Loop Over Files"]),
 "Make jobs":c(["Loop Over Recipes"]),"Loop Over Recipes":c(["Group by file"],["Has recipe?"]),"Has recipe?":c(["Build extraction request"],["Loop Over Recipes"]),
 "Build extraction request":c(["Ready?"]),"Ready?":c(["Ask Ollama"],["Loop Over Recipes"]),"Ask Ollama":c(["Read recipe"]),"Read recipe":c(["Read OK?"]),
 "Read OK?":c(["Loop Over Recipes"],["Build extraction request (no thinking)"]),"Build extraction request (no thinking)":c(["Ask Ollama (no thinking)"]),
 "Ask Ollama (no thinking)":c(["Read recipe (retry)"]),"Read recipe (retry)":c(["Loop Over Recipes"]),
 "Group by file":c(["Loop Over Files to Save"]),"Loop Over Files to Save":c(["Final report"],["Has recipes?"]),"Has recipes?":c(["All read?"],["Loop Over Files to Save"]),
 "All read?":c(["Prepare recipes"],["Record read failure"]),"Record read failure":c(["Loop Over Files to Save"]),
 "Prepare recipes":c(["Save?"]),"Save?":c(["One item per recipe"],["Preview scan photo?"]),"Preview scan photo?":c(["Photo job"],["Record preview"]),"Record preview":c(["Loop Over Files to Save"]),
 "One item per recipe":c(["Create recipes"]),"Create recipes":c(["Add cross-links"]),"Add cross-links":c(["Fill in recipes"]),"Fill in recipes":c(["Check saves"]),
 "Check saves":c(["All saved?"]),"All saved?":c(["Move file"],["Undo"]),"Undo":c(["Anything to undo?"]),"Anything to undo?":c(["Delete recipe"],["Record save failure"]),
 "Delete recipe":c(["Record save failure"]),"Record save failure":c(["Loop Over Files to Save"]),
 "Move file":c(["Moved?"]),"Moved?":c(["File handled"],["Rename file"]),"Rename file":c(["File handled"]),"File handled":c(["Photo wanted?"]),
 "Photo wanted?":c(["Scan photo?"],["Record saved"]),"Scan photo?":c(["Photo job"],["Download PDF again"]),
 "Photo job":c(["Download scan"]),"Download scan":c(["Scan is PDF?"]),"Scan is PDF?":c(["Scan pages to images"],["Find photo"]),"Scan pages to images":c(["Scan zipped?"]),
 "Scan zipped?":c(["Unzip scan pages"],["Find photo"]),"Unzip scan pages":c(["Find photo"]),"Find photo":c(["Any pages?"]),"Any pages?":c(["Ask vision model (find photo)"],["Choose photo area"]),
 "Ask vision model (find photo)":c(["Choose photo area"]),"Choose photo area":c(["Area found?"]),"Area found?":c(["Cut out photo"],["Scan photo result"]),
 "Cut out photo":c(["Check cut photo"]),"Check cut photo":c(["Ready to check?"]),"Ready to check?":c(["Ask vision model (check photo)"],["Scan photo result"]),
 "Ask vision model (check photo)":c(["Scan photo result"]),"Scan photo result":c(["Use cut photo?"]),"Use cut photo?":c(["Upload photo"],["Scan preview?"]),
 "Scan preview?":c(["Record preview"],["Photo done"]),"Download PDF again":c(["Extract images"]),"Extract images":c(["Unzip"]),"Unzip":c(["Pick photo"]),
 "Pick photo":c(["Photo found?"]),"Photo found?":c(["Upload photo"],["Photo done"]),"Upload photo":c(["Photo uploaded"]),"Photo uploaded":c(["Tag photo?"]),
 "Tag photo?":c(["Add photo tag"],["Photo done"]),"Add photo tag":c(["Photo done"]),"Photo done":c(["Record saved"]),"Record saved":c(["Loop Over Files to Save"])}
names=[n['name'] for n in nodes]; assert len(set(names))==len(names)
for k,v in conn.items():
    assert k in names,k
    for o in v["main"]:
        for t in o: assert t["node"] in names,t
unconnected=[n for n in names if n not in conn and not any(t['node']==n for v in conn.values() for o in v['main'] for t in o)]
print('unconnected:',unconnected)
import sys; sys.path.insert(0,'..'); import add_alert
json.dump(add_alert.add({"nodes":nodes,"connections":conn,"pinData":{}},0,-220),open('drive_inbox_intake.json','w'),indent=2,ensure_ascii=False)
print(len(nodes),'nodes')
