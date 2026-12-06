import React, { useEffect, useState } from 'react';
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  Terminal,
  X,
} from 'lucide-react';
import type { CloudRunDeployment, RhinestoneProject } from '../types/project.ts';
import { sanitizeSlug } from '../utils/projectFiles.ts';
import { exportProjectAsZip } from '../utils/exportZip.ts';

interface CloudRunModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: RhinestoneProject | null;
  onPublished: (deployment: CloudRunDeployment) => void;
}

const REGIONS = [
  { id: 'southamerica-east1', label: 'southamerica-east1 (São Paulo)' },
  { id: 'us-central1', label: 'us-central1 (Iowa)' },
  { id: 'us-west2', label: 'us-west2 (Los Angeles)' },
  { id: 'europe-west1', label: 'europe-west1 (Bélgica)' },
];

export const CloudRunModal: React.FC<CloudRunModalProps> = ({
  isOpen,
  onClose,
  project,
  onPublished,
}) => {
  const [slugInput, setSlugInput] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [region, setRegion] = useState('southamerica-east1');
  const [gcpProjectId, setGcpProjectId] = useState('rhinestone-apps');
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishedResult, setPublishedResult] = useState<CloudRunDeployment | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    if (project && isOpen) {
      const initialSlug = sanitizeSlug(project.publishedSlug || project.slug);
      setSlugInput(initialSlug);
      setServiceName(`rhinestone-${initialSlug}`);
      setPublishError(null);
    }
  }, [project, isOpen]);

  if (!isOpen || !project) return null;

  const cleanSlug = sanitizeSlug(slugInput || project.slug);
  const targetDomain = `${cleanSlug}.ai.studio`;
  const effectiveService = serviceName.trim() || `rhinestone-${cleanSlug}`;

  const gcloudCommand = `# 1. Build e deploy no Cloud Run via Cloud Build
gcloud builds submit --project=${gcpProjectId.trim() || 'SEU_PROJETO_GCP'} \\
  --config=cloudbuild.yaml \\
  --substitutions=_SERVICE=${effectiveService},_REGION=${region},_DOMAIN=${targetDomain}

# 2. Ou execute diretamente com código-fonte local:
gcloud run deploy ${effectiveService} \\
  --source . \\
  --project=${gcpProjectId.trim() || 'SEU_PROJETO_GCP'} \\
  --region=${region} \\
  --allow-unauthenticated \\
  --port=8080

# 3. Vincular domínio customizado .ai.studio:
gcloud beta run domain-mappings create \\
  --service=${effectiveService} \\
  --domain=${targetDomain} \\
  --region=${region}`;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsPublishing(true);
    setPublishError(null);
    try {
      const res = await fetch('/api/deployments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: cleanSlug,
          appName: project.appName,
          htmlTitle: project.htmlTitle,
          appTsx: project.appTsx,
          indexCss: project.indexCss,
          region,
          gcpProjectId: gcpProjectId.trim() || 'rhinestone-apps',
          serviceName: effectiveService,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao publicar snapshot.');
      }
      setPublishedResult(data.deployment);
      onPublished(data.deployment);
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsPublishing(false);
    }
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(gcloudCommand);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleDownloadCloudRunZip = async () => {
    await exportProjectAsZip({
      appName: project.appName,
      slug: cleanSlug,
      htmlTitle: project.htmlTitle,
      appTsx: project.appTsx,
      indexCss: project.indexCss,
      gcpProjectId: gcpProjectId.trim() || 'rhinestone-apps',
      region,
      serviceName: effectiveService,
    });
  };

  const liveUrl =
    typeof window !== 'undefined' && publishedResult
      ? `${window.location.origin}${publishedResult.livePath}`
      : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloudrun-modal-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1420] text-slate-900 dark:text-slate-100 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 id="cloudrun-modal-title" className="font-display text-lg font-semibold">
              Publicar no Cloud Run (.ai.studio)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Publique um snapshot ao vivo neste servidor e gere o pacote de deploy Cloud Run.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Fechar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          <form onSubmit={handlePublish} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Subdomínio alvo (.ai.studio)
                </label>
                <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141B29] overflow-hidden focus-within:ring-2 focus-within:ring-red-500">
                  <input
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value)}
                    placeholder="meu-app"
                    className="flex-1 min-w-0 px-3 py-2 text-sm font-mono bg-transparent focus:outline-none"
                  />
                  <span className="px-3 py-2 text-xs font-mono text-slate-500 dark:text-slate-400 border-l border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#192234] shrink-0">
                    .ai.studio
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Serviço Cloud Run
                </label>
                <input
                  type="text"
                  value={serviceName}
                  onChange={(e) => setServiceName(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141B29] focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  Região Google Cloud
                </label>
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141B29] focus:outline-none focus:ring-2 focus:ring-red-500"
                >
                  {REGIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                  ID do Projeto GCP
                </label>
                <input
                  type="text"
                  value={gcpProjectId}
                  onChange={(e) => setGcpProjectId(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#141B29] focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>
            </div>

            {publishError && (
              <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
                {publishError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                onClick={handleDownloadCloudRunZip}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Baixar Pacote Cloud Run (.zip)</span>
              </button>

              <button
                type="submit"
                disabled={isPublishing}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-500 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {isPublishing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Publicando...</span>
                  </>
                ) : (
                  <>
                    <CloudUpload className="w-4 h-4" />
                    <span>Publicar Snapshot Ativo</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {publishedResult && (
            <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/25 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Snapshot publicado e ativo neste servidor Cloud Run
                </span>
                <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {new Date(publishedResult.publishedAt).toLocaleTimeString('pt-BR')}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-1 min-w-0">
                  <p className="text-slate-600 dark:text-slate-300">
                    URL ao vivo:{' '}
                    <a
                      href={publishedResult.livePath}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-red-600 dark:text-red-400 hover:underline break-all"
                    >
                      {liveUrl}
                    </a>
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Mapeamento de domínio alvo:{' '}
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      https://{publishedResult.domain}
                    </span>
                  </p>
                </div>
                <a
                  href={publishedResult.livePath}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Abrir App</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          {/* CLI Pipeline */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Terminal className="w-4 h-4 text-slate-400" />
                <span>Pipeline gcloud (Container + Domínio {targetDomain})</span>
              </div>
              <button
                type="button"
                onClick={handleCopyCommand}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {copiedCmd ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar comandos</span>
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-200 font-mono text-[11px] leading-relaxed overflow-x-auto">
              {gcloudCommand}
            </pre>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Após criar o mapeamento de domínio no Cloud Run, aponte o registro CNAME de <span className="font-mono">{cleanSlug}.ai.studio</span> para <span className="font-mono">ghs.googlehosted.com</span> no provedor DNS da zona <span className="font-mono">ai.studio</span>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
