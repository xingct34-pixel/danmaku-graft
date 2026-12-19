// Local vector artwork. Dynamic titles are always separate text nodes.
const paths = {
  search: "M20.5 20.5 16 16 M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  archive: "M4 5v14M9 5v14M14 6l5 13",
  play: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M10 8.5l5.5 3.5-5.5 3.5Z",
  tune: "M3 7h5m5 0h8M3 17h9m5 0h4 M13 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
  close: "M6 6l12 12M6 18 18 6",
  downloads: "M12 3v12m-5-5 5 5 5-5M4 16v2q0 3 3 3h10q3 0 3-3v-2",
  follow: "M12 20.5C-6 10 6 -1 12 7c6-8 18 3 0 13.5Z",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  compare: "M3 8h17l-4-4M21 16H4l4 4",
  spark: "M11 3q0 8 8 9-8 1-8 9-1-8-8-9 7-1 8-9ZM19 2v5m-2.5-2.5h5",
};
export function icon(key) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "glyph");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", paths[key]);
  svg.append(path);
  return svg;
}
export function artwork() {
  const node = document.createElement("div");
  node.className = "art";
  node.setAttribute("aria-hidden", "true");
  node.innerHTML = `<svg viewBox="0 0 340 156" fill="none" xmlns="http://www.w3.org/2000/svg">
 <defs>
 <linearGradient id="iris" x2="0.7" y2="1"><stop stop-color="#aba9ff"/><stop offset=".55" stop-color="#796afa"/><stop offset="1" stop-color="#5142d3"/></linearGradient>
 <linearGradient id="foam" x1=".2" x2=".9" y2="1"><stop stop-color="#ebffff"/><stop offset="1" stop-color="#5bd7c4"/></linearGradient>
 <linearGradient id="glass" x1=".2" y1="0" x2=".65" y2="1"><stop stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity=".05"/></linearGradient>
 <linearGradient id="coral" x1=".3" x2=".5" y2="1"><stop stop-color="#ffd4b0"/><stop offset="1" stop-color="#fa946c"/></linearGradient>
 <filter id="cast" x="-50%" y="-50%" width="200%" height="220%"><feDropShadow dx="0" dy="8" stdDeviation="6" flood-color="#372c9e" flood-opacity=".18"/></filter>
 </defs>
 <ellipse cx="170" cy="85" rx="137" ry="43" transform="rotate(-12 170 85)" stroke="currentColor" stroke-opacity=".23" stroke-dasharray="4 5"/>
 <g transform="rotate(-8 169 78)" filter="url(#cast)">
 <rect x="112" y="25" width="128" height="94" rx="26" fill="#483ac1"/>
 <rect x="104" y="20" width="130" height="94" rx="25" fill="url(#iris)" stroke="#b9b3ff" stroke-width="2"/>
 <rect x="115" y="30" width="108" height="73" rx="17" fill="url(#glass)" stroke="#d5d2ff" stroke-opacity=".68"/>
 <path d="M157 50Q157 43 164 47L192 63Q199 67 192 71L164 88Q157 92 157 84Z" fill="white"/>
 </g>
 <g transform="rotate(8 90 76)" filter="url(#cast)"><path d="M54 52h58q14 0 14 14v9q0 14-14 14H90l-13 10 1-10H54q-14 0-14-14v-9q0-14 14-14Z" fill="url(#foam)" stroke="#c1f7ef"/>
 <path d="M56 70h8m10 0h35" stroke="#267d87" stroke-width="6" stroke-linecap="round"/></g>
 <g transform="rotate(7 236 107)" filter="url(#cast)">
 <path d="M211 83h61q18 0 18 17v6q0 17-18 17h-6v12l-16-12h-39q-17 0-17-17v-6q0-17 17-17" fill="white"/>
 <path d="M213 103h30m10 0h18" stroke="#8a7dfd" stroke-width="6" stroke-linecap="round"/></g>
 <g transform="rotate(14 254 44)" filter="url(#cast)"><path d="M255 61C220 42 245 20 255 36 265 20 290 42 255 61Z" fill="url(#coral)"/></g>
 <path d="M76 23q12-1 13-14 1 13 13 14-12 1-13 14-1-13-13-14Z" fill="#ffb07e"/><path d="M277 66q9-1 10-11 1 10 10 11-9 1-10 11-1-10-10-11Z" fill="#9689ff"/>
 <circle cx="97" cy="121" r="6" fill="url(#coral)"/><circle cx="46" cy="109" r="4" fill="#9387fa"/><circle cx="303" cy="88" r="4" fill="#65d7c9"/>
 </svg>`;
  return node;
}
