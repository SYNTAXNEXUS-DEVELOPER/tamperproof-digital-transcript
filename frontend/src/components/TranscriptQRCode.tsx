import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface TranscriptQRCodeProps {
  value: string;
  size?: number;
  label?: string;
}

export const TranscriptQRCode: React.FC<TranscriptQRCodeProps> = ({
  value,
  size = 84,
  label = 'Transcript Verification QR Code',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    const target = value?.trim() || `${window.location.origin}/verify`;
    QRCode.toDataURL(target, {
      width: Math.max(size * 3, 240),
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#23150b',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        aria-label={label}
        style={{
          width: size,
          height: size,
          borderRadius: 6,
          backgroundColor: '#f5efe6',
          border: '1px solid #d7c5ae',
        }}
      />
    );
  }

  return (
    <img
      src={dataUrl}
      alt={label}
      width={size}
      height={size}
      style={{
        display: 'block',
        width: size,
        height: size,
        borderRadius: 6,
        backgroundColor: '#ffffff',
        border: '1px solid #e5d5c3',
        padding: 3,
      }}
    />
  );
};
