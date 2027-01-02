import type { SketchGeometry } from './vehicleConfiguratorRules';

export interface VehicleSketchStageProps {
  readonly geometry: SketchGeometry;
  readonly summaryText: string;
  readonly badgeText?: string;
}

const STAGE_CSS = `
.vc-stage-card {
  background: #ffffff;
  border: 1.5px solid #cbd5e1;
  border-radius: 14px;
  padding: 14px 16px 12px;
  box-shadow: 0 6px 20px rgba(15, 23, 42, 0.07);
  box-sizing: border-box;
  max-width: 100%;
  overflow: hidden;
}

.vc-svg-root {
  width: 100%;
  height: auto;
  display: block;
  overflow: visible;
}

.vc-morph-x {
  transition: transform 340ms cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
}

.vc-morph-rect {
  transition:
    x 340ms cubic-bezier(0.22, 1, 0.36, 1),
    y 340ms cubic-bezier(0.22, 1, 0.36, 1),
    width 340ms cubic-bezier(0.22, 1, 0.36, 1),
    height 340ms cubic-bezier(0.22, 1, 0.36, 1);
}

/* Sola giden araç için saat yönünün tersine dönen teker göbeği.
   Merkez (0, 0) koordinatında çizildiği için iOS Safari / WebKit transform-box hatasından %100 bağımsızdır. */
@keyframes vcWheelSpinCCW {
  from { transform: rotate(0deg); }
  to { transform: rotate(-360deg); }
}

.vc-wheel-rotor {
  transform-origin: 0px 0px;
}

.vc-wheel-rotor.vc-spinning {
  animation: vcWheelSpinCCW 1.35s linear infinite;
  will-change: transform;
}

@media (max-width: 640px) {
  .vc-stage-card {
    padding: 8px 6px 10px;
    border-radius: 12px;
  }
  .vc-stage-footer {
    padding: 0 4px;
  }
}

/* Otomatik viteste arkada akan rüzgar çizgileri */
@keyframes vcWindStreak {
  0% {
    stroke-dashoffset: 38;
    opacity: 0.25;
  }
  50% {
    opacity: 0.95;
  }
  100% {
    stroke-dashoffset: 0;
    opacity: 0.25;
  }
}

.vc-wind-line {
  stroke-dasharray: 18 20;
  animation: vcWindStreak 0.9s linear infinite;
}

.vc-wind-line.vc-wind-2 {
  animation-delay: 0.25s;
}

.vc-wind-line.vc-wind-3 {
  animation-delay: 0.5s;
}

@media (prefers-reduced-motion: reduce) {
  .vc-morph-x,
  .vc-morph-rect {
    transition: none !important;
  }
  .vc-wheel-rotor.vc-spinning,
  .vc-wind-line {
    animation: none !important;
  }
}
`;

function MorphRect({
  x,
  y,
  width,
  height,
  rx,
  fill,
  stroke,
  strokeWidth,
}: {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rx?: number;
  readonly fill: string;
  readonly stroke?: string;
  readonly strokeWidth?: number;
}) {
  return (
    <rect
      className="vc-morph-rect"
      x={x}
      y={y}
      width={width}
      height={height}
      rx={rx}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      style={{ x, y, width, height }}
    />
  );
}

function WheelSvg({
  cx,
  cy,
  r,
  spinning,
}: {
  readonly cx: number;
  readonly cy: number;
  readonly r: number;
  readonly spinning: boolean;
}) {
  const hubR = Math.round(r * 0.56);
  const lugR = Math.round(r * 0.34);
  const lugAngles = [0, 60, 120, 180, 240, 300];

  return (
    <g className="vc-morph-x" style={{ transform: `translate(${cx}px, ${cy}px)` }}>
      {/* Çamurluk boşluğu halkası */}
      <circle cx={0} cy={0} r={r + 4} fill="#ffffff" />
      {/* Lastik */}
      <circle cx={0} cy={0} r={r} fill="#1e293b" stroke="#0f172a" strokeWidth={1.8} />
      {/* Jant çemberi */}
      <circle cx={0} cy={0} r={hubR} fill="#e2e8f0" stroke="#1e293b" strokeWidth={1.6} />
      {/* Dönen bijon ve göbek grubu — yerel (0,0) etrafında döner (iOS WebKit & Android tam uyumlu) */}
      <g className={spinning ? 'vc-wheel-rotor vc-spinning' : 'vc-wheel-rotor'}>
        <line x1={-hubR + 3} y1={0} x2={hubR - 3} y2={0} stroke="#94a3b8" strokeWidth={1.3} />
        <line x1={0} y1={-hubR + 3} x2={0} y2={hubR - 3} stroke="#94a3b8" strokeWidth={1.3} />
        {lugAngles.map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const lx = Math.cos(rad) * lugR;
          const ly = Math.sin(rad) * lugR;
          return <circle key={deg} cx={lx} cy={ly} r={1.8} fill="#1e293b" />;
        })}
        <circle cx={0} cy={0} r={4.2} fill="#334155" />
      </g>
    </g>
  );
}

