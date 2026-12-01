// Work out what to send, whichever way this workflow was started:
// - "Run finished": one of the recipe workflows finished its nightly run. Check in with Uptime Kuma (so Kuma
//   knows it ran), and post to Discord if the run reported problems.
// - "Workflow crashed": a workflow that has this one as its Error Workflow stopped with an error.
// - "Send a test alert": a test message to Discord.
const s = $('Alert settings').first().json;
const get = n => { try { return $(n).first().json; } catch (e) { return null; } };
const crash = get('Workflow crashed'), run = get('Run finished'), test = get('Send a test alert');
const cut = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const hook = String(s.discordWebhookUrl || '').trim();
const KUMA = { 'Drive Inbox intake': s.kumaIntakeUrl, 'Nightly recipe care': s.kumaNightlyUrl, 'Recipe photos': s.kumaPhotosUrl };
let discord = null, kuma = null, what = '';
if (crash) {
  const ex = crash.execution || {}, tr = crash.trigger || {};
  const err = ex.error || tr.error || {};
  const wf = (crash.workflow || {}).name || 'A recipe workflow';
  discord = [`🔴 **${wf}** stopped with an error`,
    `Step: ${ex.lastNodeExecuted || (err.node && err.node.name) || 'unknown'}`,
    `Error: ${cut(err.message || err.description || 'no message', 600)}`,
    ex.url ? `Details: ${ex.url}` : ''].filter(Boolean).join('\n');
  what = `crash in ${wf}`;
} else if (run) {
  const b = run.body || {};
  const wf = String(b.workflow || 'A recipe workflow');
  const problems = Array.isArray(b.problems) ? b.problems.map(String).filter(Boolean) : [];
  const base = String(KUMA[wf] || '').trim().split('?')[0];
  if (base) kuma = `${base}?status=up&msg=${encodeURIComponent(cut(problems.length ? `finished with ${problems.length} problem(s)` : 'OK', 90))}&ping=`;
  if (problems.length) {
    const lines = problems.slice(0, 12).map(p => `- ${cut(p, 260)}`);
    if (problems.length > 12) lines.push(`- …and ${problems.length - 12} more (see the run's Final report in n8n)`);
    discord = [`⚠️ **${wf}** finished with problems`, cut(b.summary, 400), ...lines].filter(Boolean).join('\n');
  }
  what = `${wf} finished${problems.length ? ` with ${problems.length} problem(s)` : ' fine'}${base ? '' : ' (no Kuma link set for it in Alert settings)'}`;
} else if (test) {
  discord = '✅ Test alert from n8n: recipe failure alerts reach this channel.';
  what = 'test alert';
}
if (discord) discord = cut(discord, 1900);
if (discord && !hook) { what += ' - NOT sent to Discord: discordWebhookUrl is empty in Alert settings'; discord = null; }
return { json: { what, discord, kuma, hook } };
