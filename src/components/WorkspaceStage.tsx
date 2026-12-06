import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Code2,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  Loader2,
  Monitor,
  Play,
  RefreshCw,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { STARTER_PROMPTS } from '../data/starters.ts';
import type { GeneratedFile, RhinestoneProject } from '../types/project.ts';
import { buildProjectFiles } from '../utils/projectFiles.ts';

type StageMode = 'preview' | 'code' | 'split';
type ViewportSize = 'desktop' | 'tablet' | 'mobile';

interface WorkspaceStageProps {
  project: RhinestoneProject | null;
  isGenerating: boolean;
  isCompiling: boolean;
  compileError: string | null;
  streamingFilePath: string | null;
  streamingFilesContent: Record<string, string>;
  streamingPhase: string | null;
  streamingMeta: { appName?: string; slug?: string; htmlTitle?: string } | null;
  requestedFile: { path: string; seq: number } | null;
  onSelectStarter: (prompt: string) => void;
  onLoadSample: () => void;
  onUpdateCode: (appTsx: string, indexCss: string) => void;
  onRecompile: () => void;
  onExportZip: () => void;
  onFixWithAi: (errorText: string) => void;
  onOpenDeploy: () => void;
}

export const WorkspaceStage: React.FC<WorkspaceStageProps> = ({
  project,
  isGenerating,
  isCompiling,
  compileError,
  streamingFilePath,
  streamingFilesContent,
  streamingPhase,
  streamingMeta,
  requestedFile,
  onSelectStarter,
  onLoadSample,
  onUpdateCode,
  onRecompile,
  onExportZip,
  onFixWithAi,
  onOpenDeploy,
}) => {
  const [stageMode, setStageMode] = useState<StageMode>('preview');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [activeFilePath, setActiveFilePath] = useState<string>('src/App.tsx');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [iframeKey, setIframeKey] = useState(0);
  const editorTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setRuntimeError(null);
  }, [project?.previewHtml]);

  // Switch to split/code view and focus file as AI starts editing it
  useEffect(() => {
    if (streamingFilePath) {
      setActiveFilePath(streamingFilePath);
      setStageMode((prev) => {
        if (prev === 'code') return 'code';
        if (typeof window !== 'undefined' && window.innerWidth < 768) return 'code';
        return 'split';
      });
    }
  }, [streamingFilePath]);

  // Jump to file when user clicks a file chip in PromptSidebar
  useEffect(() => {
    if (requestedFile) {
      setActiveFilePath(requestedFile.path);
      setStageMode((prev) => {
        if (prev === 'code' || prev === 'split') return prev;
        if (typeof window !== 'undefined' && window.innerWidth < 768) return 'code';
        return 'split';
      });
    }
  }, [requestedFile]);

  // Auto-scroll editor while AI streams code into the active file
  useEffect(() => {
    if (isGenerating && streamingFilePath && activeFilePath === streamingFilePath && editorTextareaRef.current) {
      const el = editorTextareaRef.current;
      el.scrollTop = el.scrollHeight;
    }
  }, [isGenerating, streamingFilePath, activeFilePath, streamingFilesContent]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === 'rhinestone-preview-error') {
        setRuntimeError(String(event.data.message || 'Erro de execução no preview.'));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const displayAppName = (isGenerating && streamingMeta?.appName) || project?.appName || 'Novo App';
  const displaySlug = (isGenerating && streamingMeta?.slug) || project?.slug || 'novo-app';
  const displayHtmlTitle = (isGenerating && streamingMeta?.htmlTitle) || project?.htmlTitle || displayAppName;
  const displayAppTsx =
    isGenerating && 'src/App.tsx' in streamingFilesContent
      ? streamingFilesContent['src/App.tsx']
      : project?.appTsx || '';
  const displayIndexCss =
    isGenerating && 'src/index.css' in streamingFilesContent
      ? streamingFilesContent['src/index.css']
      : project?.indexCss || '@import "tailwindcss";';

  const hasActiveStage = Boolean(project) || isGenerating;

  const files: GeneratedFile[] = useMemo(() => {
    if (!hasActiveStage) return [];
    return buildProjectFiles({
      appName: displayAppName,
      slug: displaySlug,
      htmlTitle: displayHtmlTitle,
      appTsx: displayAppTsx,
      indexCss: displayIndexCss,
    });
  }, [hasActiveStage, displayAppName, displaySlug, displayHtmlTitle, displayAppTsx, displayIndexCss]);

  const activeFile = useMemo(() => {
    return files.find((f) => f.path === activeFilePath) || files[0] || null;
  }, [files, activeFilePath]);

  const resolvedPreviewHtml = useMemo(() => {
    if (!project?.previewHtml) return '';
    if (typeof window === 'undefined') return project.previewHtml;
    return project.previewHtml.replace(
      'src="/vendor/runtime.js"',
      `src="${window.location.origin}/vendor/runtime.js"`
    );
  }, [project?.previewHtml]);

  const handleCopyFile = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleCodeChange = (value: string) => {
    if (!project || !activeFile || isGenerating) return;
    if (activeFile.path === 'src/App.tsx') {
      onUpdateCode(value, project.indexCss);
    } else if (activeFile.path === 'src/index.css') {
      onUpdateCode(project.appTsx, value);
    }
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onRecompile();
    }
  };

  if (!hasActiveStage) {
    return (
      <div className="flex-1 min-w-0 overflow-y-auto bg-white dark:bg-[#0B0F17] flex items-center justify-center p-6 lg:p-12">
        <div className="w-full max-w-4xl space-y-10">
          <div className="space-y-4 max-w-2xl">
            <p className="text-xs font-medium text-red-600 dark:text-red-400">
              Construtor Full-Stack via Coarena.ai · Exportação & Cloud Run
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-50 leading-tight text-balance">
              Gere web apps completos a partir de um prompt descritivo.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Crie interfaces funcionais em React e Tailwind CSS, acompanhe o pensamento e a edição dos arquivos em tempo real, baixe o pacote pronto com Dockerfile e publique no seu subdomínio <span className="font-mono text-slate-800 dark:text-slate-200">.ai.studio</span> via Cloud Run.
            </p>
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onLoadSample}
                disabled={isGenerating}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#121826] text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                Carregar exemplo FinFlow Brasil
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Modelos iniciais para começar com um clique
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {STARTER_PROMPTS.map((starter) => (
                <button
                  key={starter.id}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => onSelectStarter(starter.prompt)}
                  className="group text-left p-5 rounded-xl border border-slate-200 dark:border-slate-800/90 bg-slate-50/50 dark:bg-[#101622] hover:border-red-500/60 dark:hover:border-red-500/60 hover:bg-white dark:hover:bg-[#141C2B] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {starter.category}
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-red-500 transition-colors shrink-0" />
                  </div>
                  <h3 className="mt-1.5 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {starter.title}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {starter.prompt}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isEditableFile =
    !isGenerating && (activeFile?.path === 'src/App.tsx' || activeFile?.path === 'src/index.css');
  const activeError = compileError || runtimeError;

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-white dark:bg-[#0B0F17] min-h-0">
      {/* Workspace Toolbar */}
      <div className="h-12 shrink-0 border-b border-slate-200 dark:border-slate-800/90 px-4 flex items-center justify-between gap-4 overflow-x-auto">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            <span className="hidden sm:inline">Projetos</span>
            <span className="hidden sm:inline" aria-hidden="true">/</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[180px]">
              {displayAppName}
            </span>
          </div>

          {/* Segmented control: Preview / Código / Dividido */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#131926] border border-slate-200/70 dark:border-slate-800 shrink-0">
            <button
              type="button"
              onClick={() => setStageMode('preview')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                stageMode === 'preview'
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setStageMode('code')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                stageMode === 'code'
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Código</span>
            </button>
            <button
              type="button"
              onClick={() => setStageMode('split')}
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                stageMode === 'split'
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Dividido</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {stageMode !== 'code' && (
            <div className="hidden sm:flex items-center gap-0.5 p-1 rounded-lg bg-slate-100 dark:bg-[#131926] border border-slate-200/70 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                title="Visualização Desktop"
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewport === 'desktop'
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport('tablet')}
                title="Visualização Tablet"
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewport === 'tablet'
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Tablet className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                title="Visualização Mobile"
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  viewport === 'mobile'
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={!project}
            onClick={() => {
              setRuntimeError(null);
              setIframeKey((k) => k + 1);
            }}
            title="Recarregar preview"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 disabled:opacity-45 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!project || isGenerating}
            onClick={onExportZip}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121826] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar ZIP</span>
          </button>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        {/* Code Editor Pane */}
        {(stageMode === 'code' || stageMode === 'split') && (
          <div
            className={`flex min-h-0 border-slate-200 dark:border-slate-800/90 ${
              stageMode === 'split' ? 'w-full md:w-1/2 border-b md:border-b-0 md:border-r' : 'w-full'
            }`}
          >
            {/* File Tree */}
            <div className="w-44 sm:w-52 shrink-0 border-r border-slate-200 dark:border-slate-800/90 bg-slate-50/60 dark:bg-[#0D121B] overflow-y-auto py-3 px-2 space-y-0.5">
              <p className="px-2 pb-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Arquivos do Projeto
              </p>
              {files.map((file) => {
                const isSelected = activeFile?.path === file.path;
                const isStreamingThisFile = isGenerating && streamingFilePath === file.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setActiveFilePath(file.path)}
                    className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md text-xs font-mono text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-red-600/10 text-red-700 dark:text-red-400 font-medium'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {isStreamingThisFile ? (
                        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-red-500" />
                      ) : (
                        <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                      )}
                      <span className="truncate">{file.path}</span>
                    </span>
                    {isStreamingThisFile && (
                      <span className="font-sans text-[10px] text-red-600 dark:text-red-400 shrink-0">
                        editando
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Editor Surface */}
            <div className="flex-1 min-w-0 flex flex-col bg-white dark:bg-[#0B0F17]">
              <div className="h-10 shrink-0 px-3 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-slate-700 dark:text-slate-300 truncate flex items-center gap-2">
                  <span>{activeFile?.path}</span>
                  {isGenerating && streamingFilePath === activeFile?.path ? (
                    <span className="font-sans text-[11px] text-red-600 dark:text-red-400">
                      (escrevendo em tempo real...)
                    </span>
                  ) : (
                    !isEditableFile &&
                    !isGenerating && (
                      <span className="font-sans text-[11px] text-slate-400">
                        (gerado automaticamente)
                      </span>
                    )
                  )}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {isEditableFile && (
                    <button
                      type="button"
                      onClick={onRecompile}
                      disabled={isCompiling}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md bg-red-600 text-white hover:bg-red-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isCompiling ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                      <span>Aplicar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyFile}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    {copiedPath === activeFile?.path ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <textarea
                ref={editorTextareaRef}
                value={activeFile?.content || ''}
                readOnly={!isEditableFile}
                onChange={(e) => handleCodeChange(e.target.value)}
                onKeyDown={handleEditorKeyDown}
                spellCheck={false}
                className="flex-1 w-full p-4 font-mono text-xs leading-relaxed bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none resize-none overflow-auto"
              />
            </div>
          </div>
        )}

        {/* Preview Pane */}
        {(stageMode === 'preview' || stageMode === 'split') && (
          <div
            className={`flex flex-col min-h-0 bg-slate-100 dark:bg-[#080B11] ${
              stageMode === 'split' ? 'w-full md:w-1/2' : 'w-full'
            }`}
          >
            {/* Browser Bar */}
            <div className="h-10 shrink-0 px-3 border-b border-slate-200 dark:border-slate-800/90 bg-slate-50 dark:bg-[#0D121B] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="flex items-center gap-2 px-3 py-1 rounded-md bg-white dark:bg-[#151D2C] border border-slate-200 dark:border-slate-800 text-xs font-mono text-slate-600 dark:text-slate-300 truncate max-w-md w-full">
                  <span className="truncate">https://{displaySlug}.ai.studio</span>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0 text-xs">
                {project?.publishedSlug ? (
                  <a
                    href={`/p/${project.publishedSlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    <span>Abrir snapshot ativo</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled={!project || isGenerating}
                    onClick={onOpenDeploy}
                    className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline disabled:opacity-45 whitespace-nowrap cursor-pointer"
                  >
                    Subir no Cloud Run
                  </button>
                )}
              </div>
            </div>

            {activeError && (
              <div className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900/70 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-200">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span className="truncate">{activeError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onFixWithAi(activeError)}
                  disabled={isGenerating}
                  className="px-2.5 py-1 rounded-md bg-rose-600 text-white font-medium hover:bg-rose-500 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Corrigir com IA
                </button>
              </div>
            )}

            {/* Sandboxed Iframe Container */}
            <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-4 flex justify-center items-stretch relative">
              {(isGenerating || isCompiling) && (
                <div className="absolute inset-0 z-10 bg-white/80 dark:bg-[#0B0F17]/85 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2.5 p-6 text-center">
                  <Loader2 className="w-6 h-6 text-red-600 animate-spin" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    {isGenerating
                      ? streamingPhase || 'Construindo interface via Coarena.ai...'
                      : 'Compilando alterações...'}
                  </p>
                </div>
              )}

              <div
                className="h-full bg-white rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden transition-all duration-200"
                style={{
                  width:
                    viewport === 'desktop'
                      ? '100%'
                      : viewport === 'tablet'
                        ? '768px'
                        : '390px',
                  maxWidth: '100%',
                }}
              >
                {resolvedPreviewHtml ? (
                  <iframe
                    key={iframeKey}
                    title={`Preview de ${displayAppName}`}
                    sandbox="allow-scripts allow-forms allow-modals allow-popups"
                    srcDoc={resolvedPreviewHtml}
                    className="w-full h-full border-0 bg-white"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                    Aguardando compilação do preview...
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
