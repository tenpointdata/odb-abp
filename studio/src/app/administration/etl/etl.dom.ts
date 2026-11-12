// Typed adapter for the DOM side of the ETL editor: the module canvases, the drag-and-drop
// transformer list (util/draggable-sortable), Bootstrap popovers and panel toggling. Element
// ids are those of etl.component.html. All jQuery plugin access goes through the narrow
// interfaces below instead of `any`.
import * as $ from "jquery";
import "../../util/draggable-sortable/jquery-sortable.js";

interface Point {
  left: number;
  top: number;
}

interface SortableContainer {
  rootGroup: { pointer: Point };
}

type SortableSuper = (item: JQuery, container: SortableContainer) => void;

interface SortableOptions {
  group: string;
  pullPlaceholder: boolean;
  onDrop(item: JQuery, container: SortableContainer, _super: SortableSuper): void;
  onDragStart(item: JQuery, container: SortableContainer, _super: SortableSuper): void;
  onDrag(item: JQuery, position: Point): void;
}

interface PopoverOptions {
  placement: string;
  trigger: string;
}

/** The jQuery plugins the editor uses: jquery-sortable and Bootstrap's popover. */
interface EtlPlugins {
  sortable(command: SortableOptions | "destroy"): JQuery;
  popover(command: PopoverOptions | "hide"): JQuery;
}

function plugins(element: JQuery): JQuery & EtlPlugins {
  return element as JQuery & EtlPlugins;
}

const TRANSFORMER_LIST = "#transformerList";
const INDEX_ATTRIBUTE = "data-transformer-index";

const COLORS = {extractor: "#ff9966", transformer: "#00b386", loader: "#bf80ff"};

/** Draws a module block: a box with the module type and "click to configure". */
function drawBlock(canvas: HTMLCanvasElement, label: string, color: string): void {
  canvas.width = 300;
  canvas.height = 120;
  canvas.style.width = "200px";
  canvas.style.height = "80px";
  canvas.style.position = "relative";

  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.beginPath();
  ctx.rect(10, 10, 220, 100);
  ctx.fillStyle = "#eeeeee";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#444444";
  ctx.stroke();
  ctx.font = "bold 24px sans-serif";
  ctx.fillStyle = color;
  ctx.fillText(label.toUpperCase(), 50, 50);
  ctx.font = "18px sans-serif";
  ctx.fillStyle = "#444444";
  ctx.fillText("click to configure", 50, 85);
}

function showSingleBlock(id: string, type: string, color: string): void {
  const canvas = document.getElementById(id);
  if (!(canvas instanceof HTMLCanvasElement)) return;
  drawBlock(canvas, type, color);
  canvas.style.top = "70px";
  canvas.style.left = "0px";
  $(canvas).slideDown(1000);
}

export function showExtractorBlock(type: string): void {
  showSingleBlock("eCanvas", type, COLORS.extractor);
}

export function hideExtractorBlock(): void {
  $("#eCanvas").fadeOut(1000);
}

export function showLoaderBlock(type: string): void {
  showSingleBlock("lCanvas", type, COLORS.loader);
}

export function hideLoaderBlock(): void {
  $("#lCanvas").fadeOut(1000);
}

/** Redraws the transformer list from the configuration's order. */
export function renderTransformers(types: string[], onSelect: (index: number) => void): void {
  const list = document.querySelector(TRANSFORMER_LIST);
  if (!list) return;
  while (list.firstChild) list.removeChild(list.firstChild);
  types.forEach((type, index) => {
    const entry = document.createElement("li");
    const canvas = document.createElement("canvas");
    canvas.setAttribute(INDEX_ATTRIBUTE, String(index));
    drawBlock(canvas, type, COLORS.transformer);
    canvas.addEventListener("click", () => onSelect(Number(canvas.getAttribute(INDEX_ATTRIBUTE))));
    entry.appendChild(canvas);
    list.appendChild(entry);
  });
}

