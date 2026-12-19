import React, { useEffect, useRef } from 'react';

type Props = { html: string; height: number; onMessage: (m: string) => void };

export function StreetMapFrame({ html, height, onMessage }: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.source === ref.current?.contentWindow && typeof e.data === 'string') onMessage(e.data);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, [onMessage]);
  return <iframe ref={ref} title="Street map" srcDoc={html} style={{ border: 0, width: '100%', height }} />;
}