function CabSvg({ g }: { readonly g: SketchGeometry }) {
  const bottomY = g.groundY - g.wheelRadiusPx + 5;
  const topY = bottomY - g.cabHeight;
  const x = g.cabX;
  const w = g.cabWidth;

  if (g.cabStyle === 'daily_single' || g.cabStyle === 'daily_double' || g.cabStyle === 'daily_van') {
    const isDouble = g.cabStyle === 'daily_double';
    const isVan = g.cabStyle === 'daily_van';
    const noseTipX = x;
    const hoodBreakX = x + 28;
    const roofFrontX = x + 56;
    const cabEndX = x + w;
    const hoodY = bottomY - 46;
    const roofTopY = topY;

    const cabPath = isVan
      ? `M ${noseTipX} ${bottomY - 14}
         L ${noseTipX} ${hoodY + 8}
         Q ${noseTipX + 2} ${hoodY} ${hoodBreakX} ${hoodY - 5}
         L ${roofFrontX} ${roofTopY + 8}
         Q ${roofFrontX + 8} ${roofTopY} ${roofFrontX + 20} ${roofTopY}
         L ${cabEndX} ${roofTopY}
         L ${cabEndX} ${bottomY}
         L ${noseTipX + 10} ${bottomY} Z`
      : `M ${noseTipX} ${bottomY - 14}
         L ${noseTipX} ${hoodY + 8}
         Q ${noseTipX + 2} ${hoodY} ${hoodBreakX} ${hoodY - 5}
         L ${roofFrontX} ${roofTopY + 6}
         Q ${roofFrontX + 6} ${roofTopY} ${roofFrontX + 16} ${roofTopY}
         L ${cabEndX - 4} ${roofTopY}
         Q ${cabEndX} ${roofTopY} ${cabEndX} ${roofTopY + 5}
         L ${cabEndX} ${bottomY}
         L ${noseTipX + 10} ${bottomY} Z`;

    return (
      <g>
        {/* Ana kabin gövdesi */}
        <path d={cabPath} fill="#ffffff" stroke="#1e293b" strokeWidth={2.2} strokeLinejoin="round" />
        {/* Ön tampon */}
        <rect
          x={noseTipX - 4}
          y={bottomY - 16}
          width={24}
          height={15}
          rx={3}
          fill="#334155"
          stroke="#1e293b"
          strokeWidth={1.8}
        />
        {/* Far (sola bakar) */}
        <polygon
          points={`${noseTipX + 1},${hoodY + 8} ${noseTipX + 22},${hoodY + 3} ${noseTipX + 20},${hoodY + 13} ${noseTipX + 1},${hoodY + 16}`}
          fill="#fde68a"
          stroke="#1e293b"
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
        {/* Ön cam + yan kapı camı */}
        <polygon
          points={`${hoodBreakX + 8},${hoodY - 3} ${roofFrontX + 10},${roofTopY + 8} ${x + 98},${roofTopY + 8} ${x + 98},${hoodY + 2} ${hoodBreakX + 8},${hoodY + 2}`}
          fill="#dbeafe"
          stroke="#1e293b"
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        {/* Yan ayna */}
        <rect x={hoodBreakX + 12} y={hoodY - 11} width={7} height={17} rx={2} fill="#1e293b" />
        {/* Ön kapı kolu */}
        <line x1={x + 86} y1={hoodY + 14} x2={x + 96} y2={hoodY + 14} stroke="#1e293b" strokeWidth={2} strokeLinecap="round" />

        {/* Çift kabin arka yolcu camı ve 2. kapı */}
        {isDouble && (
          <>
            <line x1={x + 105} y1={roofTopY + 4} x2={x + 105} y2={bottomY - 2} stroke="#1e293b" strokeWidth={1.6} />
            <rect
              x={x + 111}
              y={roofTopY + 8}
              width={34}
              height={hoodY - roofTopY - 6}
              rx={3}
              fill="#dbeafe"
              stroke="#1e293b"
              strokeWidth={1.8}
            />
            <line x1={x + 134} y1={hoodY + 14} x2={x + 143} y2={hoodY + 14} stroke="#1e293b" strokeWidth={2} strokeLinecap="round" />
          </>
        )}
      </g>
    );
  }

  if (g.cabStyle === 'eurocargo_day' || g.cabStyle === 'eurocargo_sleeper') {
    const isSleeper = g.cabStyle === 'eurocargo_sleeper';
    const cabEndX = x + w;
    return (
      <g>
        {isSleeper && (
          <path
            d={`M ${x + 28} ${topY} Q ${x + 56} ${topY - 14} ${cabEndX} ${topY - 16} L ${cabEndX} ${topY} Z`}
            fill="#f1f5f9"
            stroke="#1e293b"
            strokeWidth={2}
            strokeLinejoin="round"
          />
        )}
        <path
          d={`M ${x} ${bottomY - 16}
              L ${x + 4} ${topY + 34}
              L ${x + 18} ${topY + 6}
              Q ${x + 22} ${topY} ${x + 30} ${topY}
              L ${cabEndX - 4} ${topY}
              Q ${cabEndX} ${topY} ${cabEndX} ${topY + 5}
              L ${cabEndX} ${bottomY}
              L ${x + 6} ${bottomY} Z`}
          fill="#ffffff"
          stroke="#1e293b"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
        {/* Eurocargo ön panjur & tampon */}
        <rect x={x - 3} y={bottomY - 18} width={22} height={16} rx={3} fill="#334155" stroke="#1e293b" strokeWidth={1.8} />
        <polygon
          points={`${x + 1},${bottomY - 34} ${x + 17},${bottomY - 37} ${x + 17},${bottomY - 26} ${x + 1},${bottomY - 24}`}
          fill="#fde68a"
          stroke="#1e293b"
          strokeWidth={1.6}
        />
        {/* Ön ve kapı camı */}
        <polygon
          points={`${x + 12},${topY + 46} ${x + 23},${topY + 10} ${x + 76},${topY + 10} ${x + 76},${topY + 48}`}
          fill="#dbeafe"
          stroke="#1e293b"
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        <rect x={x + 14} y={topY + 26} width={7} height={19} rx={2} fill="#1e293b" />
        <line x1={x + 62} y1={topY + 62} x2={x + 73} y2={topY + 62} stroke="#1e293b" strokeWidth={2} />
        {/* Yataklı kabin arka yatak kompartımanı */}
        {isSleeper && (
          <>
            <line x1={x + 84} y1={topY + 4} x2={x + 84} y2={bottomY - 2} stroke="#64748b" strokeWidth={1.5} />
            <rect
              x={x + 92}
              y={topY + 14}
              width={20}
              height={26}
              rx={3}
              fill="#e0f2fe"
              stroke="#1e293b"
              strokeWidth={1.6}
            />
          </>
        )}
      </g>
    );
  }

  if (g.cabStyle === 'sway_high_sleeper') {
    const cabEndX = x + w;
    return (
      <g>
        {/* S-Way Yüksek Tavan Aerodinamik Kubbe */}
        <path
          d={`M ${x} ${bottomY - 18}
              L ${x + 4} ${topY + 46}
              L ${x + 18} ${topY + 16}
              Q ${x + 28} ${topY} ${x + 54} ${topY}
              L ${cabEndX - 4} ${topY}
              Q ${cabEndX} ${topY} ${cabEndX} ${topY + 6}
              L ${cabEndX} ${bottomY}
              L ${x + 6} ${bottomY} Z`}
          fill="#ffffff"
          stroke="#1e293b"
          strokeWidth={2.3}
          strokeLinejoin="round"
        />
        {/* Güneşlik siperi */}
        <path d={`M ${x + 13} ${topY + 20} L ${x + 24} ${topY + 15} L ${x + 22} ${topY + 23} Z`} fill="#334155" />
        {/* Kademeli S-Way ön ızgara çizgileri */}
        <line x1={x + 3} y1={bottomY - 46} x2={x + 18} y2={bottomY - 46} stroke="#334155" strokeWidth={2} />
        <line x1={x + 2} y1={bottomY - 38} x2={x + 16} y2={bottomY - 38} stroke="#334155" strokeWidth={2} />
        {/* Ön tampon */}
        <rect x={x - 3} y={bottomY - 20} width={25} height={18} rx={3} fill="#334155" stroke="#1e293b" strokeWidth={1.8} />
        <polygon
          points={`${x + 1},${bottomY - 31} ${x + 18},${bottomY - 34} ${x + 18},${bottomY - 24} ${x + 1},${bottomY - 22}`}
          fill="#fde68a"
          stroke="#1e293b"
          strokeWidth={1.6}
        />
        {/* Kapı camı */}
        <polygon
          points={`${x + 12},${topY + 60} ${x + 23},${topY + 24} ${x + 76},${topY + 24} ${x + 76},${topY + 62}`}
          fill="#dbeafe"
          stroke="#1e293b"
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        {/* Üst yatak kabartması */}
        <rect x={x + 86} y={topY + 14} width={24} height={16} rx={3} fill="#f1f5f9" stroke="#64748b" strokeWidth={1.4} />
        <rect x={x + 86} y={topY + 36} width={24} height={24} rx={3} fill="#e0f2fe" stroke="#1e293b" strokeWidth={1.6} />
        <rect x={x + 14} y={topY + 36} width={7} height={21} rx={2} fill="#1e293b" />
        <line x1={x + 62} y1={topY + 76} x2={x + 73} y2={topY + 76} stroke="#1e293b" strokeWidth={2} />
      </g>
    );
  }

  // T-Way ağır şantiye kabini (yüksek çelik tampon + dikey egzoz)
  const cabEndX = x + w;
  return (
    <g>
      <path
        d={`M ${x} ${bottomY - 22}
            L ${x + 4} ${topY + 38}
            L ${x + 17} ${topY + 8}
            Q ${x + 22} ${topY} ${x + 32} ${topY}
            L ${cabEndX - 4} ${topY}
            Q ${cabEndX} ${topY} ${cabEndX} ${topY + 5}
            L ${cabEndX} ${bottomY - 4}
            L ${x + 10} ${bottomY - 4} Z`}
        fill="#ffffff"
        stroke="#1e293b"
        strokeWidth={2.3}
        strokeLinejoin="round"
      />
      {/* Şantiye yüksek çelik tampon */}
      <polygon
        points={`${x - 4},${bottomY - 24} ${x + 20},${bottomY - 24} ${x + 22},${bottomY - 8} ${x + 2},${bottomY - 8}`}
        fill="#334155"
        stroke="#1e293b"
        strokeWidth={1.8}
      />
      <polygon
        points={`${x + 1},${bottomY - 36} ${x + 17},${bottomY - 38} ${x + 17},${bottomY - 28} ${x + 1},${bottomY - 27}`}
        fill="#fde68a"
        stroke="#1e293b"
        strokeWidth={1.6}
      />
      <polygon
        points={`${x + 12},${topY + 50} ${x + 22},${topY + 14} ${x + 74},${topY + 14} ${x + 74},${topY + 52}`}
        fill="#dbeafe"
        stroke="#1e293b"
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      <rect x={x + 13} y={topY + 26} width={7} height={20} rx={2} fill="#1e293b" />
      {/* Kabin arkası dikey şantiye egzoz/hava emiş kulesi */}
      <rect x={cabEndX + 1} y={topY - 8} width={5} height={g.cabHeight - 4} rx={2} fill="#475569" stroke="#1e293b" strokeWidth={1.4} />
    </g>
  );
}

