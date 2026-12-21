// panels.js — правая панель: свойства элемента/стрелки, меню добавления и шаблоны.

import { getNode } from "./model.js";
import { SHAPES, ICONS } from "./icons.js";
import { t } from "./i18n.js";
import { TEMPLATES } from "./templates.js";

const panel = document.getElementById("sidePanel");
const panelTitle = document.getElementById("panelTitle");
const panelBody = document.getElementById("panelBody");

function typeLabel(type) {
  return t(`types.${type}`);
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2).toLowerCase(), v);
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined) continue;
    node.append(c);
  }
  return node;
}

function field(label, ...controls) {
  return el("div", { class: "field" }, label ? el("div", { class: "label" }, label) : null, ...controls);
}

function textInput(value, oninput, placeholder = "") {
  const input = el("input", { type: "text", value, placeholder });
  input.addEventListener("input", () => oninput(input.value));
  return input;
}

function textarea(value, oninput) {
  const ta = el("textarea", {});
  ta.value = value || "";
  ta.addEventListener("input", () => oninput(ta.value));
  return ta;
}

function select(options, value, onchange) {
  const sel = el("select", {});
  for (const [val, label] of options) {
    const opt = el("option", { value: val }, label);
    if (String(val) === String(value)) opt.selected = true;
    sel.append(opt);
  }
  sel.addEventListener("change", () => onchange(sel.value));
  return sel;
}

function segmented(options, value, onchange) {
  const wrap = el("div", { class: "segmented" });
  for (const opt of options) {
    const b = el("button", { type: "button", "aria-pressed": String(opt.value === value) }, opt.label);
    b.addEventListener("click", () => {
      wrap.querySelectorAll("button").forEach((x, i) => x.setAttribute("aria-pressed", String(options[i].value === opt.value)));
      onchange(opt.value);
    });
    wrap.append(b);
  }
  return wrap;
}

function nodeName(doc, id) {
  const n = doc.nodes[id];
  if (!n) return id;
  const type = typeLabel(n.type) || n.type;
  const sub = n.title || n.condition || (n.description ? n.description.slice(0, 24) : "");
  return sub ? `${type} — ${sub}` : type;
}

function targetOptions(doc, excludeId) {
  const opts = [["", t("props.notSet")]];
  for (const n of Object.values(doc.nodes)) {
    if (n.id === excludeId || n.type === "group") continue;
    opts.push([n.id, nodeName(doc, n.id)]);
  }
  return opts;
}

function branchEndControls(doc, id, labels, actions) {
  const node = getNode(doc, id);
  const list = el("div", { class: "branch-end-list" });
  labels.forEach((label, index) => {
    const items = node.branchItems?.[index] || [];
    const terminalId = items.find((itemId) => doc.nodes[itemId]?.branchTerminal);
    const row = el("label", { class: "branch-end-row" });
    const input = el("input", { type: "checkbox", checked: terminalId ? "" : null });
    input.addEventListener("change", () => {
      actions.toggleBranchEnd(id, index);
      actions.openNode(id);
    });
    row.append(input, el("span", { class: "branch-end-name" }, label), el("span", { class: "branch-end-state" }, terminalId ? t("props.branchEnd.own") : t("props.branchEnd.shared")));
    list.append(row);
  });
  return field(t("props.branchEnds"), list);
}

