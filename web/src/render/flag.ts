export const FLAG_ATTR = "data-postern-flag";

const DECLARATIONS = [
  "all:initial",
  "display:inline-block",
  "visibility:visible",
  "opacity:1",
  "position:static",
  "margin:0 0 0 .4em",
  "padding:0 .4em",
  "border-radius:4px",
  "font:600 12px/1.5 system-ui,sans-serif",
  "color:#5a3b00",
  "-webkit-text-fill-color:#5a3b00",
  "background:#fbeed3",
  "white-space:nowrap",
  "direction:ltr",
  "unicode-bidi:isolate",
  "writing-mode:horizontal-tb",
];

export const FLAG_STYLE = DECLARATIONS.map((d) => `${d}!important`).join(";");