function BodyAndChassisSvg({ g }: { readonly g: SketchGeometry }) {
  const chassisY = g.groundY - g.wheelRadiusPx - 6;

  if (g.bodyStyle === 'integral_van') {
    const bottomY = g.groundY - g.wheelRadiusPx + 5;
    const topY = bottomY - g.bodyHeightPx;
    const ribStep = Math.round(g.bodyLengthPx / 4);
    return (
      <g>
        <MorphRect
          x={g.bodyStartX - 2}
          y={topY}
          width={g.bodyLengthPx + 2}
          height={g.bodyHeightPx}
          rx={3}
          fill="#ffffff"
          stroke="#1e293b"
          strokeWidth={2.2}
        />
        {/* Sürgülü yan kapı rayı ve panel kaburgaları */}
        <line
          x1={g.bodyStartX + 8}
          y1={bottomY - 46}
          x2={g.bodyStartX + Math.min(110, g.bodyLengthPx - 14)}
          y2={bottomY - 46}
          stroke="#64748b"
          strokeWidth={1.6}
        />
        {[1, 2, 3].map((idx) => (
          <line
            key={idx}
            x1={g.bodyStartX + ribStep * idx}
            y1={topY + 10}
            x2={g.bodyStartX + ribStep * idx}
            y2={bottomY - 12}
            stroke="#cbd5e1"
            strokeWidth={1.6}
          />
        ))}
        {/* Arka stop lambası */}
        <MorphRect
          x={g.bodyStartX + g.bodyLengthPx - 5}
          y={bottomY - 34}
          width={5}
          height={18}
          rx={1}
          fill="#ef4444"
        />
      </g>
    );
  }

  if (g.bodyStyle === 'dropside_bed') {
    const bedY = chassisY - g.bodyHeightPx;
    const postHeadboardH = g.cabHeight - 16;
    const sections = 4;
    return (
      <g>
        {/* Şasi kolu */}
        <MorphRect
          x={g.chassisStartX}
          y={chassisY}
          width={g.chassisLengthPx}
          height={12}
          rx={2}
          fill="#334155"
          stroke="#1e293b"
          strokeWidth={1.8}
        />
        {/* Ön kasa siperlik dikmesi */}
        <rect
          x={g.bodyStartX}
          y={chassisY - postHeadboardH}
          width={6}
          height={postHeadboardH}
          rx={1.5}
          fill="#475569"
          stroke="#1e293b"
          strokeWidth={1.8}
        />
        {/* Açık sac kasa kapakları */}
        <MorphRect
          x={g.bodyStartX + 6}
          y={bedY}
          width={g.bodyLengthPx - 6}
          height={g.bodyHeightPx}
          rx={2}
          fill="#ffffff"
          stroke="#1e293b"
          strokeWidth={2.2}
        />
        {[1, 2, 3].map((i) => {
          const lineX = g.bodyStartX + 6 + Math.round(((g.bodyLengthPx - 6) / sections) * i);
          return (
            <line
              key={i}
              x1={lineX}
              y1={bedY + 5}
              x2={lineX}
              y2={chassisY - 5}
              stroke="#475569"
              strokeWidth={1.6}
            />
          );
        })}
      </g>
    );
  }

  if (g.bodyStyle === 'cargo_box') {
    const boxY = chassisY - g.bodyHeightPx;
    const panelCount = 5;
    return (
      <g>
        <MorphRect
          x={g.chassisStartX}
          y={chassisY}
          width={g.chassisLengthPx}
          height={13}
          rx={2}
          fill="#334155"
          stroke="#1e293b"
          strokeWidth={1.8}
        />
        <MorphRect
          x={g.bodyStartX}
          y={boxY}
          width={g.bodyLengthPx}
          height={g.bodyHeightPx}
          rx={3}
          fill="#ffffff"
          stroke="#1e293b"
          strokeWidth={2.2}
        />
        {[1, 2, 3, 4].map((i) => {
          const lx = g.bodyStartX + Math.round((g.bodyLengthPx / panelCount) * i);
          return (
            <line
              key={i}
              x1={lx}
              y1={boxY + 8}
              x2={lx}
              y2={chassisY - 8}
              stroke="#cbd5e1"
              strokeWidth={1.6}
            />
          );
        })}
      </g>
    );
  }

  if (g.bodyStyle === 'tractor_fifth_wheel' || g.bodyStyle === 'tractor_with_trailer') {
    const rearX = g.rearAxleXs[0] ?? g.chassisStartX + 90;
    const withTrailer = g.bodyStyle === 'tractor_with_trailer';
    const fifthWheelTopY = 116;
    const trailerTopY = 22;
    const trailerBodyH = fifthWheelTopY - trailerTopY;

    return (
      <g>
        {/* Çekici şasisi */}
        <MorphRect
          x={g.chassisStartX}
          y={chassisY}
          width={g.chassisLengthPx}
          height={14}
          rx={2}
          fill="#334155"
          stroke="#1e293b"
          strokeWidth={1.8}
        />
        {/* Kabin arkası kedi yolu & spiral dorse hava / elektrik bağlantı hortumları */}
        <g>
          <line
            x1={g.chassisStartX + 5}
            y1={chassisY}
            x2={g.chassisStartX + 5}
            y2={chassisY - 46}
            stroke="#475569"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <path
            d={
              withTrailer
                ? `M ${g.chassisStartX + 5} ${chassisY - 40} C ${g.chassisStartX + 12} ${chassisY - 30}, ${g.bodyStartX - 6} ${chassisY - 50}, ${g.bodyStartX} ${chassisY - 38}`
                : `M ${g.chassisStartX + 5} ${chassisY - 42} Q ${g.chassisStartX + 16} ${chassisY - 35} ${g.chassisStartX + 7} ${chassisY - 27} Q ${g.chassisStartX + 16} ${chassisY - 20} ${g.chassisStartX + 8} ${chassisY - 12}`
            }
            fill="none"
            stroke="#eab308"
            strokeWidth={1.7}
            strokeLinecap="round"
          />
          <path
            d={
              withTrailer
                ? `M ${g.chassisStartX + 5} ${chassisY - 32} C ${g.chassisStartX + 13} ${chassisY - 22}, ${g.bodyStartX - 5} ${chassisY - 40}, ${g.bodyStartX} ${chassisY - 28}`
                : `M ${g.chassisStartX + 5} ${chassisY - 36} Q ${g.chassisStartX + 19} ${chassisY - 29} ${g.chassisStartX + 9} ${chassisY - 21} Q ${g.chassisStartX + 18} ${chassisY - 14} ${g.chassisStartX + 10} ${chassisY - 7}`
            }
            fill="none"
            stroke="#ef4444"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        </g>
        {/* Yan yakıt tankı / alüminyum depo */}
        <MorphRect
          x={g.chassisStartX + 12}
          y={chassisY - 5}
          width={Math.max(42, rearX - g.chassisStartX - 48)}
          height={22}
          rx={4}
          fill="#cbd5e1"
          stroke="#1e293b"
          strokeWidth={1.8}
        />

        {/* 13.60 m Treyler / Dorse (5. teker pleyt üzerine kingpin ile oturur) */}
        {withTrailer && (
          <g>
            <MorphRect
              x={g.bodyStartX}
              y={trailerTopY}
              width={g.bodyLengthPx}
              height={trailerBodyH}
              rx={3}
              fill="#f8fafc"
              stroke="#1e293b"
              strokeWidth={2.2}
            />
            {[1, 2, 3, 4, 5, 6].map((idx) => {
              const px = g.bodyStartX + Math.round((g.bodyLengthPx / 7) * idx);
              return (
                <line
                  key={idx}
                  x1={px}
                  y1={trailerTopY + 8}
                  x2={px}
                  y2={fifthWheelTopY - 8}
                  stroke="#cbd5e1"
                  strokeWidth={1.5}
                />
              );
            })}
            {/* Dorse park ayakları (katlı/yarı açık) */}
            <rect
              x={g.bodyStartX + 132}
              y={fifthWheelTopY}
              width={8}
              height={34}
              rx={1}
              fill="#475569"
              stroke="#1e293b"
              strokeWidth={1.5}
            />
            <line
              x1={g.bodyStartX + 128}
              y1={fifthWheelTopY + 34}
              x2={g.bodyStartX + 144}
              y2={fifthWheelTopY + 34}
              stroke="#1e293b"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            {/* Dorse arka şasi alt kirişi */}
            <rect
              x={g.bodyStartX + 148}
              y={fifthWheelTopY}
              width={g.bodyLengthPx - 156}
              height={12}
              rx={1.5}
              fill="#334155"
              stroke="#1e293b"
              strokeWidth={1.5}
            />
          </g>
        )}
      </g>
    );
  }

  if (g.bodyStyle === 'tipper_bed') {
    const bedTopY = chassisY - g.bodyHeightPx;
    const x0 = g.bodyStartX + 8;
    const xEnd = g.bodyStartX + g.bodyLengthPx;
    const ribCount = 5;
    return (
      <g>
        <MorphRect
          x={g.chassisStartX}
          y={chassisY}
          width={g.chassisLengthPx}
          height={14}
          rx={2}
          fill="#334155"
          stroke="#1e293b"
          strokeWidth={1.8}
        />
        {/* Teleskopik ön damper pistonu */}
        <rect x={g.bodyStartX + 1} y={bedTopY + 8} width={6} height={g.bodyHeightPx - 8} fill="#64748b" stroke="#1e293b" strokeWidth={1.5} />
        {/* Hardox Kaya Damperi Gövdesi + Kabin Üstü Siperlik */}
        <polygon
          points={`${x0 - 16},${bedTopY - 10} ${x0 + 16},${bedTopY - 10} ${x0 + 16},${bedTopY} ${xEnd},${bedTopY} ${xEnd - 10},${chassisY} ${x0},${chassisY} ${x0},${bedTopY - 2}`}
          fill="#ffffff"
          stroke="#1e293b"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
        {[1, 2, 3, 4].map((i) => {
          const rx = x0 + 14 + Math.round(((xEnd - x0 - 28) / ribCount) * i);
          return (
            <line
              key={i}
              x1={rx}
              y1={bedTopY + 6}
              x2={rx}
              y2={chassisY - 5}
              stroke="#475569"
              strokeWidth={2}
            />
          );
        })}
      </g>
    );
  }

  // Beton Mikseri Tamburu (mixer_drum)
  const drumCenterY = chassisY - 46;
  const x0 = g.bodyStartX + 6;
  const drumLen = g.bodyLengthPx - 18;
  return (
    <g>
      <MorphRect
        x={g.chassisStartX}
        y={chassisY}
        width={g.chassisLengthPx}
        height={14}
        rx={2}
        fill="#334155"
        stroke="#1e293b"
        strokeWidth={1.8}
      />
      {/* Ön su tankı ve tahrik kulesi */}
      <rect x={x0} y={chassisY - 68} width={18} height={68} rx={3} fill="#e2e8f0" stroke="#1e293b" strokeWidth={1.8} />
      {/* Eğimli armut tipi mikser kazanı */}
      <path
        d={`M ${x0 + 20} ${chassisY - 14}
            L ${x0 + 22} ${drumCenterY - 24}
            Q ${x0 + drumLen * 0.48} ${drumCenterY - 46} ${x0 + drumLen - 8} ${drumCenterY - 30}
            L ${x0 + drumLen + 6} ${drumCenterY - 16}
            L ${x0 + drumLen + 2} ${drumCenterY + 12}
            Q ${x0 + drumLen * 0.5} ${chassisY - 2} ${x0 + 20} ${chassisY - 14} Z`}
        fill="#ffffff"
        stroke="#1e293b"
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      {/* Helezonik mikser çizgileri */}
      <path
        d={`M ${x0 + 56} ${drumCenterY - 34} Q ${x0 + 78} ${drumCenterY} ${x0 + 96} ${chassisY - 10}`}
        fill="none"
        stroke="#64748b"
        strokeWidth={2}
      />
      <path
        d={`M ${x0 + 114} ${drumCenterY - 36} Q ${x0 + 136} ${drumCenterY - 2} ${x0 + 154} ${chassisY - 13}`}
        fill="none"
        stroke="#64748b"
        strokeWidth={2}
      />
      {/* Arka beton dolum hunisi & oluk */}
      <polygon
        points={`${x0 + drumLen - 4},${drumCenterY - 36} ${x0 + drumLen + 16},${drumCenterY - 42} ${x0 + drumLen + 10},${drumCenterY - 16}`}
        fill="#cbd5e1"
        stroke="#1e293b"
        strokeWidth={1.8}
      />
    </g>
  );
}

