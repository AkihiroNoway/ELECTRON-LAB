import type { CircuitComponent } from '../../engine/circuit/types';

/** 回路記号。抵抗はJIS C 0617(IEC 60617)系の長方形で描く。回転前の向きで描画する。 */
export function ComponentSymbol({ component: c }: { component: Pick<CircuitComponent, 'kind' | 'rotation' | 'params'> }) {
  const upright = `rotate(${-c.rotation})`;
  switch (c.kind) {
    case 'resistor':
      return (
        <>
          <path d="M-40 0H-22M22 0H40" />
          <rect x={-22} y={-8} width={44} height={16} className="fill-surface" />
        </>
      );
    case 'vsource':
      return (
        <>
          <rect x={-5} y={-16} width={10} height={32} className="fill-surface" stroke="none" />
          <path d="M-40 0H-5M5 0H40" />
          <path d="M-5 -17V17" />
          <path d="M5 -9V9" className="thick" />
          <text transform={`translate(-18 -14) ${upright}`} className="polarity">+</text>
        </>
      );
    case 'isource':
      return (
        <>
          <path d="M-40 0H-18M18 0H40" />
          <circle r={18} className="fill-surface" />
          <path d="M11 0H-10M-4 -5L-11 0L-4 5" />
        </>
      );
    case 'acsource':
      return (
        <>
          <path d="M-40 0H-18M18 0H40" />
          <circle r={18} className="fill-surface" />
          <path transform={upright} d="M-11 0C-8 -11 -3 -11 0 0S8 11 11 0" fill="none" />
          <text transform={`translate(-28 -9) ${upright}`} className="polarity">+</text>
        </>
      );
    case 'switch':
      return (
        <>
          <rect x={-18} y={-8} width={36} height={16} className="fill-surface" stroke="none" />
          <path d="M-40 0H-20M20 0H40" />
          <path d={c.params.closed ? 'M-20 0H20' : 'M-20 0L16 -17'} className="thick-line" />
          <circle cx={-20} r={3} className="fill-surface" />
          <circle cx={20} r={3} className="fill-surface" />
        </>
      );
    case 'capacitor':
      return (
        <>
          <rect x={-5} y={-16} width={10} height={32} className="fill-surface" stroke="none" />
          <path d="M-40 0H-5M5 0H40" />
          <path d="M-5 -16V16M5 -16V16" className="thick-line" />
        </>
      );
    case 'inductor':
      return (
        <>
          <rect x={-24} y={-9} width={48} height={12} className="fill-surface" stroke="none" />
          <path d="M-40 0H-24A6 6 0 0 1 -12 0A6 6 0 0 1 0 0A6 6 0 0 1 12 0A6 6 0 0 1 24 0H40" fill="none" />
        </>
      );
    case 'led':
      return (
        <>
          <rect x={-12} y={-13} width={24} height={26} className="fill-surface" stroke="none" />
          <path d="M-40 0H-12M12 0H40" />
          <path d="M-12 -13V13L12 0Z" className="fill-surface" />
          <path d="M12 -13V13" />
          <path d="M-2 15L6 25M1.5 24L6 25L6 20M7 13L15 23M10.5 22L15 23L15 18" />
        </>
      );
    case 'ammeter':
    case 'voltmeter':
    case 'ohmmeter':
      return (
        <>
          <path d="M-40 0H-17M17 0H40" />
          <circle r={17} className="fill-meter" />
          <text transform={upright} className="meter-letter">{{ ammeter: 'A', voltmeter: 'V', ohmmeter: 'Ω' }[c.kind]}</text>
          {c.kind !== 'ohmmeter' && <text transform={`translate(-28 -9) ${upright}`} className="polarity">+</text>}
        </>
      );
    case 'ground':
      return <path d="M0 0V12M-13 12H13M-8 17H8M-3 22H3" />;
    case 'port':
      return <path d="M0 0V-12" className="thin" />;
    case 'junction':
      return null;
  }
}
