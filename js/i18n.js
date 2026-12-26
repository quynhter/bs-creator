// i18n.js — локализация интерфейса bs-creator (ru/en).
// Чистый модуль: без DOM при импорте, работает и в тестах Node.
// Значения ru совпадают со строками интерфейса до перехода на i18n.

const STORAGE_KEY = "bs-creator:locale";

export const LOCALES = ["ru", "en"];

const dictionaries = {
  ru: {
    "app.title": "bs-creator — конструктор алгоритмов из блок-схем",

    "header.import": "Импорт",
    "header.importAria": "Импорт схемы из файла",
    "header.export": "Экспорт",
    "header.exportAria": "Экспорт схемы в файл или изображение",
    "header.print": "Печать",
    "header.printAria": "Печать схемы",
    "header.templates": "Шаблоны",
    "header.templatesAria": "Открыть список шаблонов схем",
    "header.undoTitle": "Назад (Ctrl+Z)",
    "header.undoAria": "Отменить последнее действие",
    "header.redoTitle": "Вперёд (Ctrl+Y)",
    "header.redoAria": "Повторить последнее действие",
    "header.clearTitle": "Очистить схему",
    "header.clearAria": "Очистить схему",
    "header.zoomAria": "Масштаб, проценты",
    "header.zoomIn": "Увеличить",
    "header.zoomInAria": "Увеличить масштаб",
    "header.zoomOut": "Уменьшить",
    "header.zoomOutAria": "Уменьшить масштаб",
    "header.titlePlaceholder": "Название",
    "header.titleAria": "Название схемы",
    "header.langAria": "Язык интерфейса",

    "canvas.aria": "Холст схемы алгоритма",

    "print.title": "Печать схемы",
    "print.paper": "Формат страницы",
    "print.orientation": "Ориентация",
    "print.portrait": "Книжная",
    "print.landscape": "Альбомная",
    "print.hint": "Схема подгоняется по ширине. Перенос между страницами отмечается парными буквенными кружками.",
    "print.cancel": "Отмена",
    "print.confirm": "Печатать",
    "print.page": "Страница печати {n}",
    "print.responsibles": "Ответственные",
    "print.alphabet": "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ",

    "export.title": "Экспорт схемы",
    "export.format": "Формат",
    "export.format.json": "JSON — схема для импорта в bs-creator",
    "export.format.svg": "SVG — векторное изображение",
    "export.format.png": "PNG — растровое изображение",
    "export.scale": "Масштаб PNG",
    "export.background": "Фон",
    "export.bg.white": "Белый",
    "export.bg.transparent": "Прозрачный",
    "export.hint": "PNG рендерится из той же сцены, что и холст, с учётом масштаба.",
    "export.confirm": "Экспортировать",
    "export.copyPng": "Копировать PNG в буфер",

    "toast.cleared": "Схема очищена. Действие можно отменить кнопкой «Назад».",
    "toast.restored": "Схема восстановлена. Автосохранение хранится 30 дней после изменений.",
    "toast.exportedJson": "Схема выгружена в файл.",
    "toast.exportedSvg": "Схема выгружена в SVG.",
    "toast.exportedPng": "Схема выгружена в PNG.",
    "toast.loaded": "Схема «{title}» загружена.",
    "toast.untitled": "без названия",
    "toast.importFailed": "Импорт не удался: {error}",
    "toast.readFailed": "Не удалось прочитать файл.",
    "toast.printFailed": "Не удалось подготовить печать: {error}",
    "toast.templateLoaded": "Шаблон «{title}» загружен.",
    "toast.copied": "PNG скопирован в буфер обмена.",
    "toast.copyFailed": "Не удалось скопировать PNG: {error}",
    "toast.imageFailed": "Не удалось подготовить изображение: {error}",

    "panel.title.props": "Свойства",
    "panel.title.edge": "Свойства стрелки",
    "panel.title.add": "Добавление",
    "panel.title.branch": "Ветка {n}",
    "panel.title.templates": "Шаблоны",
    "panel.deleteNode": "Удалить элемент",
    "panel.templatesHint": "Шаблон заменит текущую схему. Действие можно отменить кнопкой «Назад».",

    "types.start": "Начало",
    "types.end": "Конец",
    "types.process": "Задача",
    "types.universal": "Обычный блок",
    "types.input": "Ввод / вывод",
    "types.document": "Документ",
    "types.storage": "Хранилище данных",
    "types.connector": "Соединитель",
    "types.offpage": "Межстраничный соединитель",
    "types.condition": "Блок условия",
    "types.loop": "Блок цикла",
    "types.parallel": "Параллельное выполнение",
    "types.separator": "Разделитель",
    "types.group": "Подложка",

    "add.process.desc": "Прямоугольник с двойными боковыми линиями",
    "add.universal.desc": "Прямоугольник с заголовком, описанием и значком",
    "add.input.desc": "Параллелограмм для данных",
    "add.document.desc": "Прямоугольник с волнистым нижним краем",
    "add.storage.desc": "Цилиндр для базы или накопителя",
    "add.connector.desc": "Круглая точка связи на схеме",
    "add.offpage.desc": "Переход к другой части схемы",
    "add.condition.desc": "Ветки «Истина» и «Ложь»",
    "add.loop.desc": "Возврат стрелкой назад",
    "add.parallel.desc": "Столько стрелок, сколько укажете",
    "add.separator.desc": "Горизонтально разделяет схему",
    "add.group.desc": "Группирует элемент, заголовок",

    "props.descriptionAuthor": "Описание (комментарий автора)",
    "props.title": "Заголовок",
    "props.description": "Описание",
    "props.icon": "Значок",
    "props.icon.none": "Без значка",
    "props.icon.wrench": "Гаечный ключ",
    "props.icon.document": "Документ",
    "props.icon.database": "База данных",
    "props.icon.service": "Внешний сервис",
    "props.icon.message": "Сообщение",
    "props.icon.warning": "Предупреждение",
    "props.condition": "Условие",
    "props.trueLabel": "Подпись «Истина» (над стрелкой цепочки)",
    "props.falseLabel": "Подпись «Ложь» (над стрелкой перехода)",
    "props.falseTarget": "«Ложь» ведёт к элементу",
    "props.branchEnds": "Завершение веток",
    "props.branchEnd.own": "Отдельный конец",
    "props.branchEnd.shared": "К общему продолжению",
    "props.marker": "Метка",
    "props.loopTarget": "Возврат цикла к элементу",
    "props.loopTarget.self": "Возврат в себя",
    "props.loopLabel": "Подпись стрелки цикла",
    "props.branchCount": "Число веток (стрелок)",
    "props.branch": "Ветка {n}",
    "props.parallelHint": "Ветки продолжаются к следующему общему элементу, если не включён отдельный конец.",
    "props.separatorTitle": "Заголовок разделителя",
    "props.groupTitle": "Заголовок подложки",
    "props.groupHint": "Перетаскивайте элементы на зоны между строками подложки, чтобы класть их внутрь.",
    "props.notSet": "Не задано",
    "props.responsibleTitle": "Ответственный за элемент",
    "props.responsible.none": "Нет",
    "props.responsible.human": "Человек",
    "props.responsible.robot": "Робот",
    "props.findHuman": "Найти человека…",
    "props.findRobot": "Найти робота…",
    "props.noMatches": "Нет совпадений. Добавьте человека или робота ниже.",
    "props.people": "Люди",
    "props.robots": "Роботы",
    "props.onePerLine": "по одному на строку",
    "props.listHint": "Порядок строк задаёт номер. Пустые строки пропускаются.",
    "responsible.newHuman": "Новый человек",
    "responsible.newRobot": "Новый робот",

    "edge.label": "Подпись (по середине отрезка)",
    "edge.startHead": "Стрелка в начале",
    "edge.endHead": "Стрелка в конце",
    "common.yes": "Да",
    "common.no": "Нет",

    "render.start": "Начало",
    "render.end": "Конец",
    "render.parallel": "Параллельно",
    "render.groupDefault": "Подложка",

    "drag.insert": "Вставить на схему",
    "drag.insertBranch": "Вставить в ветку {n}",
    "drag.insertGroup": "Внутрь «{title}»",
    "drag.afterGroup": "После подложки «{title}»",

    "a11y.addNode": "Добавить элемент на стрелку",
    "a11y.addBranchNode": "Добавить элемент в ветку {n}",

    "template.linear.name": "Линейный алгоритм",
    "template.linear.desc": "Последовательное выполнение: начало, задача, конец.",
    "template.branch.name": "Ветвление",
    "template.branch.desc": "Блок условия с ветками «Истина» и «Ложь».",
    "template.loop.name": "Цикл",
    "template.loop.desc": "Блок цикла с возвратом стрелкой к телу цикла.",
    "template.parallel.name": "Параллельные процессы",
    "template.parallel.desc": "Две параллельные ветки, сходящиеся в общий элемент.",
    "template.stages.name": "Этапы с подложкой",
    "template.stages.desc": "Разделители этапов и подложка для группировки.",
    "template.do.title": "Выполнить действие",
    "template.do.desc": "Опишите шаг алгоритма",
    "template.condition.text": "Условие выполнено?",
    "template.loop.title": "Тело цикла",
    "template.loop.bodyDesc": "Действия, повторяемые на каждом шаге",
    "template.loop.label": "повторить",
    "template.loop.blockDesc": "Повторять, пока условие истинно",
    "template.branchA": "Ветка A",
    "template.branchB": "Ветка B",
    "template.stage1": "Этап 1: подготовка",
    "template.stage2": "Этап 2: выполнение",
    "template.groupTitle": "Подготовительный этап",
    "template.stepA": "Собрать данные",
    "template.stepB": "Очистить данные",

    "model.cannotDupStartEnd": "Начало и Конец нельзя дублировать.",
    "defaults.trueLabel": "Истина",
    "defaults.falseLabel": "Ложь",
    "model.unknownType": "Неизвестный тип элемента: {type}",
    "model.notFound": "Элемент не найден: {id}",
    "model.noBranches": "Элемент не содержит веток.",
    "model.branchNotFound": "Ветка не найдена.",
    "model.branchHasEnd": "У этой ветки уже есть отдельный конец.",
    "model.noInsertPlace": "Не удалось определить место вставки.",
    "model.sourceNotFound": "Элемент-источник не найден в списке.",
    "model.notInStructure": "Элемент не найден в структуре схемы.",
    "model.cannotMoveStartEnd": "Начало и Конец нельзя перемещать.",
    "model.branchEndOnlyBranch": "Конец ветки можно перемещать только в другую ветку.",
    "model.targetBranchNotFound": "Целевая ветка не найдена.",
    "model.targetBranchHasEnd": "В целевой ветке уже есть отдельный конец.",
    "model.targetNotFound": "Целевой контейнер не найден.",
    "model.groupTopOnly": "Подложку можно перемещать только на верхнем уровне.",
    "model.groupDupTopOnly": "Подложку можно дублировать только на верхнем уровне.",
    "model.groupInBranch": "Подложку нельзя добавить внутрь ветки.",
    "model.targetInsideSelf": "Нельзя поместить элемент внутрь самого себя или своей ветки.",
    "model.containerNotFound": "Целевой контейнер не найден.",
    "deser.badJson": "Файл не является корректным JSON.",
    "deser.empty": "Пустой или повреждённый файл схемы.",
    "deser.notBs": "Файл не похож на схему bs-creator (нет app=bs-creator).",
    "deser.noNodes": "В файле нет элементов схемы.",
    "deser.noChain": "В файле нет цепочки элементов.",
    "deser.unknownNodeType": "Неизвестный тип элемента «{id}».",
    "deser.emptyChain": "Цепочка схемы пуста.",
  },

  en: {
    "app.title": "bs-creator — algorithm flowchart builder",

    "header.import": "Import",
    "header.importAria": "Import a diagram from a file",
    "header.export": "Export",
    "header.exportAria": "Export the diagram as a file or image",
    "header.print": "Print",
    "header.printAria": "Print the diagram",
    "header.templates": "Templates",
    "header.templatesAria": "Open the diagram template list",
    "header.undoTitle": "Undo (Ctrl+Z)",
    "header.undoAria": "Undo the last action",
    "header.redoTitle": "Redo (Ctrl+Y)",
    "header.redoAria": "Redo the last action",
    "header.clearTitle": "Clear the diagram",
    "header.clearAria": "Clear the diagram",
    "header.zoomAria": "Zoom, percent",
    "header.zoomIn": "Zoom in",
    "header.zoomInAria": "Increase zoom",
    "header.zoomOut": "Zoom out",
    "header.zoomOutAria": "Decrease zoom",
    "header.titlePlaceholder": "Title",
    "header.titleAria": "Diagram title",
    "header.langAria": "Interface language",

    "canvas.aria": "Algorithm diagram canvas",

    "print.title": "Print diagram",
    "print.paper": "Page format",
    "print.orientation": "Orientation",
    "print.portrait": "Portrait",
    "print.landscape": "Landscape",
    "print.hint": "The diagram is fitted to the page width. Page breaks are marked with paired lettered circles.",
    "print.cancel": "Cancel",
    "print.confirm": "Print",
    "print.page": "Print page {n}",
    "print.responsibles": "Responsibles",
    "print.alphabet": "ABCDEFGHIJKLMNOPQRSTUVWXYZ",

    "export.title": "Export diagram",
    "export.format": "Format",
    "export.format.json": "JSON — diagram for re-import into bs-creator",
    "export.format.svg": "SVG — vector image",
    "export.format.png": "PNG — raster image",
    "export.scale": "PNG scale",
    "export.background": "Background",
    "export.bg.white": "White",
    "export.bg.transparent": "Transparent",
    "export.hint": "The PNG is rendered from the same scene as the canvas, at the selected scale.",
    "export.confirm": "Export",
    "export.copyPng": "Copy PNG to clipboard",

    "toast.cleared": "Diagram cleared. You can undo this with the Back button.",
    "toast.restored": "Diagram restored. Autosave keeps changes for 30 days.",
    "toast.exportedJson": "Diagram exported to a file.",
    "toast.exportedSvg": "Diagram exported as SVG.",
    "toast.exportedPng": "Diagram exported as PNG.",
    "toast.loaded": "Diagram «{title}» loaded.",
    "toast.untitled": "untitled",
    "toast.importFailed": "Import failed: {error}",
    "toast.readFailed": "Could not read the file.",
    "toast.printFailed": "Could not prepare printing: {error}",
    "toast.templateLoaded": "Template «{title}» loaded.",
    "toast.copied": "PNG copied to the clipboard.",
    "toast.copyFailed": "Could not copy the PNG: {error}",
    "toast.imageFailed": "Could not prepare the image: {error}",

    "panel.title.props": "Properties",
    "panel.title.edge": "Arrow properties",
    "panel.title.add": "Add",
    "panel.title.branch": "Branch {n}",
    "panel.title.templates": "Templates",
    "panel.deleteNode": "Delete element",
    "panel.templatesHint": "A template replaces the current diagram. You can undo this with the Back button.",

    "types.start": "Start",
    "types.end": "End",
    "types.process": "Process",
    "types.universal": "Plain block",
    "types.input": "Input / output",
    "types.document": "Document",
    "types.storage": "Data storage",
    "types.connector": "Connector",
    "types.offpage": "Off-page connector",
    "types.condition": "Decision",
    "types.loop": "Loop",
    "types.parallel": "Parallel execution",
    "types.separator": "Separator",
    "types.group": "Container",

    "add.process.desc": "Rectangle with double side lines",
    "add.universal.desc": "Rectangle with title, description and icon",
    "add.input.desc": "Parallelogram for data",
    "add.document.desc": "Rectangle with a wavy bottom edge",
    "add.storage.desc": "Cylinder for a database or drive",
    "add.connector.desc": "Round connection point on the diagram",
    "add.offpage.desc": "Jump to another part of the diagram",
    "add.condition.desc": "«True» and «False» branches",
    "add.loop.desc": "Arrow returns backwards",
    "add.parallel.desc": "As many arrows as you specify",
    "add.separator.desc": "Horizontally divides the diagram",
    "add.group.desc": "Groups an element, with a title",

    "props.descriptionAuthor": "Description (author's comment)",
    "props.title": "Title",
    "props.description": "Description",
    "props.icon": "Icon",
    "props.icon.none": "No icon",
    "props.icon.wrench": "Wrench",
    "props.icon.document": "Document",
    "props.icon.database": "Database",
    "props.icon.service": "External service",
    "props.icon.message": "Message",
    "props.icon.warning": "Warning",
    "props.condition": "Condition",
    "props.trueLabel": "«True» label (above the chain arrow)",
    "props.falseLabel": "«False» label (above the jump arrow)",
    "props.falseTarget": "«False» leads to element",
    "props.branchEnds": "Branch completion",
    "props.branchEnd.own": "Own end",
    "props.branchEnd.shared": "To shared continuation",
    "props.marker": "Label",
    "props.loopTarget": "Loop return to element",
    "props.loopTarget.self": "Return to itself",
    "props.loopLabel": "Loop arrow label",
    "props.branchCount": "Number of branches (arrows)",
    "props.branch": "Branch {n}",
    "props.parallelHint": "Branches continue to the next shared element unless an own end is enabled.",
    "props.separatorTitle": "Separator title",
    "props.groupTitle": "Container title",
    "props.groupHint": "Drag elements onto the zones between container rows to place them inside.",
    "props.notSet": "Not set",
    "props.responsibleTitle": "Element responsible",
    "props.responsible.none": "None",
    "props.responsible.human": "Human",
    "props.responsible.robot": "Robot",
    "props.findHuman": "Find a human…",
    "props.findRobot": "Find a robot…",
    "props.noMatches": "No matches. Add a human or robot below.",
    "props.people": "People",
    "props.robots": "Robots",
    "props.onePerLine": "one per row",
    "props.listHint": "Row order sets the number. Empty rows are skipped.",
    "responsible.newHuman": "New human",
    "responsible.newRobot": "New robot",

    "edge.label": "Label (middle of the segment)",
    "edge.startHead": "Arrow at start",
    "edge.endHead": "Arrow at end",
    "common.yes": "Yes",
    "common.no": "No",

    "render.start": "Start",
    "render.end": "End",
    "render.parallel": "Parallel",
    "render.groupDefault": "Container",

    "drag.insert": "Insert on the diagram",
    "drag.insertBranch": "Insert into branch {n}",
    "drag.insertGroup": "Inside «{title}»",
    "drag.afterGroup": "After container «{title}»",

    "a11y.addNode": "Add an element on the arrow",
    "a11y.addBranchNode": "Add an element to branch {n}",

    "template.linear.name": "Linear algorithm",
    "template.linear.desc": "Sequential execution: start, process, end.",
    "template.branch.name": "Branching",
    "template.branch.desc": "Decision block with «True» and «False» branches.",
    "template.loop.name": "Loop",
    "template.loop.desc": "Loop block with an arrow returning to the loop body.",
    "template.parallel.name": "Parallel processes",
    "template.parallel.desc": "Two parallel branches merging into a shared element.",
    "template.stages.name": "Stages with container",
    "template.stages.desc": "Stage separators and a container for grouping.",
    "template.do.title": "Perform an action",
    "template.do.desc": "Describe the algorithm step",
    "template.condition.text": "Is the condition met?",
    "template.loop.title": "Loop body",
    "template.loop.bodyDesc": "Actions repeated at each step",
    "template.loop.label": "repeat",
    "template.loop.blockDesc": "Repeat while the condition is true",
    "template.branchA": "Branch A",
    "template.branchB": "Branch B",
    "template.stage1": "Stage 1: preparation",
    "template.stage2": "Stage 2: execution",
    "template.groupTitle": "Preparation stage",
    "template.stepA": "Collect data",
    "template.stepB": "Clean the data",

    "model.cannotDupStartEnd": "Start and End cannot be duplicated.",
    "defaults.trueLabel": "True",
    "defaults.falseLabel": "False",
    "model.unknownType": "Unknown element type: {type}",
    "model.notFound": "Element not found: {id}",
    "model.noBranches": "Element has no branches.",
    "model.branchNotFound": "Branch not found.",
    "model.branchHasEnd": "This branch already has its own end.",
    "model.noInsertPlace": "Could not determine the insertion point.",
    "model.sourceNotFound": "Source element not found in the list.",
    "model.notInStructure": "Element not found in the diagram structure.",
    "model.cannotMoveStartEnd": "Start and End cannot be moved.",
    "model.branchEndOnlyBranch": "A branch end can only be moved to another branch.",
    "model.targetBranchNotFound": "Target branch not found.",
    "model.targetBranchHasEnd": "The target branch already has its own end.",
    "model.targetNotFound": "Target container not found.",
    "model.groupTopOnly": "A container can only be moved at the top level.",
    "model.groupDupTopOnly": "A container can only be duplicated at the top level.",
    "model.groupInBranch": "A container cannot be added inside a branch.",
    "model.targetInsideSelf": "An element cannot be placed inside itself or its own branch.",
    "model.containerNotFound": "Target container not found.",
    "deser.badJson": "The file is not valid JSON.",
    "deser.empty": "Empty or corrupted diagram file.",
    "deser.notBs": "The file doesn't look like a bs-creator diagram (missing app=bs-creator).",
    "deser.noNodes": "The file has no diagram elements.",
    "deser.noChain": "The file has no element chain.",
    "deser.unknownNodeType": "Unknown element type «{id}».",
    "deser.emptyChain": "The diagram chain is empty.",
  },
};