function responsibleField(doc, id, patch, actions, getState) {
  const n = getNode(doc, id);
  const responsibles = doc.responsibles || [];
  const kind = n.responsibleKind || responsibles.find((r) => r.id === n.responsible)?.kind || "none";
  const kindLabel = (value) => t(`props.responsible.${value}`);
  const kindPicker = segmented([
    { value: "none", label: kindLabel("none") },
    { value: "human", label: kindLabel("human") },
    { value: "robot", label: kindLabel("robot") },
  ], kind, (value) => {
    actions.chooseResponsibleKind(id, value);
    actions.openNode(id);
  });
  let chooser = null;
  if (kind !== "none") {
    const selected = responsibles.find((r) => r.id === n.responsible && r.kind === kind);
    const combo = el("div", { class: "responsible-combo" });
    const input = el("input", { type: "text", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", placeholder: kind === "human" ? t("props.findHuman") : t("props.findRobot"), autocomplete: "off" });
    input.value = selected?.name || "";
    const menu = el("div", { class: "responsible-options", role: "listbox", hidden: "" });
    const closeMenu = () => { menu.hidden = true; input.setAttribute("aria-expanded", "false"); };
    const showMenu = (filterText = input.value) => {
      const query = filterText.trim().toLocaleLowerCase("ru");
      const currentItems = (getState().doc.responsibles || []).filter((item) => item.kind === kind);
      const matches = currentItems.filter((item) => (item.name || "").toLocaleLowerCase("ru").includes(query));
      menu.textContent = "";
      matches.forEach((item) => {
        const index = getState().doc.responsibles.findIndex((entry) => entry.id === item.id) + 1;
        const option = el("button", { type: "button", class: "responsible-option", role: "option", "aria-selected": String(item.id === n.responsible) });
        const iconName = item.kind === "human" ? "user" : "bot";
        const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        icon.setAttribute("viewBox", `0 0 ${ICONS[iconName].vb} ${ICONS[iconName].vb}`);
        icon.setAttribute("class", `responsible-option-icon ${item.kind}`);
        for (const d of ICONS[iconName].paths) {
          const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
          path.setAttribute("d", d);
          icon.append(path);
        }
        option.append(icon, el("span", { class: "responsible-option-name" }, item.name || kindLabel(kind)), el("span", { class: "responsible-option-number" }, String(index)));
        option.addEventListener("mousedown", (event) => event.preventDefault());
        option.addEventListener("click", () => {
          input.value = item.name || "";
          patch({ responsible: item.id, responsibleKind: kind });
          closeMenu();
        });
        menu.append(option);
      });
      if (!matches.length) menu.append(el("div", { class: "responsible-empty" }, t("props.noMatches")));
      menu.hidden = false;
      input.setAttribute("aria-expanded", "true");
    };
    input.addEventListener("focus", () => showMenu(""));
    input.addEventListener("input", showMenu);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { closeMenu(); input.blur(); }
      if (event.key === "ArrowDown") menu.querySelector(".responsible-option")?.focus();
    });
    input.addEventListener("blur", () => setTimeout(closeMenu, 100));
    combo.append(input, menu);
    chooser = field(kindLabel(kind), combo);
  }
  let namesEditor = null;
  if (kind === "human" || kind === "robot") {
    namesEditor = field(`${kindLabel(kind === "human" ? "human" : "robot")} (${t("props.onePerLine")})`, textarea(
      responsibles.filter((r) => r.kind === kind).map((r) => r.name).join("\n"),
      (value) => actions.setResponsibleNames(kind, value.split("\n")),
    ));
  }
  return el("div", { class: "field responsible-field" },
    el("div", { class: "label" }, t("props.responsibleTitle")),
    kindPicker,
    chooser,
    namesEditor,
    namesEditor ? el("div", { class: "responsible-list-hint" }, t("props.listHint")) : null,
  );
}

/* ---------- свойства элемента ---------- */

