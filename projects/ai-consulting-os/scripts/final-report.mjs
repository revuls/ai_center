#!/usr/bin/env node
// Gathers the deliverables of one client in a single HTML report, without AI: it copies what the files say and never fills gaps.
// node final-report.mjs <client folder> [out.html] [--lang en|es]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkFiles } from './validate-contract.mjs';

const TEXT = {
  en: {
    title: 'Final report', draft: 'Draft to review. It gathers the files of AI Consulting OS as they are and does not record who approved each one: confirm it before sharing.',
    confidential: 'Contains information marked as confidential.', generated: 'Generated on', glance: 'At a glance', stage: 'Stage', state: 'State', done: 'Included', missing: 'Not done yet', invalid: 'Included, with errors of form (see the annex)',
    client: 'Client and objectives', today: 'How the work is done today', opps: 'Opportunities', design: 'Solutions and risks', roadmap: 'Roadmap', inis: 'Initiatives', improve: 'What goes on', annex: 'Annex',
    objective: 'Objective', baseline: 'Today', target: 'Target', owner: 'Owner', problems: 'Problems', problem: 'Problem', affects: 'Affects', process: 'Process', processes: 'Processes found', outcome: 'Result', basis: 'Certainty', task: 'Task', role: 'Role', system: 'System', volume: 'Volume', time: 'Hours per period',
    waits: 'Waits', after: 'After', waitsFor: 'Waits for', howLong: 'How long', exceptions: 'Exceptions', when: 'When', then: 'What is done', bottlenecks: 'Bottlenecks', effect: 'Effect', cause: 'Possible cause', capacity: 'Load by role', needed: 'Hours needed', available: 'Hours available', load: 'Load',
    order: 'Order', opportunity: 'Opportunity', type: 'Type', proposal: 'Proposal', first: 'First step', chosen: 'Chosen option', options: 'Other options considered', control: 'What people control', decides: 'decides', fails: 'If it fails', pilot: 'Pilot', stopIf: 'Stop if', successIf: 'It works if', riskVerdict: 'Risk verdict', accepts: 'Accepts the risks', specialist: 'Questions for a specialist',
    risk: 'Risk', level: 'Level', controlAction: 'Control', whenControl: 'When', wave: 'Wave', goal: 'Goal', decision: 'Decision', conditions: 'Conditions to start', dependsOn: 'Depends on', size: 'Size', leftOut: 'Left out', initiative: 'Initiative', verdict: 'Pilot', value: 'Measured result', next: 'Next step',
    plan: 'Plan', step: 'Step', phase: 'Phase', approval: 'Approves', doneWhen: 'Done when', dates: 'Dates', wayBack: 'Way back', kpis: 'KPIs', kpi: 'KPI', tests: 'Acceptance tests', test: 'Test', severity: 'Severity', expected: 'Expected', observed: 'Observed', result: 'Result', added: 'Added after the pilot: not agreed beforehand', toSolve: 'To solve',
    measured: 'Value measured', before: 'Before', afterCol: 'After', change: 'Change', causes: 'Other possible causes', benefit: 'Benefit', quantity: 'Quantity', money: 'Money per year (client currency)', cost: 'Cost', amount: 'Amount (client currency)', return: 'Return', costsComplete: 'Costs complete', roi: 'Return on investment, first year', payback: 'Payback (months)', tco: 'Cost of ownership, 3 years', net: 'Net result, first year',
    reason: 'Reason', signals: 'New problems to study', signal: 'Problem', goes: 'Goes to', questions: 'Open questions', questionsNote: 'Taken from all the files. A later stage may already have answered some of them.', question: 'Question', ask: 'Ask', blocking: 'Blocks', files: 'Files used', file: 'File', errors: 'Errors of form', sources: 'Sources', source: 'Source', kindCol: 'Type', date: 'Date', certainty: 'How to read the certainty: «fact» is in a document or record, or two independent sources agree; «reported» is what one person says; «hypothesis» is deduced by the AI and must be asked. The literal quotes are in the JSON files.',
    levels: 'Level = likelihood × impact, from 1 to 9. Risks of level 6 or more, or that must be controlled before the pilot, are listed; the rest are in risk-assessment.json.', rest: 'more risks in the file', none: 'None', noValue: 'Not measured', noPilot: 'Not evaluated', period: 'Period', contents: 'Contents', unmet: 'target not met',
  },
  es: {
    title: 'Informe final', draft: 'Borrador para revisar. Reúne los archivos de AI Consulting OS tal como están y no registra quién aprobó cada uno: confírmalo antes de compartirlo.',
    confidential: 'Contiene información marcada como confidencial.', generated: 'Generado el', glance: 'De un vistazo', stage: 'Etapa', state: 'Estado', done: 'Incluida', missing: 'Sin hacer', invalid: 'Incluida, con errores de forma (ver el anexo)',
    client: 'Cliente y objetivos', today: 'Cómo se trabaja hoy', opps: 'Oportunidades', design: 'Soluciones y riesgos', roadmap: 'Hoja de ruta', inis: 'Iniciativas', improve: 'Qué sigue adelante', annex: 'Anexo',
    objective: 'Objetivo', baseline: 'Hoy', target: 'Meta', owner: 'Responsable', problems: 'Problemas', problem: 'Problema', affects: 'Afecta a', process: 'Proceso', processes: 'Procesos encontrados', outcome: 'Resultado', basis: 'Certeza', task: 'Tarea', role: 'Rol', system: 'Sistema', volume: 'Volumen', time: 'Horas por periodo',
    waits: 'Esperas', after: 'Después de', waitsFor: 'Espera a', howLong: 'Cuánto', exceptions: 'Excepciones', when: 'Cuándo', then: 'Qué se hace', bottlenecks: 'Cuellos de botella', effect: 'Efecto', cause: 'Causa posible', capacity: 'Carga por rol', needed: 'Horas necesarias', available: 'Horas disponibles', load: 'Carga',
    order: 'Orden', opportunity: 'Oportunidad', type: 'Tipo', proposal: 'Propuesta', first: 'Primer paso', chosen: 'Opción elegida', options: 'Otras opciones estudiadas', control: 'Qué controlan las personas', decides: 'decide', fails: 'Si falla', pilot: 'Piloto', stopIf: 'Parar si', successIf: 'Funciona si', riskVerdict: 'Veredicto de riesgos', accepts: 'Acepta los riesgos', specialist: 'Preguntas para un especialista',
    risk: 'Riesgo', level: 'Nivel', controlAction: 'Control', whenControl: 'Cuándo', wave: 'Oleada', goal: 'Objetivo', decision: 'Decisión', conditions: 'Condiciones para empezar', dependsOn: 'Depende de', size: 'Tamaño', leftOut: 'Se queda fuera', initiative: 'Iniciativa', verdict: 'Piloto', value: 'Resultado medido', next: 'Siguiente paso',
    plan: 'Plan', step: 'Paso', phase: 'Fase', approval: 'Autoriza', doneWhen: 'Terminado cuando', dates: 'Fechas', wayBack: 'Vuelta atrás', kpis: 'Indicadores', kpi: 'Indicador', tests: 'Pruebas de aceptación', test: 'Prueba', severity: 'Gravedad', expected: 'Esperado', observed: 'Observado', result: 'Resultado', added: 'Añadida después del piloto: no estaba acordada', toSolve: 'Por resolver',
    measured: 'Valor medido', before: 'Antes', afterCol: 'Después', change: 'Cambio', causes: 'Otras causas posibles', benefit: 'Beneficio', quantity: 'Cantidad', money: 'Dinero al año (moneda del cliente)', cost: 'Coste', amount: 'Importe (moneda del cliente)', return: 'Retorno', costsComplete: 'Costes completos', roi: 'Retorno de la inversión, primer año', payback: 'Recuperación (meses)', tco: 'Coste total, 3 años', net: 'Resultado neto, primer año',
    reason: 'Motivo', signals: 'Problemas nuevos que estudiar', signal: 'Problema', goes: 'Va a', questions: 'Preguntas abiertas', questionsNote: 'Recogidas de todos los archivos. Puede que una etapa posterior ya haya respondido alguna.', question: 'Pregunta', ask: 'Preguntar a', blocking: 'Bloquea', files: 'Archivos usados', file: 'Archivo', errors: 'Errores de forma', sources: 'Fuentes', source: 'Fuente', kindCol: 'Tipo', date: 'Fecha', certainty: 'Cómo leer la certeza: «hecho» está en un documento o registro, o coinciden dos fuentes independientes; «lo dice una persona» hay que contrastarlo; «hipótesis» lo deduce la IA y hay que preguntarlo. Las citas literales están en los archivos JSON.',
    levels: 'Nivel = probabilidad × impacto, de 1 a 9. Aparecen los riesgos de nivel 6 o más y los que hay que controlar antes del piloto; los demás están en risk-assessment.json.', rest: 'riesgos más en el archivo', none: 'Ninguno', noValue: 'Sin medir', noPilot: 'Sin evaluar', period: 'Periodo', contents: 'Contenido', unmet: 'meta incumplida',
  },
};
// Closed values of the contract. In English the value itself is readable once the underscores are gone
const ES = {
  fact: 'hecho', reported: 'lo dice una persona', hypothesis: 'hipótesis', yes: 'sí', no: 'no', unknown: 'sin confirmar', process_change: 'cambio de proceso', automation: 'automatización', integration: 'integración', ai: 'IA', no_new_technology: 'sin tecnología nueva',
  candidate: 'candidata', measure_first: 'medir antes', review_risk_first: 'revisar antes el riesgo', later: 'más adelante', can_start: 'puede empezar', start_with_conditions: 'empezar con condiciones', do_not_start: 'no empezar',
  before_pilot: 'antes del piloto', during_pilot: 'durante el piloto', small: 'pequeña', medium: 'mediana', large: 'grande', prepare: 'preparar', build: 'construir', pilot: 'piloto', decide: 'decidir', extend: 'ampliar', blocking: 'imprescindible', minor: 'menor', pass: 'pasa', fail: 'falla', not_tested: 'sin probar',
  accept: 'aceptar', accept_with_conditions: 'aceptar con condiciones', not_enough_evidence: 'faltan pruebas', reject: 'rechazar', improved: 'mejora', worse: 'empeora', no_clear_change: 'sin cambio claro', not_comparable: 'no comparable', agreed: 'acordada', proposed: 'propuesta', none: 'sin meta', not_agreed: 'meta sin acordar', no_target: 'sin meta',
  capacity: 'capacidad', cash: 'dinero', quality: 'calidad', once: 'una vez', yearly: 'al año', calculated: 'calculado', not_calculable: 'no calculable', stop: 'parar', adjust: 'ajustar', measure_more: 'medir más', keep: 'mantener', result: 'resultado', process: 'proceso', guardrail: 'límite', partial: 'quedan preguntas', complete: 'completo', blocked: 'bloqueado',
  new_problem: 'problema nuevo', side_effect: 'efecto secundario', drift: 'desviación', document: 'documento', interview: 'entrevista', request: 'petición', measurement: 'medición', month: 'mes', week: 'semana', day: 'día', year: 'año',
};
const STAGES = [['WF-01', 'client'], ['WF-02', 'today'], ['WF-03', 'today'], ['WF-04', 'opps'], ['WF-05', 'design'], ['WF-06', 'roadmap'], ['WF-07', 'plan'], ['WF-08', 'tests'], ['WF-09', 'measured'], ['WF-10', 'improve']];

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const list = (v) => (Array.isArray(v) ? v.filter((x) => x !== null && x !== undefined) : []);
const words = (s) => new Set(String(s).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []);
const alike = (a, b) => { const x = words(a); const y = words(b); const both = [...x].filter((w) => y.has(w)).length; return both >= 0.5 * Math.max(1, Math.min(x.size, y.size)); };

