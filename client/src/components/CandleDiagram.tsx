export function CandleDiagram() {
  return (
    <figure className="candle-diagram" aria-label="Diagrama explicativo de una vela alcista y una bajista">
      <svg
        viewBox="0 0 320 156"
        role="img"
        aria-labelledby="candle-diagram-title"
        className="candle-diagram-svg"
      >
        <title id="candle-diagram-title">
          Anatomía de una vela japonesa verde (subida) y una roja (bajada)
        </title>

        {/* Alcista (Verde) */}
        <g>
          <text x="64" y="16" textAnchor="middle" className="cd-heading cd-bull">
            Vela verde (sube)
          </text>
          {/* Mecha superior e inferior */}
          <line x1="64" y1="30" x2="64" y2="128" className="cd-wick cd-bull-stroke" />
          {/* Cuerpo */}
          <rect x="48" y="52" width="32" height="52" rx="2" className="cd-body-bull" />

          {/* Guías izquierda */}
          <line x1="64" y1="30" x2="94" y2="30" className="cd-guide" />
          <text x="98" y="33" className="cd-label">
            Máximo
          </text>

          <line x1="80" y1="54" x2="94" y2="54" className="cd-guide" />
          <text x="98" y="57" className="cd-label cd-strong">
            Cierre
          </text>

          <line x1="80" y1="102" x2="94" y2="102" className="cd-guide" />
          <text x="98" y="105" className="cd-label cd-strong">
            Apertura
          </text>

          <line x1="64" y1="128" x2="94" y2="128" className="cd-guide" />
          <text x="98" y="131" className="cd-label">
            Mínimo
          </text>
        </g>

        {/* Separador sutil */}
        <line x1="164" y1="22" x2="164" y2="140" className="cd-divider" />

        {/* Bajista (Roja) */}
        <g>
          <text x="220" y="16" textAnchor="middle" className="cd-heading cd-bear">
            Vela roja (baja)
          </text>
          {/* Mecha */}
          <line x1="220" y1="30" x2="220" y2="128" className="cd-wick cd-bear-stroke" />
          {/* Cuerpo */}
          <rect x="204" y="52" width="32" height="52" rx="2" className="cd-body-bear" />

          {/* Guías derecha */}
          <line x1="220" y1="30" x2="250" y2="30" className="cd-guide" />
          <text x="254" y="33" className="cd-label">
            Máximo
          </text>

          <line x1="236" y1="54" x2="250" y2="54" className="cd-guide" />
          <text x="254" y="57" className="cd-label cd-strong">
            Apertura
          </text>

          <line x1="236" y1="102" x2="250" y2="102" className="cd-guide" />
          <text x="254" y="105" className="cd-label cd-strong">
            Cierre
          </text>

          <line x1="220" y1="128" x2="250" y2="128" className="cd-guide" />
          <text x="254" y="131" className="cd-label">
            Mínimo
          </text>
        </g>

        <text x="160" y="150" textAnchor="middle" className="cd-caption">
          Rectángulo: cuerpo (apertura a cierre) | Líneas: mechas (máximo y mínimo)
        </text>
      </svg>
    </figure>
  );
}