export function showNodeProps(id, actions, getState) {
  const { doc } = getState();
  const n = getNode(doc, id);
  panelTitle.textContent = t("panel.title.props");
  panelBody.textContent = "";
  const patch = (p) => {
    actions.updateProp(id, p);
    actions.render();
  };

  panelBody.append(el("div", { class: "hint" }, typeLabel(n.type)));

  if (n.type === "start" || n.type === "end") {
    panelBody.append(field(t("props.descriptionAuthor"), textarea(n.description, (v) => patch({ description: v }))));
  }

  if (["process", "universal", "input", "document", "storage", "loop"].includes(n.type)) {
    panelBody.append(field(t("props.title"), textInput(n.title, (v) => patch({ title: v }))));
    panelBody.append(field(t("props.description"), textarea(n.description, (v) => patch({ description: v }))));
  }

  if (n.type === "universal") {
    const pick = el("div", { class: "icon-pick" });
    pick.style.flexWrap = "wrap";
    const icons = [
      ["none", t("props.icon.none")],
      ["wrench", t("props.icon.wrench")],
      ["info", "i"],
      ["question", "?"],
      ["document", t("props.icon.document")],
      ["database", t("props.icon.database")],
      ["service", t("props.icon.service")],
      ["message", t("props.icon.message")],
      ["warning", t("props.icon.warning")],
    ];
    for (const [val, label] of icons) {
      const b = el("button", { type: "button", title: label, "aria-label": label, "aria-pressed": String(val === "none" ? !n.icon : n.icon === val) });
      if (val === "none") b.textContent = "×";
      else if (val === "question") b.textContent = "?";
      else {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("width", "18");
        svg.setAttribute("height", "18");
        const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
        g.setAttribute("fill", "currentColor");
        for (const d of ICONS[val].paths) {
          const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
          p.setAttribute("d", d);
          g.append(p);
        }
        svg.append(g);
        b.append(svg);
      }
      b.addEventListener("click", () => patch({ icon: val === "none" ? null : val }));
      pick.append(b);
    }
    panelBody.append(field(t("props.icon"), pick));
  }

  if (n.type === "condition") {
    panelBody.append(field(t("props.condition"), textarea(n.condition, (v) => patch({ condition: v }))));
    panelBody.append(field(t("props.trueLabel"), textInput(n.trueLabel, (v) => patch({ trueLabel: v }))));
    panelBody.append(field(t("props.falseLabel"), textInput(n.falseLabel, (v) => patch({ falseLabel: v }))));
    panelBody.append(field(t("props.falseTarget"), select(targetOptions(doc, id), n.falseTarget || "", (v) => patch({ falseTarget: v || null }))));
    panelBody.append(branchEndControls(doc, id, [t("defaults.trueLabel"), t("defaults.falseLabel")], actions));
  }

  if (n.type === "connector" || n.type === "offpage") {
    panelBody.append(field(t("props.marker"), textInput(n.title, (v) => patch({ title: v }))));
  }

  if (n.type === "loop") {
    const opts = [["", t("props.loopTarget.self")]].concat(targetOptions(doc, id).slice(1));
    panelBody.append(field(t("props.loopTarget"), select(opts, n.loopTarget || "", (v) => patch({ loopTarget: v || null }))));
    panelBody.append(field(t("props.loopLabel"), textInput(n.loopLabel, (v) => patch({ loopLabel: v }))));
  }

  if (n.type === "parallel") {
    panelBody.append(field(t("props.branchCount"), select([[1, "1"], [2, "2"], [3, "3"], [4, "4"], [5, "5"], [6, "6"]], n.branches, (v) => {
      patch({ branches: Number(v) });
      actions.openNode(id);
    })));
    panelBody.append(branchEndControls(doc, id, Array.from({ length: n.branches }, (_, index) => t("props.branch", { n: index + 1 })), actions));
    panelBody.append(el("div", { class: "hint" }, t("props.parallelHint")));
  }

  if (n.type === "separator") {
    panelBody.append(field(t("props.separatorTitle"), textInput(n.title, (v) => patch({ title: v }))));
  }

  if (n.type === "group") {
    panelBody.append(field(t("props.groupTitle"), textInput(n.title, (v) => patch({ title: v }))));
    panelBody.append(el("div", { class: "hint" }, t("props.groupHint")));
  }

  if (n.type !== "group" && n.type !== "separator" && n.type !== "parallel") {
    panelBody.append(responsibleField(doc, id, patch, actions, getState));
  }

  const actionsRow = el("div", { class: "panel-actions" });
  actionsRow.append(el("button", { class: "btn btn-danger", onClick: () => { actions.removeNode(id); } }, t("panel.deleteNode")));
  panelBody.append(actionsRow);

  panel.hidden = false;
}