export function readDeliverables(dir) {
  const files = []; const unread = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((f) => {
    const full = path.join(d, f.name); const rel = path.relative(dir, full).split(path.sep).join('/');
    if (f.isDirectory()) return walk(full);
    if (!f.name.endsWith('.json')) return undefined;
    let env; try { env = JSON.parse(fs.readFileSync(full, 'utf8')); } catch (e) { unread.push(rel); return undefined; }
    if (env && typeof env === 'object' && String(env.contract).startsWith('aicos/') && env.data && typeof env.data === 'object') files.push({ file: rel, dir: path.posix.dirname(rel), wf: String(env.workflow).slice(0, 5).toUpperCase(), env, data: env.data });
    return undefined;
  });
  walk(dir);
  files.sort((a, b) => (a.wf < b.wf ? -1 : a.wf > b.wf ? 1 : a.file < b.file ? -1 : 1));
  const clients = [...new Set(files.map((f) => f.env.client_id))];
  if (!files.length) throw new Error('No AI-COS deliverables found in ' + dir);
  if (clients.length > 1) throw new Error('The folder mixes clients (' + clients.join(', ') + '): use one folder per client');
  return { client: clients[0], files, unread };
}

export function finalReport({ client, files, unread = [] }, { lang = 'en', date = new Date(), problems = {} } = {}) {
  const t = TEXT[lang]; if (!t) throw new Error('Language not available: ' + lang);
  const label = (v) => esc(v === null || v === undefined || v === '' ? '—' : (lang === 'es' && Object.hasOwn(ES, v) ? ES[v] : String(v).replace(/_/g, ' ')));
  const num = (v) => v.toLocaleString(lang === 'es' ? 'es-ES' : 'en-GB');
  const val = (v) => {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v === 'number') return num(v);
    if (Array.isArray(v)) return v.map(val).join(', ') || '—';
    if (typeof v === 'object') return 'min' in v && 'max' in v ? (v.min === v.max ? val(v.min) : `${val(v.min)}–${val(v.max)}`) : 'value' in v ? [val(v.value), v.unit, v.period && '/ ' + label(v.period)].filter(Boolean).map((x, i) => (i === 1 ? esc(x) : x)).join(' ') : esc(JSON.stringify(v));
    return esc(v);
  };
  const tag = (v, tone = '') => `<span class="tag ${tone}">${label(v)}</span>`;
  const TONE = { reject: 'bad', fail: 'bad', worse: 'bad', stop: 'bad', do_not_start: 'bad', no: '', accept: 'ok', pass: 'ok', improved: 'ok', extend: 'ok', keep: 'ok', can_start: 'ok' };
  const mark = (v) => tag(v, TONE[v] ?? 'mid');
  const unit = (v, u) => (v === null || v === undefined ? '—' : `${val(v)} ${esc(u ?? '')}`);
  const unmet = (m) => (m.target_met === 'no' ? ` <span class="tag bad">${esc(t.unmet)}</span>` : '');
  const table = (heads, rows) => (rows.length ? `<div class="scroll"><table><thead><tr>${heads.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '');
  const part = (title, html, level = 4) => (html ? `<h${level}>${esc(title)}</h${level}>${html}` : '');
  const bullets = (items) => (items.length ? `<ul>${items.map((i) => `<li>${i}</li>`).join('')}</ul>` : '');
  const fields = (pairs) => { const p = pairs.filter(([, v]) => v && v !== '—'); return p.length ? `<dl>${p.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : ''; };
  const named = (id, name) => `<b>${esc(id)}</b> ${esc(name ?? '')}`;
  const lead = (f) => (f && f.env.summary ? `<p class="lead">${esc(f.env.summary)}</p>` : '');
  const having = (key, test = () => true) => files.filter((f) => f.data[key] && test(f));

  const profile = having('objectives')[0]; const maps = having('department_id'); const processes = having('processes');
  const productivity = files.filter((f) => f.data.bottlenecks || f.data.capacity);
  const ranked = having('opportunities', (f) => list(f.data.opportunities).some((o) => o.priority));
  const designs = having('solutions'); const risks = having('risk_register'); const roadmap = having('initiatives')[0];
  const reviews = having('decisions').sort((a, b) => (a.file < b.file ? 1 : -1));
  const inInitiative = files.filter((f) => /^initiatives\/[^/]+$/.test(f.dir));
  const sections = []; const add = (id, title, html) => { if (html) sections.push({ id, title, html }); };

  // 1. Client
  if (profile) {
    const d = profile.data;
    add('client', t.client, lead(profile)
      + table([t.objective, t.baseline, t.target, t.owner, t.basis], list(d.objectives).map((o) => [named(o.id, o.text), val(o.baseline), val(o.target), val(o.owner), label(o.basis)]))
      + part(t.problems, table([t.problem, t.affects, t.basis], list(d.problems).map((p) => [named(p.id, p.text), val(p.affects), label(p.basis)])), 3));
  }

  // 2. Today
  const today = maps.map((m) => lead(m) + part(t.processes, table([t.process, t.outcome, t.owner, t.basis], list(m.data.process_candidates).map((p) => [named(p.id, p.name), val(p.outcome), val(p.owner), label(p.basis)])), 3)).join('')
    + processes.map((p) => {
      const root = list(p.data.processes).find((x) => x.level === 'process') || {};
      const names = new Map([...list(p.data.processes), ...list(p.data.tasks)].map((x) => [x.id, x.name]));
      return `<h3>${named(root.id || p.dir, root.name)}</h3>` + lead(p)
        + table([t.task, t.role, t.system, t.basis], list(p.data.tasks).map((x) => [named(x.id, x.name), val(x.role), val(x.system), label(x.basis)]))
        + part(t.waits, table([t.after, t.waitsFor, t.howLong, t.basis], list(p.data.waiting_points).map((w) => [esc(names.get(w.after) || w.after || '—'), val(w.waits_for), val(w.duration), label(w.basis)])))
        + part(t.exceptions, table([t.when, t.then, t.basis], list(p.data.exceptions).map((x) => [val(x.when), val(x.then), label(x.basis)])));
    }).join('')
    + productivity.map((p) => part(t.bottlenecks, table([t.effect, t.cause, t.basis], list(p.data.bottlenecks).map((b) => [`<b>${esc(b.id)}</b> ${val(b.effect)}`, val(b.cause), label(b.basis)])), 3)
      + part(t.capacity, table([t.role, t.needed, t.available, t.load, t.basis], list(p.data.capacity).map((c) => [val(c.role), val(c.hours_needed), val(c.hours_available), c.load_percent ? val(c.load_percent) + ' %' : '—', label(c.basis)])), 3)).join('');
  add('today', t.today, today);

  // 3. Opportunities
  add('opportunities', t.opps, ranked.map((f) => lead(f) + table([t.order, t.opportunity, t.type, t.proposal, t.first],
    [...list(f.data.opportunities)].sort((a, b) => (a.priority?.rank ?? 99) - (b.priority?.rank ?? 99)).map((o) => [val(o.priority?.rank), `${named(o.id, o.name)}<br><span class="soft">${val(o.change)}</span>`, label(o.type), label(o.priority?.decision), val(o.priority?.first_step)]))).join(''));

  // 4. Solutions and risks. The identifiers start again in each process, so each design looks only at the risks of its folder
  add('solutions', t.design, designs.map((f) => {
    const own = risks.find((r) => r.dir === f.dir); const register = list(own?.data.risk_register);
    const shown = register.filter((r) => r.level >= 6 || r.control?.when === 'before_pilot').sort((a, b) => b.level - a.level);
    return (designs.length > 1 ? `<h3>${esc(f.dir)}</h3>` : '') + lead(f) + list(f.data.solutions).map((s) => {
      const v = list(own?.data.verdicts).find((x) => x.solution === s.id);
      const pick = list(s.options).find((o) => o.chosen); const other = list(s.options).filter((o) => !o.chosen);
      return `<h3>${named(s.id, s.name)}</h3>` + fields([
        [t.chosen, pick && `${esc(pick.name)} ${tag(pick.kind)}<br><span class="soft">${val(pick.reason)}</span>`],
        [t.options, other.length && bullets(other.map((o) => esc(o.name)))],
        [t.control, list(s.human_control).length && bullets(list(s.human_control).map((h) => `<b>${val(h.role)}</b> ${t.decides}: ${val(h.decides)}`))],
        [t.fails, val(s.when_it_fails)], [t.pilot, val(s.pilot?.scope)], [t.successIf, val(s.pilot?.success_if)], [t.stopIf, val(s.pilot?.stop_if)],
        [t.riskVerdict, v && mark(v.verdict)], [t.accepts, v && val(v.accepts)], [t.specialist, v && bullets(list(v.specialist_review).map(val))]]);
    }).join('') + (own ? part(t.risk, `<p class="soft">${esc(t.levels)}</p>` + table([t.risk, t.level, t.controlAction, t.whenControl], shown.map((r) => [`<b>${esc(r.id)}</b> (${esc(r.parent ?? '—')}) ${val(r.text)}`, val(r.level), `${val(r.control?.action)}<br><span class="soft">${val(r.control?.role)}</span>`, label(r.control?.when)]))
      + (register.length > shown.length ? `<p class="soft">+ ${register.length - shown.length} ${esc(t.rest)}</p>` : ''), 3) : '');
  }).join(''));

  // 5. Roadmap
  const initiatives = new Map(list(roadmap?.data.initiatives).map((i) => [String(i.id).toUpperCase(), i]));
  if (roadmap) {
    add('roadmap', t.roadmap, lead(roadmap)
      + table([t.wave, t.goal, t.initiative, t.decision], list(roadmap.data.waves).map((w) => [val(w.wave), val(w.goal), val(w.initiatives), val(w.decision)]))
      + [...initiatives.values()].sort((a, b) => a.wave - b.wave || a.order - b.order).map((i) => `<h3>${named(i.id, i.name)}</h3>` + fields([[t.wave, val(i.wave)], [t.size, label(i.size)], [t.owner, val(i.owner_role)], [t.dependsOn, val(i.depends_on)], [t.doneWhen, val(i.done_when)], [t.stopIf, val(i.stop_if)],
        [t.conditions, bullets(list(i.entry_conditions).map((c) => `${val(c.what)} <span class="soft">(${val(c.role)})</span>`))]])).join('')
      + part(t.leftOut, bullets(list(roadmap.data.left_out).map((x) => (typeof x === 'object' ? val(x.reason ? `${x.solution ?? x.id ?? ''}: ${x.reason}` : x) : val(x)))), 3));
  }

  // 6. Initiatives: plan, KPIs, tests and value
  const ids = [...new Set([...inInitiative.map((f) => path.posix.basename(f.dir).toUpperCase()), ...reviews.flatMap((r) => list(r.data.decisions).map((d) => String(d.initiative).toUpperCase()))])].sort();
  const all = [...new Set([...initiatives.keys(), ...ids])];
  const state = new Map(all.map((id) => {
    const own = inInitiative.filter((f) => path.posix.basename(f.dir).toUpperCase() === id);
    return [id, { plan: own.find((f) => f.data.plan), kpis: own.find((f) => f.data.kpis), agreed: own.find((f) => f.data.tests && !f.data.acceptance), evaluation: own.find((f) => f.data.acceptance), values: own.filter((f) => f.data.measured), decision: reviews.flatMap((r) => list(r.data.decisions)).find((d) => String(d.initiative).toUpperCase() === id) }];
  }));
  add('initiatives', t.inis, all.filter((id) => { const s = state.get(id); return s.plan || s.kpis || s.agreed || s.evaluation || s.values.length; }).map((id) => {
    const s = state.get(id); const p = s.plan?.data.plan; let out = `<h3>${named(id, initiatives.get(id)?.name)}</h3>`;
    if (p) out += part(t.plan, fields([[t.goal, val(p.goal)], [t.wayBack, p.way_back && `${val(p.way_back.how)} <span class="soft">(${val(p.way_back.role)})</span>`]])
      + table([t.step, t.phase, t.role, t.approval, t.doneWhen, t.dates], list(p.steps).map((x) => [`<b>${val(x.n)}</b> ${val(x.name)}`, label(x.phase), val(x.role), val(x.approval), val(x.done_when), val(x.dates)])));
    if (s.kpis) out += part(t.kpis, table([t.kpi, t.type, t.baseline, t.target], list(s.kpis.data.kpis).map((k) => [named(k.id, k.name), label(k.kind), k.baseline?.value == null ? '—' : `${val(k.baseline.value)} ${esc(k.unit ?? '')}`, k.target?.value == null ? '—' : `${val(k.target.value)} ${esc(k.unit ?? '')} (${label(k.target.status)})`])));
    const judged = s.evaluation || s.agreed;
    if (judged) {
      const before = s.evaluation && s.agreed ? new Set(list(s.agreed.data.tests).map((x) => x.n)) : null; const a = s.evaluation?.data.acceptance;
      out += part(t.tests, (a ? fields([[t.verdict, mark(a.verdict)], [t.reason, val(a.reason)], [t.toSolve, bullets(list(a.conditions).map((c) => `${val(c.what)} <span class="soft">(${val(c.role)})</span>`))]]) : '')
        + table(s.evaluation ? [t.test, t.severity, t.expected, t.observed, t.result] : [t.test, t.severity, t.expected], list(judged.data.tests).map((x) => [`<b>${val(x.n)}</b> ${val(x.question)}${before && !before.has(x.n) ? `<br><em>${esc(t.added)}</em>` : ''}`, label(x.severity), val(x.expected), ...(s.evaluation ? [val(x.observed), mark(x.result)] : [])])));
    }
    s.values.forEach((f) => {
      const period = path.posix.basename(f.file, '.json').replace(/^value-/, '');
      out += part(`${t.measured} · ${period}`, lead(f) + table([t.kpi, t.before, t.afterCol, t.change, t.target, t.result], list(f.data.measured).map((m) => [named(m.id, m.name), unit(m.before, m.unit), unit(m.after, m.unit), m.change == null ? '—' : val(m.change) + (m.change_percent == null ? '' : ` (${val(m.change_percent)} %)`), m.target == null ? '—' : `${val(m.target)}${unmet(m)}`, mark(m.result)]))
        + part(t.causes, bullets(list(f.data.measured).flatMap((m) => list(m.other_causes).map((c) => `<b>${esc(m.id)}</b> ${val(c)}`))))
        + list(f.data.value).map((v) => table([t.benefit, t.type, t.quantity, t.money], list(v.benefits).map((b) => [val(b.what), label(b.kind), b.quantity == null ? '—' : `${val(b.quantity)} ${esc(b.unit ?? '')}`, b.amount_year == null ? '—' : val(b.amount_year)]))
          + table([t.cost, t.when, t.amount], list(v.costs).map((c) => [val(c.what), label(c.when), val(c.amount)]))
          + fields([[t.costsComplete, label(v.costs_complete)], [t.return, v.totals && `${tag(v.totals.status)} ${v.totals.why_not ? val(v.totals.why_not) : ''}`], ...(v.totals?.status === 'calculated' ? [[t.net, val(v.totals.net_first_year)], [t.roi, val(v.totals.roi_percent) + ' %'], [t.payback, val(v.totals.payback_months)], [t.tco, val(v.totals.tco_3_years)]] : [])])).join(''));
    });
    return out;
  }).join(''));

  // 7. What goes on
  add('next', t.improve, reviews.map((f) => `<h3>${esc(t.period)} ${esc(path.posix.basename(f.dir))}</h3>` + lead(f)
    + table([t.initiative, t.decision, t.reason, t.next, t.owner], list(f.data.decisions).map((d) => [val(d.initiative), mark(d.decision), val(d.reason), `${val(d.next_step?.what)}`, val(d.decides)]))
    + part(t.signals, table([t.signal, t.type, t.goes], list(f.data.signals).map((s) => [`<b>${esc(s.id)}</b> ${val(s.text)}`, label(s.kind), val(s.goes_to)])))).join(''));

  // Annex. The same question travels from file to file, sometimes with other words: one is kept, the latest
  const questions = [];
  files.forEach((f) => list(f.env.missing).forEach((q) => { const i = questions.findIndex((x) => x.id === q.id && alike(x.question, q.question)); if (i >= 0) questions[i] = q; else questions.push(q); }));
  questions.sort((a, b) => Number(!!b.blocking) - Number(!!a.blocking));
  const sources = new Map(); files.forEach((f) => list(f.env.sources).forEach((s) => { if (!sources.has(s.title)) sources.set(s.title, s); }));
  const broken = files.filter((f) => list(problems[f.file]).length);
  add('annex', t.annex, part(t.questions, questions.length ? `<p class="soft">${esc(t.questionsNote)}</p>` + table([t.question, t.ask, t.blocking], questions.map((q) => [`<b>${esc(q.id)}</b> ${val(q.question)}`, val(q.ask), q.blocking ? tag('yes', 'mid') : label('no')])) : `<p>${t.none}</p>`, 3)
    + part(t.sources, table([t.source, t.kindCol, t.date], [...sources.values()].map((s) => [val(s.title), label(s.kind), val(s.date)])), 3)
    + part(t.files, table([t.file, t.stage, t.state], files.map((f) => [`<code>${esc(f.file)}</code>`, esc(f.wf), label(f.env.status)])), 3)
    + part(t.errors, bullets([...unread.map((f) => `<code>${esc(f)}</code>: JSON`), ...broken.map((f) => `<code>${esc(f.file)}</code>: ${problems[f.file].map(esc).join('; ')}`)]), 3)
    + `<p class="soft">${esc(t.certainty)}</p>`);

  const glance = (all.length ? table([t.initiative, t.verdict, t.value, t.decision, t.next], all.map((id) => {
    const s = state.get(id); const last = s.values[s.values.length - 1];
    return [named(id, initiatives.get(id)?.name), s.evaluation ? mark(s.evaluation.data.acceptance.verdict) : t.noPilot, last ? bullets(list(last.data.measured).map((m) => `${val(m.name)}: ${mark(m.result)}${unmet(m)}`)) : t.noValue, s.decision ? mark(s.decision.decision) : '—', val(s.decision?.next_step?.what)];
  })) : '') + table([t.stage, '', t.state], STAGES.map(([wf, key]) => { const own = files.filter((f) => f.wf === wf); return [wf, esc(t[key]), own.length ? (own.some((f) => broken.includes(f)) ? esc(t.invalid) : esc(t.done)) : `<span class="soft">${esc(t.missing)}</span>`]; }));
  sections.unshift({ id: 'glance', title: t.glance, html: glance });
  const secret = files.some((f) => list(f.env.sources).some((s) => s.classification === 'confidential'));
  const day = date.toLocaleDateString(lang === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return `<!DOCTYPE html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(t.title)} · ${esc(client)}</title><style>${CSS}</style></head><body>
<header><p class="soft">AI Consulting OS</p><h1>${esc(t.title)} · ${esc(client)}</h1><p class="soft">${esc(t.generated)} ${esc(day)}</p><p class="notice">${esc(t.draft)}${secret ? ' <b>' + esc(t.confidential) + '</b>' : ''}</p></header>
<nav aria-label="${esc(t.contents)}"><ol>${sections.map((s) => `<li><a href="#${s.id}">${esc(s.title)}</a></li>`).join('')}</ol></nav>
<main>${sections.map((s) => `<section id="${s.id}"><h2>${esc(s.title)}</h2>${s.html}</section>`).join('\n')}</main></body></html>
`;
}

const CSS = `:root{--ink:#1d2430;--soft:#5b6472;--line:#d9dee6;--tint:#f4f6f9;--brand:#1f4f82}*{box-sizing:border-box}body{font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--ink);background:#fff;max-width:1080px;margin:0 auto;padding:40px 24px 80px}
h1{font-size:30px;line-height:1.2;margin:0 0 4px}h2{font-size:23px;margin:52px 0 12px;padding-top:16px;border-top:2px solid var(--brand);color:var(--brand)}h3{font-size:17px;margin:30px 0 8px}h4{font-size:15px;margin:22px 0 6px;color:var(--soft)}p{margin:0 0 10px;max-width:78ch}header p:first-child{margin:0}
.lead{font-size:16px}.soft{color:var(--soft);font-size:13.5px}.notice{background:#fff6e0;border:1px solid #ecd28f;border-radius:6px;padding:10px 14px;margin-top:16px;max-width:none}nav ol{columns:2;padding-left:20px;margin:22px 0 0}nav a{color:var(--brand)}
.scroll{overflow-x:auto;margin:10px 0 16px}table{border-collapse:collapse;width:100%;font-size:13.5px}th,td{border:1px solid var(--line);padding:7px 9px;text-align:left;vertical-align:top;overflow-wrap:break-word}td{min-width:84px}td:first-child{min-width:200px}th{background:var(--tint);font-weight:600}td .soft{font-size:inherit}td ul,dd ul{margin:0;padding-left:16px}ul{margin:4px 0 12px}
dl{display:grid;grid-template-columns:170px minmax(0,1fr);gap:7px 16px;margin:8px 0 16px;overflow-wrap:anywhere}dt{color:var(--soft)}dd{margin:0}code{font:12.5px ui-monospace,monospace}.tag{display:inline-block;border-radius:4px;padding:0 7px;background:#e9edf3;font-size:12.5px;white-space:nowrap}.tag.ok{background:#d9f0df;color:#17552a}.tag.bad{background:#fbdcd9;color:#85211a}.tag.mid{background:#fdeec8;color:#6a4b00}
@media(max-width:640px){dl{grid-template-columns:1fr;gap:2px}dd{margin-bottom:8px}nav ol{columns:1}}@page{size:A4;margin:16mm 14mm}@media print{body{padding:0;max-width:none;font-size:10.5pt}h2{break-before:page;margin-top:0}#glance h2{break-before:auto;margin-top:28px}h3,h4{break-after:avoid}tr{break-inside:avoid}table{font-size:8.5pt}th,td{padding:3px 6px}td,td:first-child{min-width:0}.scroll{overflow:visible}.tag,th,.notice{print-color-adjust:exact;-webkit-print-color-adjust:exact}.tag{white-space:normal}}`;

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const args = process.argv.slice(2); const i = args.indexOf('--lang'); const lang = i < 0 ? 'en' : args.splice(i, 2)[1];
  const [dir, out] = args;
  if (!dir || !fs.existsSync(dir) || !TEXT[lang]) { console.error('Usage: node final-report.mjs <client folder> [out.html] [--lang en|es]'); process.exit(2); }
  try {
    const found = readDeliverables(dir);
    const problems = Object.fromEntries(checkFiles([dir]).map((r) => [path.relative(dir, r.file).split(path.sep).join('/'), r.problems]));
    const target = out || path.join(dir, 'final-report.html');
    fs.writeFileSync(target, finalReport(found, { lang, problems }));
    const bad = Object.entries(problems).filter(([, p]) => p.length);
    console.log(`✔ ${target} · ${found.files.length} files`);
    if (bad.length || found.unread.length) console.log(`⚠ ${bad.length + found.unread.length} files with errors: they are listed in the annex`);
  } catch (e) { console.error('✖ ' + e.message); process.exit(1); }
}
