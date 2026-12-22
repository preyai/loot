const paths = {
  plus: 'M12 5v14M5 12h14',
  up: 'M6 15l6-6 6 6',
  copy: 'M8 8h13v13H8zM16 5V3H3v13h2',
  edit: 'M4 16 17 3l4 4L8 20l-5 1ZM14 6l4 4',
  hide: 'M3 3l18 18M10 5q7-1 13 7l-4 4M6 7l-5 5q6 9 15 6M10 10a3 3 0 0 0 4 4',
  palette: 'M12 2a10 10 0 1 0 0 20q3 0 2-3t3-3q5 0 5-5a10 10 0 0 0-10-9ZM7 9h.4M11 6h.4M16 8h.4M6 14h.4',
  trash: 'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7',
  start: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1Z',
  filters: 'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 10h18',
  catalog: 'M15 20v-1a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v1 M12 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM16 4.2a3.5 3.5 0 0 1 0 6.6M17 14a5 5 0 0 1 5 5v1',
  market: 'M3 3v17h18M7 15l4-5 3 2 6-7m-5 0h5v5',
  uniques: 'M3 9 7 4h10l4 5-9 12ZM3 9h18M10 4 8 9l4 12 4-12-2-5',
  bases: 'm12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  styles: 'M3 5h4m4 0h10M3 12h10m4 0h4M3 19h4m4 0h10M11 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM17 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM11 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  waystones: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15M15 6v15',
  gold: 'M15 8.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM8.5 6v5M9.5 18a6.5 6.5 0 1 0 8.4-8.5M16 15l2 2',
  extras: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6m-3-3h6',
  preview: 'M1.5 12q10.5-16 21 0-10.5 16-21 0Zm14 0a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',
  export: 'M13 3H5v18h14v-7m-8-3 9-9m-6 0h6v6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  flag: 'M5 21V4m0 1c6-6 8 4 15-1v10c-7 5-9-5-15 1',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20m-10 10q-8-10 0-20 8 10 0 20Z',
  account: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9.1 9a3 3 0 1 1 4.5 2.6C12 12.6 12 13 12 14m0 3h.01',
  file: 'M5 3h9l5 5v13H5ZM14 3v6h5M9 13h6m-6 4h4',
  menu: 'M3 5h18M3 12h18M3 19h18',
  close: 'M6 6l12 12M6 18 18 6',
  down: 'M6 9l6 6 6-6',
  check: 'M4 12l5 5L20 6',
  compare: 'M4 6h16M16 2l4 4-4 4M20 18H4m4-4-4 4 4 4',
}

export type IconName = keyof typeof paths

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}
