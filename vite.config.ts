import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': import.meta.dirname,
      },
    },
    worker: {
      format: 'es' as const,
    },
    build: {
      target: 'es2022',
      // MapLibre is ~800 kB minified but only ever loaded on the map route.
      chunkSizeWarningLimit: 1100,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              },
              {
                // Separate, long-cached chunk: app deploys don't invalidate the map engine.
                name: 'vendor-maplibre',
                // Not the `?url` worker import: that tiny string module must not drag this 1 MB
                // chunk in as a STATIC dependency of the map page (MapLibre is loaded lazily).
                test: /node_modules[\\/]maplibre-gl[\\/](?!.*worker)/,
              },
              {
                name: 'vendor-motion',
                test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/,
              },
              {
                // Baked OSM boundaries + stations/hospitals and the curated UB tables: change only
                // when data is rebuilt, so keep them out of the app-code entry chunk (long-cached).
                name: 'data-ub',
                test: /src[\\/]data[\\/](geo[\\/](index\.ts|ubDistricts\.json|ubPois\.json)|ubGeoData\.ts|districtCenters\.ts)/,
              },
            ],
          },
        },
      },
    },
    server: {
      // Set DISABLE_HMR=true to turn off HMR and file watching (e.g. in hosted editors).
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