function RearAxleMiniDiagram({ kind }: { readonly kind: 'single' | 'twin' }) {
  const isTwin = kind === 'twin';
  return (
    <div
      data-testid="rear-axle-view"
      data-wheel-kind={kind}
      style={{ display: 'inline-flex', flexDirection: 'column', gap: 3 }}
    >
      <svg width="118" height="34" viewBox="0 0 118 34" aria-label={isTwin ? 'Arkadan çift teker aks' : 'Arkadan tek teker aks'}>
        {/* Aks mili ve diferansiyel karpuzu */}
        <rect x="18" y="13" width="82" height="7" rx="2" fill="#334155" />
        <circle cx="59" cy="16.5" r="7" fill="#334155" stroke="#1e293b" strokeWidth="1.5" />
        {isTwin ? (
          <>
            {/* Sol çift teker */}
            <rect x="3" y="3" width="10" height="27" rx="3" fill="#1e293b" />
            <rect x="15" y="3" width="10" height="27" rx="3" fill="#1e293b" />
            {/* Sağ çift teker */}
            <rect x="93" y="3" width="10" height="27" rx="3" fill="#1e293b" />
            <rect x="105" y="3" width="10" height="27" rx="3" fill="#1e293b" />
          </>
        ) : (
          <>
            {/* Sol tek teker */}
            <rect x="10" y="3" width="12" height="27" rx="3" fill="#1e293b" />
            {/* Sağ tek teker */}
            <rect x="96" y="3" width="12" height="27" rx="3" fill="#1e293b" />
          </>
        )}
      </svg>
      <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
        Arkadan: {isTwin ? 'çift teker' : 'tek teker'}
      </span>
    </div>
  );
}

