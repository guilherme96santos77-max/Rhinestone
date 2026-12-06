import JSZip from 'jszip';
import { buildProjectFiles, sanitizeSlug } from './projectFiles.ts';

export async function exportProjectAsZip(params: {
  appName: string;
  slug: string;
  htmlTitle: string;
  appTsx: string;
  indexCss: string;
  gcpProjectId?: string;
  region?: string;
  serviceName?: string;
}) {
  const zip = new JSZip();
  const files = buildProjectFiles(params);
  const cleanSlug = sanitizeSlug(params.slug);

  for (const file of files) {
    zip.file(file.path, file.content);
  }

  zip.file(
    '.dockerignore',
    `node_modules
dist
.git
.env
`
  );

  zip.file(
    'README.md',
    `# ${params.appName}

Gerado no **Rhinestone Studio** e pronto para deploy no **Google Cloud Run** com domínio customizado \`${cleanSlug}.ai.studio\`.

## Executar localmente

\`\`\`bash
npm install
npm run dev
\`\`\`

## Subir no Google Cloud Run

\`\`\`bash
gcloud builds submit --config cloudbuild.yaml \\
  --substitutions=_SERVICE=rhinestone-${cleanSlug},_REGION=${params.region || 'us-central1'},_DOMAIN=${cleanSlug}.ai.studio
\`\`\`
`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${cleanSlug}-cloudrun.zip`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
