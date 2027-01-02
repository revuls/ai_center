#!/usr/bin/env node
// Converts data.flow (or a file that contains it) into BPMN 2.0 with a layout: node to-bpmn.mjs flow.json [out.bpmn]
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const TAG = { start: 'startEvent', end: 'endEvent', task: 'task', exclusive: 'exclusiveGateway', parallel: 'parallelGateway', wait: 'intermediateCatchEvent' };
const SIZE = { start: [36, 36], end: [36, 36], wait: [36, 36], task: [120, 70], exclusive: [50, 50], parallel: [50, 50] };
const esc = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function toBpmn(flow) {
  const nodes = flow.nodes; const edges = flow.edges; const lanes = flow.lanes;
  const byId = new Map(nodes.map((n, i) => [n.id, { ...n, xml: 'Node_' + (i + 1) }]));
  const bad = nodes.find((n) => !TAG[n.type]) || edges.find((e) => !byId.has(e.from) || !byId.has(e.to)) || nodes.find((n) => !lanes.some((l) => l.id === n.lane));
  if (bad) throw new Error('The flow is not correct (run validate-contract.mjs): ' + JSON.stringify(bad));
  // Column of each node: the longest path from the start, leaving out the edges that go back
  const back = new Set(); const state = {};
  const visit = (id) => { state[id] = 1; edges.forEach((e, i) => { if (e.from !== id) return; if (state[e.to] === 1) back.add(i); else if (!state[e.to]) visit(e.to); }); state[id] = 2; };
  nodes.filter((n) => n.type === 'start').concat(nodes).forEach((n) => { if (!state[n.id]) visit(n.id); });
  const col = Object.fromEntries(nodes.map((n) => [n.id, 0]));
  for (let k = 0; k < nodes.length; k++) edges.forEach((e, i) => { if (!back.has(i)) col[e.to] = Math.max(col[e.to], col[e.from] + 1); });
  // Row inside the lane: nodes of the same column go one below the other
  const used = {}; const rows = Object.fromEntries(lanes.map((l) => [l.id, 1]));
  nodes.forEach((n) => { const k = n.lane + '|' + col[n.id]; const row = used[k] = (used[k] ?? -1) + 1; byId.get(n.id).row = row; rows[n.lane] = Math.max(rows[n.lane], row + 1); });
  const top = {}; let y = 60; lanes.forEach((l) => { top[l.id] = y; y += rows[l.id] * 120; });
  const width = 120 + (Math.max(...Object.values(col)) + 1) * 190;
  byId.forEach((n) => { const [w, h] = SIZE[n.type]; n.w = w; n.h = h; n.x = 240 + col[n.id] * 190 - w / 2; n.y = top[n.lane] + n.row * 120 + 60 - h / 2; });

  const list = [...byId.values()];
  const element = (n) => {
    const links = edges.map((e, i) => (e.to === n.id ? `<bpmn:incoming>Flow_${i + 1}</bpmn:incoming>` : '')).join('') + edges.map((e, i) => (e.from === n.id ? `<bpmn:outgoing>Flow_${i + 1}</bpmn:outgoing>` : '')).join('');
    const extra = n.type === 'wait' ? `<bpmn:timerEventDefinition id="${n.xml}_timer" />` : '';
    return `    <bpmn:${TAG[n.type]} id="${n.xml}" name="${esc(n.name)}">${links}${extra}</bpmn:${TAG[n.type]}>`;
  };
  const shape = (id, ref, x, yy, w, h, more = '') => `      <bpmndi:BPMNShape id="${id}" bpmnElement="${ref}"${more}><dc:Bounds x="${x}" y="${yy}" width="${w}" height="${h}" /></bpmndi:BPMNShape>`;
  const line = (e, i) => {
    const a = byId.get(e.from); const b = byId.get(e.to); const ay = a.y + a.h / 2; const by = b.y + b.h / 2;
    const pts = back.has(i) ? [[a.x + a.w / 2, a.y], [a.x + a.w / 2, 40], [b.x + b.w / 2, 40], [b.x + b.w / 2, b.y]]
      : ay === by ? [[a.x + a.w, ay], [b.x, by]] : [[a.x + a.w, ay], [b.x - 20, ay], [b.x - 20, by], [b.x, by]];
    return `      <bpmndi:BPMNEdge id="Flow_${i + 1}_di" bpmnElement="Flow_${i + 1}">${pts.map(([px, py]) => `<di:waypoint x="${px}" y="${py}" />`).join('')}</bpmndi:BPMNEdge>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_1" targetNamespace="urn:ai-cos">
  <bpmn:collaboration id="Collaboration_1"><bpmn:participant id="Participant_1" name="${esc(flow.name || flow.process)}" processRef="Process_1" /></bpmn:collaboration>
  <bpmn:process id="Process_1" name="${esc(flow.name || flow.process)}" isExecutable="false">
    <bpmn:laneSet id="LaneSet_1">
${lanes.map((l, i) => `      <bpmn:lane id="Lane_${i + 1}" name="${esc(l.name)}">${list.filter((n) => n.lane === l.id).map((n) => `<bpmn:flowNodeRef>${n.xml}</bpmn:flowNodeRef>`).join('')}</bpmn:lane>`).join('\n')}
    </bpmn:laneSet>
${list.map(element).join('\n')}
${edges.map((e, i) => `    <bpmn:sequenceFlow id="Flow_${i + 1}"${e.label ? ` name="${esc(e.label)}"` : ''} sourceRef="${byId.get(e.from).xml}" targetRef="${byId.get(e.to).xml}" />`).join('\n')}
  </bpmn:process>
  <bpmndi:BPMNDiagram id="Diagram_1">
    <bpmndi:BPMNPlane id="Plane_1" bpmnElement="Collaboration_1">
${shape('Participant_1_di', 'Participant_1', 60, 60, width + 30, y - 60, ' isHorizontal="true"')}
${lanes.map((l, i) => shape(`Lane_${i + 1}_di`, `Lane_${i + 1}`, 90, top[l.id], width, rows[l.id] * 120, ' isHorizontal="true"')).join('\n')}
${list.map((n) => shape(n.xml + '_di', n.xml, n.x, n.y, n.w, n.h)).join('\n')}
${edges.map(line).join('\n')}
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const [file, out] = process.argv.slice(2);
  if (!file) { console.error('Usage: node to-bpmn.mjs <flow.json> [out.bpmn]'); process.exit(2); }
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const xml = toBpmn(data.data?.flow || data.flow || data);
    if (out) { fs.writeFileSync(out, xml); console.log('✔ ' + out); } else process.stdout.write(xml);
  } catch (e) { console.error('✖ ' + e.message); process.exit(1); }
}
