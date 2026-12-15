// Original vector illustration. Keep the equipment in the right half on narrow screens.
export function cover(pickle) {
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('')
  const head = pickle
    ? '<rect x="-175" y="-208" width="350" height="416" rx="68"/>'
    : '<ellipse rx="198" ry="251"/>'
  const holes = repeat(5, (y) =>
    repeat(5, (x) => {
      const a = (x - 2) * 0.415 + (y % 2) * 0.16,
        b = (y - 2) * 0.4,
        r = Math.hypot(a, b)
      return r > 0.98
        ? ''
        : '<ellipse cx="' +
            a * 89 +
            '" cy="' +
            b * 89 +
            '" rx="' +
            12 * Math.sqrt(1 - r * r) +
            '" ry="12" transform="rotate(' +
            (Math.atan2(b, a) * 180) / Math.PI +
            ' ' +
            a * 89 +
            ' ' +
            b * 89 +
            ')" fill="url(#hole)" stroke="#eeff76"/>'
    }),
  )
  return `<svg viewBox="0 0 1300 380" width="1300" height="380" xmlns="http://www.w3.org/2000/svg">
 <defs>
 <linearGradient id="court" x2=".75" y2="1"><stop stop-color="#64baff"/><stop offset="1" stop-color="#0961cc"/></linearGradient>
 <linearGradient id="shade"><stop stop-color="#06285b" stop-opacity=".97"/><stop offset=".58" stop-color="#052b60" stop-opacity=".06"/><stop offset="1" stop-color="#052752" stop-opacity="0"/></linearGradient>
 <linearGradient id="frame" x2=".78" y2="1"><stop stop-color="#fff"/><stop offset=".18" stop-color="#cbe2fc"/><stop offset=".21" stop-color="white"/><stop offset=".45" stop-color="#5693ef"/><stop offset=".46" stop-color="#0b254b"/><stop offset=".73" stop-color="#051a3c"/><stop offset=".74" stop-color="#d4fe36"/><stop offset=".79" stop-color="#dbfc43"/><stop offset=".8" stop-color="#132c56"/><stop offset="1" stop-color="#659ad6"/></linearGradient>
 <radialGradient id="ball" cx=".34" cy=".24" r=".8"><stop stop-color="#f7ff89"/><stop offset=".45" stop-color="#d6fc27"/><stop offset=".76" stop-color="#aacf08"/><stop offset=".95" stop-color="#699216"/><stop offset="1" stop-color="#a4bd32"/></radialGradient>
 <linearGradient id="hole" x2="0" y2="1"><stop stop-color="#405516"/><stop offset="1" stop-color="#99ae00"/></linearGradient>
 <pattern id="mesh" patternUnits="userSpaceOnUse" width="22" height="24"><path d="M0 0H22M0 0V24" stroke="white" stroke-width="4"/></pattern>
 <pattern id="carbon" patternUnits="userSpaceOnUse" width="7" height="7"><path d="M0 0L7 7" stroke="#3c567a" stroke-width="2"/></pattern>
 <filter id="noise"><feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="3" stitchTiles="stitch"/></filter>
 <filter id="blur" x="-.6" y="-.6" width="2.4" height="2.4"><feGaussianBlur stdDeviation="7"/></filter>
 <g id="rim">${head}</g>
 <clipPath id="round"><circle r="89"/></clipPath>
 <g id="racket">
 ${pickle ? '<path fill="#112646" d="M-145 166L-27 277V550H27V277L145 166Z"/>' : '<path stroke="#051834" stroke-width="28" fill="none" d="M-163 140Q-40 327 -17 436L-17 555M163 140Q40 327 17 436L17 555"/><path stroke="url(#frame)" stroke-width="17" fill="none" d="M-163 140Q-40 327 -17 436M163 140Q40 327 17 436"/>'}
 <use href="#rim" transform="translate(9 12)" stroke="#071c3e" stroke-width="31" fill="${pickle ? '#0d203b' : 'url(#mesh)'}"/>
 <use href="#rim" stroke="url(#frame)" stroke-width="30" fill="${pickle ? 'url(#carbon)' : 'none'}"/>
 <use href="#rim" stroke="#fff" stroke-opacity=".6" stroke-width="2" fill="none" transform="scale(1.057)"/>
 ${pickle ? '<path d="M-176 -30 L176 -145V-80L-176 35Z" fill="#007aff"/><path d="M-176 52L176 -63" stroke="#ccf527" stroke-width="11"/>' : repeat(50, (i) => '<circle transform="translate(' + 198 * Math.cos(i * 0.12566) + ' ' + 251 * Math.sin(i * 0.12566) + ')" r="3.4" fill="#102e56"/>')}
 </g></defs>
 <rect width="1300" height="380" fill="url(#court)"/>
 <path d="M395 380L976 0H1020L446 380ZM732 135L732 111L-45 7V33Z" fill="#e4f5ff"/>
 <path d="M0 70L635 188L0 640Z" fill="#084caa" opacity=".52"/>
 <g transform="translate(1170 82) rotate(38)"><use href="#racket" transform="translate(48 13)" opacity=".55" style="filter:brightness(.16) blur(4px)"/><use href="#racket"/></g>
 <g transform="translate(844 205)">
 <ellipse cx="55" cy="65" rx="109" ry="57" fill="#032569" opacity=".83" filter="url(#blur)" transform="rotate(13)"/>
 <ellipse cx="17" cy="60" rx="65" ry="32" fill="#061b40" filter="url(#blur)"/>
 <circle r="89" fill="url(#ball)"/>
 <g clip-path="url(#round)" transform="rotate(-25)">
 ${pickle ? holes : '<path d="M-100 -28 C-17 5 -15 -55 4 -94 M-10 97 C-7 48 22 0 100 20" fill="none" stroke="#829718" stroke-width="10"/><path d="M-100 -25 C-17 8 -15 -52 4 -91 M-10 99 C-7 51 22 3 100 23" fill="none" stroke="#f9ffe6" stroke-width="8"/><rect x="-90" y="-90" width="180" height="180" filter="url(#noise)" style="mix-blend-mode:multiply" opacity=".64"/>'}
 </g></g>
 <rect width="1300" height="380" opacity=".26" filter="url(#noise)" style="mix-blend-mode:overlay"/>
 <rect width="1300" height="380" fill="url(#shade)"/></svg>`
}
