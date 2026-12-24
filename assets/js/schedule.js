/*!
 * AI Center · schedule.js
 * Cron expressions and schedule format, shared by the app (browser) and the CLI (Node). No side effects.
 * A schedule is library/schedules/<id>.schedule.json; cli/schedules.mjs turns it on and runs it.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./core.js') : root.AIC.core);
  if (node) module.exports = api;
  root.AIC = root.AIC || {};
  root.AIC.schedule = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  const FIELDS = [
    { key: 'minute', min: 0, max: 59 }, { key: 'hour', min: 0, max: 23 }, { key: 'day', min: 1, max: 31 },
    { key: 'month', min: 1, max: 12, names: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], base: 1 },
    { key: 'weekday', min: 0, max: 7, names: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], base: 0 }
  ];
  const MACROS = { '@hourly': '0 * * * *', '@daily': '0 0 * * *', '@weekly': '0 0 * * 0', '@monthly': '0 0 1 * *' };
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MAX_INTERVALS = 1500;

  /** «0 9 * * 1-5» → { minute: [0], hour: [9], day: null, month: null, weekday: [1,2,3,4,5] }; null = any value. */
  function parseCron(expr) {
    const text = String(expr || '').trim().toLowerCase();
    const parts = (MACROS[text] || text).split(/\s+/);
    if (parts.length !== 5) throw new Error('A cron expression has 5 fields: minute hour day month weekday (e.g. «0 9 * * 1-5»)');
    const out = {};
    FIELDS.forEach((f, i) => {
      const bad = () => new Error(`Invalid ${f.key} in the cron expression: «${parts[i]}»`);
      const num = (s) => {
        const n = f.names ? f.names.indexOf(s) : -1;
        if (n >= 0) return n + f.base;
        if (!/^\d+$/.test(s)) throw bad();
        const v = Number(s);
        if (v < f.min || v > f.max) throw bad();
        return v;
      };
      const set = new Set();
      parts[i].split(',').forEach((piece) => {
        const m = piece.match(/^([^/]+)(?:\/(\d+))?$/);
        if (!m) throw bad();
        const step = m[2] === undefined ? 1 : Number(m[2]);
        if (!step) throw bad();
        let from; let to;
        if (m[1] === '*') { from = f.min; to = f.key === 'weekday' ? 6 : f.max; }
        else if (m[1].includes('-')) { const r = m[1].split('-'); if (r.length !== 2) throw bad(); from = num(r[0]); to = num(r[1]); if (from > to) throw bad(); }
        else { from = num(m[1]); to = m[2] === undefined ? from : f.max; }
        for (let v = from; v <= to; v += step) set.add(f.key === 'weekday' ? v % 7 : v);
      });
      out[f.key] = parts[i] === '*' ? null : Array.from(set).sort((a, b) => a - b);
    });
    return out;
  }
  const allows = (list, v) => !list || list.includes(v);
  /** As in cron: with both day and weekday set, either one is enough. */
  const dayMatches = (c, d) => c.day && c.weekday ? c.day.includes(d.getDate()) || c.weekday.includes(d.getDay()) : allows(c.day, d.getDate()) && allows(c.weekday, d.getDay());
  /** Next run after `from` in local time, or null when the date never comes (30 February). */
  function nextRun(expr, from) {
    const c = typeof expr === 'string' ? parseCron(expr) : expr;
    const start = from ? new Date(from) : new Date();
    const hours = c.hour || Array.from({ length: 24 }, (_, i) => i); const minutes = c.minute || Array.from({ length: 60 }, (_, i) => i);
    for (let i = 0; i <= 366 * 8; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      if (!allows(c.month, d.getMonth() + 1) || !dayMatches(c, d)) continue;
      for (const h of hours) for (const m of minutes) {
        const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
        if (t > start && t.getHours() === h) return t; // an hour skipped by daylight saving does not exist
      }
    }
    return null;
  }
  /** launchd StartCalendarInterval entries. */
  function launchdIntervals(expr) {
    const c = parseCron(expr);
    const build = (day, weekday) => {
      let list = [{}];
      [['Month', c.month], ['Day', day], ['Weekday', weekday], ['Hour', c.hour], ['Minute', c.minute]].forEach(([k, values]) => {
        if (values) list = list.flatMap((o) => values.map((v) => Object.assign({}, o, { [k]: v })));
        if (list.length > MAX_INTERVALS) throw new Error('That cron expression is too detailed for launchd: use fewer values');
      });
      return list;
    };
    return c.day && c.weekday ? [...build(c.day, null), ...build(null, c.weekday)] : build(c.day, c.weekday);
  }
  function describeCron(expr) {
    let c; try { c = parseCron(expr); } catch (e) { return ''; }
    const pad = (n) => String(n).padStart(2, '0');
    let when;
    if (c.minute && c.hour && c.minute.length * c.hour.length <= 4) when = 'at ' + c.hour.flatMap((x) => c.minute.map((m) => pad(x) + ':' + pad(m))).join(', ');
    else if (c.minute && c.minute.length === 1 && !c.hour) when = `every hour at :${pad(c.minute[0])}`;
    else return 'Custom schedule';
    const wd = c.weekday && c.weekday.join();
    let day = 'Every day';
    if (c.month) return 'Custom schedule';
    if (c.day && c.weekday) return 'Custom schedule';
    if (wd === '1,2,3,4,5') day = 'Monday to Friday';
    else if (wd) day = c.weekday.map((d) => DAYS[d]).join(', ');
    else if (c.day) day = 'Day ' + c.day.join(', ') + ' of each month';
    return `${day} ${when}`;
  }

  const PROVIDERS = ['claude-code', 'copilot', 'codex', 'ollama', 'anthropic', 'openai', 'azure'];
  /** launchd does not see the variables of the shell, and keys are never written to disk. */
  const NEEDS_KEY = ['anthropic', 'openai', 'azure'];
  const NOTIFY = ['always', 'problems', 'never'];
  const validId = (id) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(String(id || '')) && String(id).length <= 60;

  /** Clean copy with only known fields. */
  function normalize(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const s = (k) => String(r[k] == null ? '' : r[k]).trim();
    const o = { name: s('name') };
    if (s('skill')) { o.skill = s('skill'); o.action = s('action') || 'improve'; } else o.workflow = s('workflow');
    o.cron = s('cron');
    if (o.workflow !== undefined) {
      o.inputs = {};
      Object.keys(r.inputs && typeof r.inputs === 'object' ? r.inputs : {}).forEach((k) => { const v = r.inputs[k]; if (v != null && String(v).trim()) o.inputs[k] = String(v); });
    }
    o.provider = s('provider') || 'claude-code';
    ['model', 'judgeModel', 'cwd'].forEach((k) => { if (s(k)) o[k] = s(k); });
    if (r.forceModel === true && o.model) o.forceModel = true;
    o.autoApprove = r.autoApprove === true;
    o.maxMinutes = r.maxMinutes == null || r.maxMinutes === '' ? 120 : Number(r.maxMinutes);
    o.notify = s('notify') || 'always';
    return o;
  }
  function validate(lib, id, raw) {
    const o = normalize(raw); const issues = [];
    const err = (msg) => issues.push({ level: 'error', msg }); const warn = (msg) => issues.push({ level: 'warn', msg });
    if (!validId(id)) err('The id uses lowercase letters, numbers and hyphens.');
    try {
      if (!nextRun(o.cron)) err('That date never comes.');
      launchdIntervals(o.cron);
    } catch (e) { err(e.message); }
    if (!PROVIDERS.includes(o.provider)) err(`Unknown engine «${o.provider}»: ${PROVIDERS.join(', ')}.`);
    if (!NOTIFY.includes(o.notify)) err(`notify must be ${NOTIFY.join(', ')}.`);
    if (!Number.isInteger(o.maxMinutes) || o.maxMinutes < 1 || o.maxMinutes > 1440) err('The time limit must be between 1 and 1440 minutes.');
    if (o.skill) {
      const sk = lib.items.find((i) => i.type === 'skill' && i.id === o.skill);
      if (!sk) err(`Skill not found: ${o.skill}`);
      else if (!sk._files || !sk._files['evals/evals.json']) err(`«${o.skill}» has no evaluation cases.`);
      if (!['eval', 'improve'].includes(o.action)) err('The action of a skill is eval or improve.');
      if (o.action === 'improve') warn(o.autoApprove ? 'The improved skill is saved without anyone reviewing it.' : 'The improved skill waits for you: you decide whether to save it.');
    } else {
      const wf = lib.items.find((i) => i.type === 'workflow' && i.id === o.workflow);
      if (!wf) err(o.workflow ? `Workflow not found: ${o.workflow}` : 'Choose a workflow.');
      else {
        const bad = C.validateWorkflow(lib, wf).filter((i) => i.level === 'error');
        if (bad.length) err('The workflow has errors: ' + bad.map((b) => b.msg).join(' '));
        wf.inputs.filter((i) => i.required && !o.inputs[i.name]).forEach((i) => err(`Missing input: ${i.label || i.name}.`));
        Object.keys(o.inputs).filter((k) => !wf.inputs.some((i) => i.name === k)).forEach((k) => warn(`The workflow has no input «${k}».`));
        const reviews = wf.nodes.filter((n) => n.type === 'human').length;
        if (reviews) warn(o.autoApprove ? `${reviews} human review(s) will be approved without anyone looking.` : `The run stops at each of its ${reviews} human review(s) and goes on when you answer.`);
      }
      if (['claude-code', 'copilot', 'codex'].includes(o.provider)) warn('The AI can edit files and run commands in the working folder with nobody watching.');
    }
    return issues;
  }
  /** Arguments for cli/aic.mjs. «--key=value» so that no value can be taken as another option. */
  function commandArgs(raw) {
    const o = normalize(raw); const a = o.skill ? [o.action, o.skill] : ['run', o.workflow];
    Object.keys(o.inputs || {}).forEach((k) => a.push(`--input=${k}=${o.inputs[k]}`));
    a.push('--provider=' + o.provider);
    if (o.model) a.push('--model=' + o.model);
    if (o.judgeModel && o.skill) a.push('--judge-model=' + o.judgeModel);
    if (o.cwd && !o.skill) a.push('--cwd=' + o.cwd);
    if (o.forceModel && !o.skill) a.push('--force-model');
    if (o.autoApprove) a.push('--auto-approve');
    return a;
  }
  const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  /** LaunchAgent property list. job: { label, args, cwd, env, log, cron } */
  function plist(job) {
    const str = (s) => `<string>${xml(s)}</string>`;
    return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>${str(job.label)}
  <key>ProgramArguments</key>
  <array>${job.args.map((a) => '\n    ' + str(a)).join('')}
  </array>
  <key>WorkingDirectory</key>${str(job.cwd)}
  <key>EnvironmentVariables</key>
  <dict>${Object.keys(job.env).map((k) => `\n    <key>${xml(k)}</key>${str(job.env[k])}`).join('')}
  </dict>
  <key>StandardOutPath</key>${str(job.log)}
  <key>StandardErrorPath</key>${str(job.log)}
  <key>StartCalendarInterval</key>
  <array>${launchdIntervals(job.cron).map((o) => `\n    <dict>${Object.keys(o).map((k) => `<key>${k}</key><integer>${o[k]}</integer>`).join('')}</dict>`).join('')}
  </array>
</dict>
</plist>
`;
  }
  return { PROVIDERS, NEEDS_KEY, NOTIFY, MACROS, parseCron, nextRun, launchdIntervals, describeCron, validId, normalize, validate, commandArgs, plist };
});
