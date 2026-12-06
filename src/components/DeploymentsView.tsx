import React from 'react';
import { ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import type { CloudRunDeployment } from '../types/project.ts';

interface DeploymentsViewProps {
  deployments: CloudRunDeployment[];
  isLoading: boolean;
  onRefresh: () => void;
  onDelete: (slug: string) => void;
  onBackToStudio: () => void;
}

export const DeploymentsView: React.FC<DeploymentsViewProps> = ({
  deployments,
  isLoading,
  onRefresh,
  onDelete,
  onBackToStudio,
}) => {
  return (
    <div className="flex-1 overflow-y-auto bg-white dark:bg-[#0B0F17] p-6 lg:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Publicações & Domínios .ai.studio
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Snapshots ativos hospedados neste runtime Cloud Run e seus respectivos mapeamentos de domínio.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Atualizar Lista</span>
          </button>
        </div>

        {deployments.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Nenhum app publicado ainda
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Abra ou gere um aplicativo no Estúdio e clique em Publicar no Cloud Run para disponibilizar sua URL ao vivo.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onBackToStudio}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors cursor-pointer"
              >
                Voltar ao Estúdio
              </button>
            </div>
          </div>
        ) : (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#101622] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Aplicativo</th>
                  <th className="py-3 px-4">Domínio .ai.studio</th>
                  <th className="py-3 px-4">Serviço / Região</th>
                  <th className="py-3 px-4">Publicado em</th>
                  <th className="py-3 px-4 text-right">Acesso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
                {deployments.map((dep) => (
                  <tr key={dep.slug} className="hover:bg-slate-50/80 dark:hover:bg-[#121826] transition-colors">
                    <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-slate-100">
                      {dep.appName}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-red-600 dark:text-red-400">
                      https://{dep.domain}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {dep.serviceName} · {dep.region}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {new Date(dep.publishedAt).toLocaleString('pt-BR')}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-2">
                        <a
                          href={dep.livePath}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-emerald-600 text-white hover:bg-emerald-500 transition-colors"
                        >
                          <span>Abrir App</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onDelete(dep.slug)}
                          title="Remover publicação"
                          className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
