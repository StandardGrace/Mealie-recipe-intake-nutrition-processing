# Adds the end-of-run alert step to a workflow's gen.py output (called at the end of each gen.py).
import json, re
ALERT_URL = "http://localhost:5678/webhook/recipe-alerts"
def add(doc, dx=0, dy=-220):
    nodes = doc["nodes"]; conn = doc["connections"]
    byname = {n["name"]: n for n in nodes}
    fr = byname["Final report"]["position"]
    pos = [[fr[0] + dx, fr[1] + dy], [fr[0] + dx + 220, fr[1] + dy], [fr[0] + dx + 440, fr[1] + dy]]
    for p in pos:
        for n in nodes:
            if n["type"].endswith("stickyNote"): continue
            if abs(n["position"][0] - p[0]) < 150 and abs(n["position"][1] - p[1]) < 90:
                raise SystemExit(f"alert node at {p} would overlap {n['name']} {n['position']}")
    s = byname["Settings"]["parameters"]["assignments"]["assignments"]
    if not any(a["name"] == "alertUrl" for a in s):
        s.append({"id": "s_alert", "name": "alertUrl", "value": ALERT_URL, "type": "string"})
    nodes += [
      {"parameters": {"jsCode": open("alert.js").read()}, "name": "Alert summary", "type": "n8n-nodes-base.code", "typeVersion": 2, "position": pos[0]},
      {"parameters": {"conditions": {"options": {"caseSensitive": True, "leftValue": "", "typeValidation": "loose"}, "conditions": [{"id": "Send_alert_", "leftValue": "={{ $json.send === true }}", "rightValue": "", "operator": {"type": "boolean", "operation": "true", "singleValue": True}}], "combinator": "and"}, "options": {}},
       "name": "Send alert?", "type": "n8n-nodes-base.if", "typeVersion": 2, "position": pos[1]},
      {"parameters": {"method": "POST", "url": "={{ $('Settings').first().json.alertUrl }}", "sendBody": True, "specifyBody": "json",
        "jsonBody": "={{ JSON.stringify({ workflow: $json.workflow, summary: $json.summary, problems: $json.problems }) }}", "options": {"timeout": 30000}},
       "name": "Send to alerts", "type": "n8n-nodes-base.httpRequest", "typeVersion": 4.2, "position": pos[2], "onError": "continueRegularOutput"}]
    c = lambda *t: {"main": [[{"node": x, "type": "main", "index": 0} for x in ts] for ts in t]}
    assert "Final report" not in conn
    conn["Final report"] = c(["Alert summary"]); conn["Alert summary"] = c(["Send alert?"]); conn["Send alert?"] = c(["Send to alerts"], [])
    return doc