function getStageCameraBox(g: SketchGeometry): {
  readonly vbX: number;
  readonly vbY: number;
  readonly vbW: number;
  readonly vbH: number;
} {
  if (g.bodyStyle === 'tractor_with_trailer') {
    return { vbX: 54, vbY: 14, vbW: 586, vbH: 202 };
  }
  switch (g.family) {
    case 'daily35_chassis':
      return { vbX: 54, vbY: 50, vbW: 460, vbH: 156 };
    case 'daily35_van':
      return { vbX: 54, vbY: 36, vbW: 418, vbH: 170 };
    case 'daily70':
      return { vbX: 54, vbY: 46, vbW: 512, vbH: 160 };
    case 'eurocargo':
      return { vbX: 54, vbY: 26, vbW: 520, vbH: 180 };
    case 'sway':
      return { vbX: 54, vbY: 24, vbW: 386, vbH: 192 };
    case 'tway':
      return { vbX: 54, vbY: 28, vbW: 468, vbH: 178 };
  }
}

export default function VehicleSketchStage({
  geometry,
  summaryText,
  badgeText,
}: VehicleSketchStageProps) {
  const { vbX, vbY, vbW, vbH } = getStageCameraBox(geometry);
  const maxStageX = vbX + vbW - 6;

  const rightmostVehicleX = Math.max(
    geometry.chassisStartX + geometry.chassisLengthPx,
    geometry.bodyStartX + geometry.bodyLengthPx
  );
  const windStartX = Math.min(maxStageX - 34, rightmostVehicleX + 8);

  return (
    <div className="vc-stage-card" data-testid="vehicle-sketch-stage">
      <style>{STAGE_CSS}</style>

      <svg
        className="vc-svg-root"
        width={vbW}
        height={vbH}
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        style={{ aspectRatio: `${vbW} / ${vbH}` }}
        role="img"
        aria-label={`Araç yandan görünüş eskizi: ${summaryText}`}
      >
        {/* Zemin çizgisi */}
        <line
          x1={vbX + 4}
          y1={geometry.groundY}
          x2={maxStageX}
          y2={geometry.groundY}
          stroke="#94a3b8"
          strokeWidth={2.4}
          strokeLinecap="round"
        />

        {/* Otomatik viteste arkada rüzgar / hız çizgileri */}
        {geometry.isAutomatic && (
          <g data-testid="auto-wind-lines">
            <line
              className="vc-wind-line vc-wind-1"
              x1={windStartX}
              y1={geometry.groundY - 98}
              x2={Math.min(maxStageX, windStartX + 38)}
              y2={geometry.groundY - 98}
              stroke="#38bdf8"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            <line
              className="vc-wind-line vc-wind-2"
              x1={windStartX + 6}
              y1={geometry.groundY - 72}
              x2={Math.min(maxStageX, windStartX + 48)}
              y2={geometry.groundY - 72}
              stroke="#0284c7"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            <line
              className="vc-wind-line vc-wind-3"
              x1={windStartX + 2}
              y1={geometry.groundY - 46}
              x2={Math.min(maxStageX, windStartX + 34)}
              y2={geometry.groundY - 46}
              stroke="#38bdf8"
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Şasi & Kasa / Üstyapı */}
        <BodyAndChassisSvg g={geometry} />

        {/* Kabin (hepsi sola bakar) */}
        <CabSvg g={geometry} />

        {/* Ön Aks Teker(ler)i */}
        {geometry.frontAxleXs.map((ax, idx) => (
          <WheelSvg
            key={`front-${idx}`}
            cx={ax}
            cy={geometry.groundY - geometry.wheelRadiusPx}
            r={geometry.wheelRadiusPx}
            spinning={geometry.isAutomatic}
          />
        ))}

        {/* Arka Aks Teker(ler)i */}
        {geometry.rearAxleXs.map((ax, idx) => (
          <WheelSvg
            key={`rear-${idx}`}
            cx={ax}
            cy={geometry.groundY - geometry.wheelRadiusPx}
            r={geometry.wheelRadiusPx}
            spinning={geometry.isAutomatic}
          />
        ))}

        {/* Dorse Aks Tekerleri (S-Way Dorseli modda) */}
        {geometry.trailerAxleXs.map((ax, idx) => (
          <WheelSvg
            key={`trailer-${idx}`}
            cx={ax}
            cy={geometry.groundY - 22}
            r={22}
            spinning={geometry.isAutomatic}
          />
        ))}

        {/* S-Way Çekici Arka Dingil Üstü Yatay 5. Teker & Pleyt Bağlama Yeri (Teker katmanının üstünde çizilir ki asla kapanmasın) */}
        {(geometry.bodyStyle === 'tractor_fifth_wheel' ||
          geometry.bodyStyle === 'tractor_with_trailer') && (() => {
          const rearX = geometry.rearAxleXs[0] ?? geometry.chassisStartX + 90;
          const withTrailer = geometry.bodyStyle === 'tractor_with_trailer';
          return (
            <g
              data-testid="sway-fifth-wheel-plate"
              className="vc-morph-x"
              style={{ transform: `translateX(${rearX}px)` }}
            >
              {/* Çekici arka çamurluk kemeri & paçalık */}
              <path
                d="M -31 158 A 31 31 0 0 1 31 158 L 31 175"
                fill="none"
                stroke="#1e293b"
                strokeWidth={2.8}
                strokeLinecap="round"
              />
              {/* Oluklu pleyt bağlama alt tablası (şasi üstü montaj plakası) */}
              <rect
                x={-34}
                y={129}
                width={62}
                height={5.5}
                rx={1.5}
                fill="#475569"
                stroke="#1e293b"
                strokeWidth={1.6}
              />
              {[-25, -13, -1, 11, 21].map((bx) => (
                <circle key={bx} cx={bx} cy={131.8} r={1.1} fill="#e2e8f0" />
              ))}
              {/* 5. teker mafsal ayakları (trunnion kaidesi) */}
              <polygon
                points="-16,129 12,129 7,121 -11,121"
                fill="#334155"
                stroke="#1e293b"
                strokeWidth={1.7}
                strokeLinejoin="round"
              />
              <circle cx={-2} cy={125} r={2} fill="#e2e8f0" stroke="#1e293b" strokeWidth={1.1} />
              {/* Pleyt kilit açma kolu */}
              <line x1={-14} y1={124} x2={-33} y2={124} stroke="#1e293b" strokeWidth={2} strokeLinecap="round" />
              <circle cx={-35} cy={124} r={2.3} fill="#ffffff" stroke="#1e293b" strokeWidth={1.5} />
              {/* Arka dorse giriş çatalı / eğimli kılavuz rampa */}
              <polygon
                points="17,118.5 31,125.5 27,128 14,121.5"
                fill="#94a3b8"
                stroke="#1e293b"
                strokeWidth={1.6}
                strokeLinejoin="round"
              />
              {/* Arka dingil üstü YATAY 5. TEKER (PLEYT DİSKİ) */}
              <ellipse
                cx={-2}
                cy={119.5}
                rx={24}
                ry={4.6}
                fill="#cbd5e1"
                stroke="#1e293b"
                strokeWidth={2.1}
              />
              {/* Pleyt merkez kingpin kilit yuvası */}
              <ellipse cx={-2} cy={119.3} rx={10} ry={1.9} fill="#1e293b" />

              {withTrailer ? (
                /* Dorseli modda pleyt yuvasına oturan çelik kingpin */
                <rect
                  x={-5}
                  y={114}
                  width={6}
                  height={5.5}
                  rx={1}
                  fill="#0284c7"
                  stroke="#1e293b"
                  strokeWidth={1.3}
                />
              ) : (
                /* Dorsesiz modda pleyt bağlama yerini net gösteren işaretçi (rijit kamyon sanılmasın) */
                <g data-testid="sway-fifth-wheel-callout">
                  <line
                    x1={-2}
                    y1={96}
                    x2={-2}
                    y2={113}
                    stroke="#0284c7"
                    strokeWidth={1.7}
                    strokeDasharray="3 2"
                  />
                  <polygon points="-2,115 -5.5,109.5 1.5,109.5" fill="#0284c7" />
                  <rect
                    x={-45}
                    y={77}
                    width={86}
                    height={18}
                    rx={5}
                    fill="#e0f2fe"
                    stroke="#0284c7"
                    strokeWidth={1.4}
                  />
                  <text
                    x={-2}
                    y={89.5}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="800"
                    fill="#0369a1"
                  >
                    5. teker (pleyt)
                  </text>
                </g>
              )}
            </g>
          );
        })()}

        {/* S-Way 500 Full Plus / 580 "+15 cm" Arka Aks Kayma İşareti */}
        {geometry.plus15Cm.visible && (
          <g data-testid="sway-plus15cm-marker">
            {/* 500 Full referans aks izi */}
            <line
              x1={geometry.plus15Cm.baselineAxleX}
              y1={geometry.groundY + 3}
              x2={geometry.plus15Cm.baselineAxleX}
              y2={geometry.groundY + 21}
              stroke="#64748b"
              strokeWidth={1.6}
              strokeDasharray="3 2"
            />
            {/* Kaymış gerçek arka aks izi */}
            <line
              x1={geometry.plus15Cm.actualAxleX}
              y1={geometry.groundY + 3}
              x2={geometry.plus15Cm.actualAxleX}
              y2={geometry.groundY + 21}
              stroke="#0284c7"
              strokeWidth={2}
            />
            {/* Ok çizgisi */}
            <line
              x1={geometry.plus15Cm.baselineAxleX}
              y1={geometry.groundY + 14}
              x2={geometry.plus15Cm.actualAxleX}
              y2={geometry.groundY + 14}
              stroke="#0284c7"
              strokeWidth={2}
            />
            <polygon
              points={`${geometry.plus15Cm.actualAxleX},${geometry.groundY + 14} ${geometry.plus15Cm.actualAxleX - 5},${geometry.groundY + 10.5} ${geometry.plus15Cm.actualAxleX - 5},${geometry.groundY + 17.5}`}
              fill="#0284c7"
            />
            {/* +15 cm rozeti */}
            <rect
              x={geometry.plus15Cm.actualAxleX + 6}
              y={geometry.groundY + 5}
              width={52}
              height={18}
              rx={5}
              fill="#e0f2fe"
              stroke="#0284c7"
              strokeWidth={1.4}
            />
            <text
              x={geometry.plus15Cm.actualAxleX + 32}
              y={geometry.groundY + 18}
              textAnchor="middle"
              fontSize="11"
              fontWeight="800"
              fill="#0369a1"
            >
              {geometry.plus15Cm.label}
            </text>
          </g>
        )}
      </svg>

      {/* Özet Başlık & Arkadan Aks Görünümü */}
      <div
        className="vc-stage-footer"
        style={{
          marginTop: 6,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <div
            data-testid="configurator-summary-text"
            style={{
              fontSize: '13.5px',
              fontWeight: 800,
              color: '#0f172a',
              lineHeight: 1.35,
            }}
          >
            {summaryText}
          </div>
          {badgeText && (
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 800,
                padding: '3px 10px',
                borderRadius: 999,
                background: '#eff6ff',
                color: '#1d4ed8',
                border: '1px solid #bfdbfe',
              }}
            >
              {badgeText}
            </span>
          )}
        </div>

        <div>
          <RearAxleMiniDiagram kind={geometry.rearWheelKind} />
        </div>
      </div>
    </div>
  );
}
