import React, { useMemo } from 'react';
import QRCode from 'qrcode';

interface TranscriptQRCodeProps {
  value: string;
  size?: number;
  label?: string;
}

function isFinderModule(row: number, col: number, count: number): boolean {
  const inTopLeft = row < 7 && col < 7;
  const inTopRight = row < 7 && col >= count - 7;
  const inBottomLeft = row >= count - 7 && col < 7;
  return inTopLeft || inTopRight || inBottomLeft;
}

export const TranscriptQRCode: React.FC<TranscriptQRCodeProps> = ({
  value,
  size = 84,
  label = 'Transcript Verification QR Code',
}) => {
  const matrix = useMemo(() => {
    const target = value?.trim() || `${window.location.origin}/verify`;
    try {
      const qr = QRCode.create(target, { errorCorrectionLevel: 'H' });
      return {
        count: qr.modules.size,
        data: qr.modules.data,
      };
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) {
    return (
      <div
        aria-label={label}
        style={{
          width: size,
          height: size,
          borderRadius: 10,
          backgroundColor: '#f5efe6',
          border: '1px solid #d7c5ae',
        }}
      />
    );
  }

  const { count, data } = matrix;
  const quiet = 2;
  const viewSize = count + quiet * 2;
  const center = viewSize / 2;
  const emblemRadius = count * 0.135;
  const haloRadius = emblemRadius + 0.85;

  const dots: Array<{ cx: number; cy: number }> = [];
  for (let r = 0; r < count; r += 1) {
    for (let c = 0; c < count; c += 1) {
      if (isFinderModule(r, c, count)) continue;
      const cx = quiet + c + 0.5;
      const cy = quiet + r + 0.5;
      // Clear modules behind the center emblem halo (safe under H 30% ECC)
      if (Math.hypot(cx - center, cy - center) <= haloRadius + 0.35) continue;
      if (data[r * count + c]) {
        dots.push({ cx, cy });
      }
    }
  }

  const eyeOrigins = [
    { x: quiet, y: quiet },
    { x: quiet + count - 7, y: quiet },
    { x: quiet, y: quiet + count - 7 },
  ];

  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      width={size}
      height={size}
      style={{
        display: 'block',
        width: size,
        height: size,
        borderRadius: 10,
        backgroundColor: '#ffffff',
        border: '1px solid #e5d5c3',
        boxShadow: '0 2px 8px rgba(45, 27, 16, 0.06)',
        flexShrink: 0,
      }}
    >
      <rect x={0} y={0} width={viewSize} height={viewSize} rx={2} fill="#ffffff" />

      {/* Rounded Finder Eyes */}
      {eyeOrigins.map((eye, idx) => (
        <g key={idx}>
          <rect
            x={eye.x + 0.5}
            y={eye.y + 0.5}
            width={6}
            height={6}
            rx={1.55}
            fill="none"
            stroke="#1f140d"
            strokeWidth={1}
          />
          <circle cx={eye.x + 3.5} cy={eye.y + 3.5} r={1.55} fill="#1f140d" />
        </g>
      ))}

      {/* Circular Data Dots */}
      {dots.map((d, idx) => (
        <circle key={idx} cx={d.cx} cy={d.cy} r={0.41} fill="#1f140d" />
      ))}

      {/* Center Institutional Seal Emblem */}
      <circle cx={center} cy={center} r={haloRadius} fill="#ffffff" />
      <circle cx={center} cy={center} r={emblemRadius} fill="#3b210e" />
      <circle
        cx={center}
        cy={center}
        r={emblemRadius * 0.82}
        fill="none"
        stroke="#d7b17c"
        strokeWidth={0.28}
      />
      <path
        d={`M ${center - emblemRadius * 0.36} ${center + emblemRadius * 0.04} L ${center - emblemRadius * 0.08} ${center + emblemRadius * 0.3} L ${center + emblemRadius * 0.38} ${center - emblemRadius * 0.24}`}
        fill="none"
        stroke="#ffffff"
        strokeWidth={emblemRadius * 0.24}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