/**
 * The transformers' configuration indexes in the order they are shown, after any drag and
 * drop; undefined when the list is not on screen.
 */
export function transformerOrder(): number[] | undefined {
  const list = document.querySelector(TRANSFORMER_LIST);
  if (!list) return undefined;
  const canvases = list.querySelectorAll(`canvas[${INDEX_ATTRIBUTE}]`);
  const order: number[] = [];
  for (let i = 0; i < canvases.length; i++) order.push(Number(canvases[i].getAttribute(INDEX_ATTRIBUTE)));
  return order;
}

/** Shows the "please create" hints and "+" buttons only for the modules that are missing. */
export function updatePlaceholders(present: { extractor: boolean; transformers: boolean; loader: boolean }): void {
  $("#pleaseExtractor, #createExtractor").toggle(!present.extractor);
  $("#pleaseTransformer").toggle(!present.transformers);
  $("#pleaseLoader, #createLoader").toggle(!present.loader);
}

export type OptionsPanel = "extractor" | "transformer" | "loader" | "placeholder";

const PANELS: { [panel in OptionsPanel]: string } = {
  extractor: "#extractorOptions",
  transformer: "#transformerOptions",
  loader: "#loaderOptions",
  placeholder: "#panelPlaceholder"
};

/** Shows one parameter panel on the right and hides the others. */
export function showPanel(panel: OptionsPanel, animate: boolean): void {
  (Object.keys(PANELS) as OptionsPanel[]).forEach(name => {
    const element = $(PANELS[name]);
    if (name === panel) {
      if (animate) element.slideDown(800); else element.show();
    } else {
      if (animate) element.slideUp(800); else element.hide();
    }
  });
}

/** Makes the transformer list sortable by drag and drop, with the drop animation. */
export function enableSorting(): void {
  let adjustment: Point = {left: 0, top: 0};
  plugins($(TRANSFORMER_LIST)).sortable({
    group: "transformerList",
    pullPlaceholder: true,
    onDrop(item, container, _super) {
      const clone = $("<li/>").css({height: 0});
      item.before(clone);
      clone.animate({height: item.height()});
      item.animate(clone.position(), () => {
        clone.detach();
        _super(item, container);
      });
    },
    onDragStart(item, container, _super) {
      const offset = item.offset();
      const pointer = container.rootGroup.pointer;
      adjustment = {left: pointer.left - offset.left, top: pointer.top - offset.top};
      _super(item, container);
    },
    onDrag(item, position) {
      item.css({left: position.left - adjustment.left, top: position.top - adjustment.top});
    }
  });
}

/** Detaches the sortable plugin; needed before the list leaves the page or the order is read. */
export function disableSorting(): void {
  plugins($(TRANSFORMER_LIST)).sortable("destroy");
}

export function enablePopovers(): void {
  plugins($('[data-toggle="popover"]')).popover({placement: "right", trigger: "hover"});
}

export function closePopovers(): void {
  plugins($('[data-toggle="popover"]')).popover("hide");
}

export function scrollLogToEnd(): void {
  $("#logArea").scrollTop(9999999);
}

const watchedInputs = new WeakSet<HTMLElement>();

/**
 * Reads the JSON file chosen in #fileInput, previews it in #fileDisplayArea and passes its text
 * to onLoaded. Safe to call on every click: the listener is attached once per input.
 */
export function watchConfigFile(onLoaded: (text: string) => void): void {
  const input = document.getElementById("fileInput");
  const display = document.getElementById("fileDisplayArea");
  if (!(input instanceof HTMLInputElement) || !display || watchedInputs.has(input)) return;
  watchedInputs.add(input);
  input.addEventListener("change", () => {
    const file = input.files && input.files[0];
    if (!file || !/json.*/.test(file.type)) {
      display.innerText = "You selected an invalid configuration. Please select a json file!";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result);
      display.innerText = text;
      onLoaded(text);
    };
    reader.readAsText(file);
  });
}