/* ---------- свойства стрелки ---------- */

export function showEdgeProps(edgeId, actions, getState) {
  const { doc, layout } = getState();
  const edge = layout.edges.main.find((e) => e.id === edgeId);
  if (!edge) return;
  const meta = { label: edge.label, startHead: edge.startHead, endHead: edge.endHead };
  panelTitle.textContent = t("panel.title.edge");
  panelBody.textContent = "";

  const patch = (p) => {
    actions.setEdgeMeta(edge.from, edge.to, p);
    actions.render();
  };

  panelBody.append(el("div", { class: "hint" }, `${nodeName(getState().doc, edge.from)} → ${nodeName(getState().doc, edge.to)}`));
  panelBody.append(field(t("edge.label"), textInput(meta.label, (v) => patch({ label: v }))));
  panelBody.append(field(t("edge.startHead"), segmented([{ value: "1", label: t("common.yes") }, { value: "0", label: t("common.no") }], meta.startHead ? "1" : "0", (v) => patch({ startHead: v === "1" }))));
  panelBody.append(field(t("edge.endHead"), segmented([{ value: "1", label: t("common.yes") }, { value: "0", label: t("common.no") }], meta.endHead ? "1" : "0", (v) => patch({ endHead: v === "1" }))));

  panel.hidden = false;
}

/* ---------- меню добавления ---------- */

function addItems() {
  return [
    ["process", "add.process.desc"],
    ["universal", "add.universal.desc"],
    ["input", "add.input.desc"],
    ["document", "add.document.desc"],
    ["storage", "add.storage.desc"],
    ["connector", "add.connector.desc"],
    ["offpage", "add.offpage.desc"],
    ["condition", "add.condition.desc"],
    ["loop", "add.loop.desc"],
    ["parallel", "add.parallel.desc"],
    ["separator", "add.separator.desc"],
    ["group", "add.group.desc"],
  ];
}

function buildAddList(onPick, { allowGroup = true } = {}) {
  const list = el("div", { class: "add-list" });
  for (const [type, descKey] of addItems()) {
    if (!allowGroup && type === "group") continue;
    const btn = el("button", { class: "add-item", type: "button" });
    const preview = el("span", { class: "preview" });
    preview.innerHTML = `<svg viewBox="0 0 40 24" width="40" height="24" aria-hidden="true">${SHAPES[type]}</svg>`;
    btn.append(preview, el("span", {}, el("div", { class: "name" }, typeLabel(type)), el("div", { class: "desc" }, t(descKey))));
    btn.addEventListener("click", () => onPick(type));
    list.append(btn);
  }
  return list;
}

export function showAddMenu(from, to, actions) {
  panelTitle.textContent = t("panel.title.add");
  panelBody.textContent = "";
  panelBody.append(buildAddList((type) => actions.insertOnEdge(from, to, type)));
  panel.hidden = false;
}

export function showBranchAddMenu(parallelId, branchIndex, actions, position = null) {
  panelTitle.textContent = t("panel.title.branch", { n: branchIndex + 1 });
  panelBody.textContent = "";
  panelBody.append(buildAddList((type) => actions.insertBranchNode(parallelId, branchIndex, type, position), { allowGroup: false }));
  panel.hidden = false;
}

/* ---------- список шаблонов ---------- */

export function showTemplatesList(actions) {
  panelTitle.textContent = t("panel.title.templates");
  panelBody.textContent = "";
  panelBody.append(el("div", { class: "hint" }, t("panel.templatesHint")));
  const list = el("div", { class: "add-list" });
  for (const template of TEMPLATES) {
    const btn = el("button", { class: "add-item", type: "button" });
    btn.append(el("span", {},
      el("div", { class: "name" }, t(template.nameKey)),
      el("div", { class: "desc" }, t(template.descKey))));
    btn.addEventListener("click", () => actions.loadTemplate(template.id));
    list.append(btn);
  }
  panelBody.append(list);
  panel.hidden = false;
}

export function hidePanel() {
  panel.hidden = true;
}