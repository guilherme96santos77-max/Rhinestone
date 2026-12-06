import React from 'react';
import { Download, FolderOpen, Plus, Trash2 } from 'lucide-react';
import type { RhinestoneProject } from '../types/project.ts';
import { exportProjectAsZip } from '../utils/exportZip.ts';

interface ProjectsViewProps {
  projects: RhinestoneProject[];
  activeProjectId: string | null;
  onOpenProject: (project: RhinestoneProject) => void;
  onDeleteProject: (id: string) => void;
  onCreateNew: () => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  activeProjectId,
  onOpenProject,
  onDeleteProject,
  onCreateNew,
}) => {
  return (
    <div className="flex-1 overflow-y-auto bg-white dark:bg-[#0B0F17] p-6 lg:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
              Projetos Salvos
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Histórico local dos web apps gerados nesta estação de trabalho.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Web App</span>
          </button>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Nenhum projeto salvo ainda
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Gere seu primeiro web app no Estúdio usando um prompt descritivo ou carregue um modelo inicial.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onCreateNew}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-500 transition-colors cursor-pointer"
              >
                Ir para o Estúdio
              </button>
            </div>
          </div>
        ) : (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#101622] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Aplicativo</th>
                  <th className="py-3 px-4">Domínio Alvo</th>
                  <th className="py-3 px-4">Interações</th>
                  <th className="py-3 px-4">Atualizado em</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80 text-sm">
                {projects.map((proj) => {
                  const isCurrent = proj.id === activeProjectId;
                  return (
                    <tr
                      key={proj.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-[#121826] transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {proj.appName}
                          {isCurrent && (
                            <span className="ml-2 text-xs font-normal text-red-600 dark:text-red-400">
                              · Aberto
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {proj.summary}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {proj.slug}.ai.studio
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {Math.max(1, Math.floor(proj.history.length / 2))} versões
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {new Date(proj.updatedAt).toLocaleString('pt-BR')}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenProject(proj)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            <span>Abrir</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              exportProjectAsZip({
                                appName: proj.appName,
                                slug: proj.slug,
                                htmlTitle: proj.htmlTitle,
                                appTsx: proj.appTsx,
                                indexCss: proj.indexCss,
                              })
                            }
                            title="Exportar ZIP"
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteProject(proj.id)}
                            title="Remover projeto"
                            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
