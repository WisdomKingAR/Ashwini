import React from 'react';
import { WebView } from 'react-native-webview';

type Props = { html: string; height: number; onMessage: (m: string) => void };

export function StreetMapFrame({ html, height, onMessage }: Props) {
  return (
    <WebView
      // OSM tile servers require a referer, which an inline page only has with a base URL.
      source={{ html, baseUrl: 'https://ashwini-api.onrender.com/' }}
      originWhitelist={['*']}
      nestedScrollEnabled
      style={{ height, backgroundColor: 'transparent' }}
      onMessage={(e) => onMessage(e.nativeEvent.data)}
      onError={() => onMessage('map-failed')}
      // Only the map page itself loads here. Attribution and other links are ignored.
      onShouldStartLoadWithRequest={(r) => r.url.startsWith('about:') || r.url.startsWith('https://ashwini-api.onrender.com')}
    />
  );
}