let locale = "ru";
const listeners = new Set();

function detectLocale() {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (saved && dictionaries[saved]) return saved;
  } catch { /* хранилище недоступно */ }
  const nav = String(globalThis.navigator?.language || "ru");
  return nav.toLowerCase().startsWith("ru") ? "ru" : "en";
}

export function initI18n() {
  locale = detectLocale();
  return locale;
}

export function getLocale() {
  return locale;
}

export function setLocale(next) {
  if (!dictionaries[next] || next === locale) return;
  locale = next;
  try { globalThis.localStorage?.setItem(STORAGE_KEY, next); } catch { /* хранилище недоступно */ }
  for (const fn of listeners) fn(next);
}

export function onLocaleChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function t(key, params) {
  const dict = dictionaries[locale] || dictionaries.ru;
  let value = dict[key] ?? dictionaries.ru[key] ?? key;
  if (params) {
    for (const [name, replacement] of Object.entries(params)) {
      value = value.split(`{${name}}`).join(String(replacement));
    }
  }
  return value;
}

// Перевод статической разметки: data-i18n (текст), data-i18n-title,
// data-i18n-aria, data-i18n-placeholder.
export function applyStatic(root = globalThis.document) {
  if (!root) return;
  for (const node of root.querySelectorAll("[data-i18n]")) {
    node.textContent = t(node.getAttribute("data-i18n"));
  }
  for (const node of root.querySelectorAll("[data-i18n-title]")) {
    node.setAttribute("title", t(node.getAttribute("data-i18n-title")));
  }
  for (const node of root.querySelectorAll("[data-i18n-aria]")) {
    node.setAttribute("aria-label", t(node.getAttribute("data-i18n-aria")));
  }
  for (const node of root.querySelectorAll("[data-i18n-placeholder]")) {
    node.setAttribute("placeholder", t(node.getAttribute("data-i18n-placeholder")));
  }
}