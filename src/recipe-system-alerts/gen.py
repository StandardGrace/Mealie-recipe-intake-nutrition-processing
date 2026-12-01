import json, re
CONT={"onError":"continueRegularOutput"}
def code(n,f,pos): return {"parameters":{"jsCode":open(f).read()},"name":n,"type":"n8n-nodes-base.code","typeVersion":2,"position":pos}
def ifn(n,expr,pos): return {"parameters":{"conditions":{"options":{"caseSensitive":True,"leftValue":"","typeValidation":"loose"},"conditions":[{"id":re.sub(r'\W','_',n),"leftValue":expr,"rightValue":"","operator":{"type":"boolean","operation":"true","singleValue":True}}],"combinator":"and"},"options":{}},"name":n,"type":"n8n-nodes-base.if","typeVersion":2,"position":pos}
def wait(n,pos,wid): return {"parameters":{"amount":5,"unit":"minutes"},"name":n,"type":"n8n-nodes-base.wait","typeVersion":1.1,"position":pos,"webhookId":wid}
def kuma(n,pos): return {"parameters":{"url":"={{ $('Build messages').first().json.kuma }}","options":{"timeout":30000}},"name":n,"type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":pos,"alwaysOutputData":True,**CONT}
def discord(n,pos): return {"parameters":{"method":"POST","url":"={{ $('Build messages').first().json.hook }}","sendBody":True,"specifyBody":"json",
  "jsonBody":"={{ JSON.stringify({ username: 'n8n recipes', content: $('Build messages').first().json.discord }) }}","options":{"timeout":30000}},
  "name":n,"type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":pos,"alwaysOutputData":True,**CONT}
settings={"parameters":{"assignments":{"assignments":[
  {"id":"a1","name":"discordWebhookUrl","value":"","type":"string"},
  {"id":"a2","name":"kumaIntakeUrl","value":"","type":"string"},
  {"id":"a3","name":"kumaNightlyUrl","value":"","type":"string"},
  {"id":"a4","name":"kumaPhotosUrl","value":"","type":"string"}]},"options":{}},
  "name":"Alert settings","type":"n8n-nodes-base.set","typeVersion":3.4,"position":[260,0]}
note={"parameters":{"width":620,"height":440,"content":"## Recipe system alerts\nTells your Discord homelab channel when something goes wrong in **Drive Inbox intake**, **Nightly recipe care** or **Recipe photos**:\n- **A run crashes**: set this workflow as each one's **Error Workflow** (in that workflow's Settings).\n- **A run finishes with problems**: each workflow sends its Final report here at the end; problems go to Discord.\n- **A run never happens**: each finished run checks in with an Uptime Kuma push monitor, so Kuma alerts you when a night's check-in doesn't arrive.\n\nIf Discord or Kuma can't be reached (say, during the Sunday router reboot), it waits 5 minutes and tries once more.\n\n**Alert settings:** your Discord webhook link and the three Kuma push links. Kept here so re-importing the other workflows never wipes them.\n\n**Publish** this workflow: the other three reach it at its webhook, which only works once it's published.\n\n**Send a test alert**: click it to check Discord works."},
  "name":"How it works","type":"n8n-nodes-base.stickyNote","typeVersion":1,"position":[-40,-520]}
nodes=[note,
 {"parameters":{"httpMethod":"POST","path":"recipe-alerts","responseMode":"onReceived","options":{}},"name":"Run finished","type":"n8n-nodes-base.webhook","typeVersion":2,"position":[0,-160],"webhookId":"5cff5856-e3cc-43af-a88f-75877cb99a7c"},
 {"parameters":{},"name":"Workflow crashed","type":"n8n-nodes-base.errorTrigger","typeVersion":1,"position":[0,0]},
 {"parameters":{},"name":"Send a test alert","type":"n8n-nodes-base.manualTrigger","typeVersion":1,"position":[0,160]},
 settings,
 code("Build messages","build.js",[480,0]),
 ifn("Check in with Kuma?","={{ !!$json.kuma }}",[700,0]),
 kuma("Check in",[920,-100]),
 ifn("Checked in?","={{ !$json.error }}",[1140,-100]),
 wait("Wait 5 minutes (Kuma)",[1360,-20],"9a188683-47da-454e-8987-ebe82f3f68d5"),
 kuma("Check in again",[1580,-20]),
 ifn("Tell Discord?","={{ !!$('Build messages').first().json.discord }}",[1800,0]),
 discord("Send to Discord",[2020,-100]),
 ifn("Sent?","={{ !$json.error }}",[2240,-100]),
 wait("Wait 5 minutes (Discord)",[2460,-20],"3d1ba998-008c-4e19-b482-81cce4008a98"),
 discord("Send to Discord again",[2680,-20]),
]
c=lambda *t:{"main":[[{"node":x,"type":"main","index":0} for x in ts] for ts in t]}
conn={"Run finished":c(["Alert settings"]),"Workflow crashed":c(["Alert settings"]),"Send a test alert":c(["Alert settings"]),
 "Alert settings":c(["Build messages"]),"Build messages":c(["Check in with Kuma?"]),
 "Check in with Kuma?":c(["Check in"],["Tell Discord?"]),"Check in":c(["Checked in?"]),"Checked in?":c(["Tell Discord?"],["Wait 5 minutes (Kuma)"]),
 "Wait 5 minutes (Kuma)":c(["Check in again"]),"Check in again":c(["Tell Discord?"]),
 "Tell Discord?":c(["Send to Discord"],[]),"Send to Discord":c(["Sent?"]),"Sent?":c([],["Wait 5 minutes (Discord)"]),
 "Wait 5 minutes (Discord)":c(["Send to Discord again"])}
names=[n['name'] for n in nodes]; assert len(set(names))==len(names)
for k,v in conn.items():
    assert k in names,k
    for o in v["main"]:
        for t in o: assert t["node"] in names,t
json.dump({"name":"Recipe system alerts","nodes":nodes,"connections":conn,"pinData":{},"settings":{"executionOrder":"v1"}},open('recipe_alerts.json','w'),indent=2,ensure_ascii=False)
print(len(nodes),'nodes')
