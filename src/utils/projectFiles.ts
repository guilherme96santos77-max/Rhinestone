import type { GeneratedFile } from '../types/project.ts';

export function sanitizeSlug(input: string): string {
  const normalized = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return normalized || 'meu-app';
}

export function buildProjectFiles(params: {
  appName: string;
  slug: string;
  htmlTitle: string;
  appTsx: string;
  indexCss: string;
  gcpProjectId?: string;
  region?: string;
  serviceName?: string;
}): GeneratedFile[] {
  const cleanSlug = sanitizeSlug(params.slug);
  const serviceName = params.serviceName || `rhinestone-${cleanSlug}`;
  const region = params.region || 'us-central1';
  const gcpProjectId = params.gcpProjectId || 'seu-projeto-gcp';
  const domain = `${cleanSlug}.ai.studio`;

  const indexHtml = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${params.htmlTitle || params.appName}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Outfit:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

  const mainTsx = `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
`;

  const packageJson = JSON.stringify(
    {
      name: cleanSlug,
      private: true,
      version: '1.0.0',
      type: 'module',
      scripts: {
        dev: 'vite --port=8080 --host=0.0.0.0',
        build: 'vite build',
        start: 'node server.ts',
        lint: 'tsc --noEmit',
      },
      dependencies: {
        express: '^4.21.2',
        'lucide-react': '^0.546.0',
        react: '^19.0.1',
        'react-dom': '^19.0.1',
      },
      devDependencies: {
        '@tailwindcss/vite': '^4.3.3',
        '@types/express': '^4.17.21',
        '@types/node': '^22.14.0',
        '@types/react': '^19.3.0',
        '@types/react-dom': '^19.3.0',
        '@vitejs/plugin-react': '^6.1.1',
        tailwindcss: '^4.3.3',
        typescript: '^5.8.2',
        vite: '^6.3.5',
      },
    },
    null,
    2
  );

  const serverTs = `import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const port = Number(process.env.PORT || 8080);

app.use(express.static(path.join(__dirname, 'dist')));

app.get('/healthz', (_req, res) => {
  res.json({ ok: true, service: '${serviceName}' });
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(port, '0.0.0.0', () => {
  console.log(\`${params.appName} rodando em http://0.0.0.0:\${port}\`);
});
`;

  const dockerfile = `FROM node:22-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
EXPOSE 8080
CMD ["node", "server.ts"]
`;

  const cloudbuildYaml = `# Pipeline Cloud Build -> Cloud Run (${domain})
substitutions:
  _SERVICE: ${serviceName}
  _REGION: ${region}
  _DOMAIN: ${domain}

steps:
  - name: 'gcr.io/cloud-builders/docker'
    args:
      - 'build'
      - '-t'
      - 'gcr.io/${gcpProjectId}/\${_SERVICE}:\$SHORT_SHA'
      - '.'

  - name: 'gcr.io/cloud-builders/docker'
    args:
      - 'push'
      - 'gcr.io/${gcpProjectId}/\${_SERVICE}:\$SHORT_SHA'

  - name: 'gcr.io/google.com/cloudsdktool/cloud-sdk'
    entrypoint: gcloud
    args:
      - 'run'
      - 'deploy'
      - '\${_SERVICE}'
      - '--image'
      - 'gcr.io/${gcpProjectId}/\${_SERVICE}:\$SHORT_SHA'
      - '--region'
      - '\${_REGION}'
      - '--platform'
      - 'managed'
      - '--allow-unauthenticated'
      - '--port'
      - '8080'

  - name: 'gcr.io/google.com/cloudsdktool/cloud-sdk'
    entrypoint: gcloud
    args:
      - 'beta'
      - 'run'
      - 'domain-mappings'
      - 'create'
      - '--service'
      - '\${_SERVICE}'
      - '--domain'
      - '\${_DOMAIN}'
      - '--region'
      - '\${_REGION}'

images:
  - 'gcr.io/${gcpProjectId}/\${_SERVICE}:\$SHORT_SHA'
`;

  return [
    { path: 'src/App.tsx', content: params.appTsx, language: 'tsx' },
    { path: 'src/index.css', content: params.indexCss, language: 'css' },
    { path: 'src/main.tsx', content: mainTsx, language: 'tsx' },
    { path: 'index.html', content: indexHtml, language: 'html' },
    { path: 'package.json', content: packageJson, language: 'json' },
    { path: 'server.ts', content: serverTs, language: 'ts' },
    { path: 'Dockerfile', content: dockerfile, language: 'dockerfile' },
    { path: 'cloudbuild.yaml', content: cloudbuildYaml, language: 'yaml' },
  ];
}
