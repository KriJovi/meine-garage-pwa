const PATHS = {
  garage: '<path d="M3 10.5L12 4l9 6.5V20a1 1 0 0 1-1 1h-3v-7H7v7H4a1 1 0 0 1-1-1z"/><path d="M9 17h6M9 14h6"/>',
  build: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4l-5.6 5.6a2 2 0 1 0 2.8 2.8l5.6-5.6a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.8-2.8z"/>',
  sparkles: '<path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 19.5V5.5M8 7h8M8 11h6"/>',
  speed: '<path d="M12 14l4-4"/><path d="M5.6 18.4a9 9 0 1 1 12.8 0"/><path d="M12 5v2"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  back: '<path d="M19 12H5"/><path d="M12 19l-7-7 7-7"/>',
  chevronRight: '<path d="M9 18l6-6-6-6"/>',
  openExternal: '<path d="M14 4h6v6"/><path d="M10 14L20 4"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 18v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z"/><circle cx="12" cy="14" r="3.5"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
  backup: '<path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M4 19h16"/>',
  close: '<path d="M18 6L6 18M6 6l12 12"/>',
  compare: '<path d="M9 12H3m0 0l3-3m-3 3l3 3"/><path d="M15 12h6m0 0l-3-3m3 3l-3 3"/>',
  oil: '<path d="M12 2.5s5.5 6.3 5.5 10.5a5.5 5.5 0 0 1-11 0C6.5 8.8 12 2.5 12 2.5z"/><path d="M9.5 14a2.8 2.8 0 0 0 2.5 2.5"/>',
  drop: '<path d="M12 3s6 6.8 6 11a6 6 0 0 1-12 0c0-4.2 6-11 6-11z"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  filter: '<path d="M3 5h18l-7 8v5l-4 2v-7z"/>',
  verified: '<path d="M12 3l2.6 1.8 3.2-.2 1.2 3 2.5 2-1.2 3 1.2 3-2.5 2-1.2 3-3.2-.2L12 21l-2.6-1.8-3.2.2-1.2-3-2.5-2 1.2-3-1.2-3 2.5-2 1.2-3 3.2.2z"/><path d="M9 12l2 2 4-4"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L2.2 18a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  torque: '<circle cx="12" cy="12" r="9"/><path d="M12 12l4-2M8 12h1"/>',
};

export function icon(name, sizeClass = 'icon-md') {
  const body = PATHS[name] || PATHS.garage;
  return `<svg class="icon ${sizeClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
