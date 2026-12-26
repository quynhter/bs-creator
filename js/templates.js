// templates.js — готовые схемы-шаблоны для быстрого старта.
// Чистый модуль: каждый шаблон возвращает «сырой» документ, который проходит
// ту же проверку deserialize(), что и импорт из файла.

import { APP_ID, VERSION } from "./model.js";
import { t } from "./i18n.js";

export const TEMPLATES = [
  { id: "linear", nameKey: "template.linear.name", descKey: "template.linear.desc", build: buildLinear },
  { id: "branch", nameKey: "template.branch.name", descKey: "template.branch.desc", build: buildBranch },
  { id: "loop", nameKey: "template.loop.name", descKey: "template.loop.desc", build: buildLoop },
  { id: "parallel", nameKey: "template.parallel.name", descKey: "template.parallel.desc", build: buildParallel },
  { id: "stages", nameKey: "template.stages.name", descKey: "template.stages.desc", build: buildStages },
];

function node(id, type, extra = {}) {
  return { id, type, ...extra };
}

function baseDoc(chain, nodes, title = "") {
  return {
    app: APP_ID,
    version: VERSION,
    title,
    pristine: false,
    chain,
    nodes: Object.fromEntries(nodes.map((n) => [n.id, n])),
    responsibles: [],
    edgeProps: {},
  };
}

function buildLinear() {
  return baseDoc(
    ["tpl-start", "tpl-do", "tpl-end"],
    [
      node("tpl-start", "start"),
      node("tpl-do", "process", { title: t("template.do.title"), description: t("template.do.desc") }),
      node("tpl-end", "end"),
    ],
  );
}

function buildBranch() {
  return baseDoc(
    ["tpl-start", "tpl-cond", "tpl-end"],
    [
      node("tpl-start", "start"),
      node("tpl-cond", "condition", { condition: t("template.condition.text"), trueLabel: t("common.yes"), falseLabel: t("common.no"), falseTarget: "tpl-end" }),
      node("tpl-end", "end"),
    ],
  );
}

function buildLoop() {
  return baseDoc(
    ["tpl-start", "tpl-body", "tpl-loop", "tpl-end"],
    [
      node("tpl-start", "start"),
      node("tpl-body", "process", { title: t("template.loop.title"), description: t("template.loop.bodyDesc") }),
      node("tpl-loop", "loop", { title: t("template.loop.name"), description: t("template.loop.blockDesc"), loopLabel: t("template.loop.label"), loopTarget: "tpl-body" }),
      node("tpl-end", "end"),
    ],
  );
}

function buildParallel() {
  return baseDoc(
    ["tpl-start", "tpl-par", "tpl-end"],
    [
      node("tpl-start", "start"),
      node("tpl-par", "parallel", {
        branches: 2,
        branchItems: [["tpl-branch-a"], ["tpl-branch-b"]],
      }),
      node("tpl-branch-a", "process", { title: t("template.branchA") }),
      node("tpl-branch-b", "process", { title: t("template.branchB") }),
      node("tpl-end", "end"),
    ],
  );
}

function buildStages() {
  return baseDoc(
    ["tpl-start", "tpl-sep1", "tpl-group", "tpl-sep2", "tpl-end"],
    [
      node("tpl-start", "start"),
      node("tpl-sep1", "separator", { title: t("template.stage1") }),
      node("tpl-group", "group", { title: t("template.groupTitle"), children: ["tpl-step-a", "tpl-step-b"] }),
      node("tpl-step-a", "process", { title: t("template.stepA") }),
      node("tpl-step-b", "process", { title: t("template.stepB") }),
      node("tpl-sep2", "separator", { title: t("template.stage2") }),
      node("tpl-end", "end"),
    ],
  );
}
