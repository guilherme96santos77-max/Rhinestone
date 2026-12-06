import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudRunModal } from './components/CloudRunModal.tsx';
import { DeploymentsView } from './components/DeploymentsView.tsx';
import { DocsView } from './components/DocsView.tsx';
import { ProjectsView } from './components/ProjectsView.tsx';
import { PromptSidebar } from './components/PromptSidebar.tsx';
import { TopBar, type MainTab } from './components/TopBar.tsx';
import { WorkspaceStage } from './components/WorkspaceStage.tsx';
import { SAMPLE_LOCAL_APP } from './data/starters.ts';
import type {
  ChatTurn,
  CloudRunDeployment,
  CoarenaModel,
  EditedFileLog,
  RhinestoneProject,
} from './types/project.ts';
import { exportProjectAsZip } from './utils/exportZip.ts';

const STORAGE_PROJECTS_KEY = 'rhinestone.projects.v1';
const STORAGE_ACTIVE_ID_KEY = 'rhinestone.activeProjectId.v1';
const STORAGE_THEME_KEY = 'rhinestone.theme.v1';

function formatTimeNow(): string {
  return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const saved = window.localStorage.getItem(STORAGE_THEME_KEY);
    return saved === 'light' ? 'light' : 'dark';
  });

  const [activeTab, setActiveTab] = useState<MainTab>('studio');
  const [projects, setProjects] = useState<RhinestoneProject[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(STORAGE_PROJECTS_KEY);
      return raw ? (JSON.parse(raw) as RhinestoneProject[]) : [];
    } catch {
      return [];
    }
  });
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(STORAGE_ACTIVE_ID_KEY);
  });

  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isCompiling, setIsCompiling] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [compileError, setCompileError] = useState<string | null>(null);

  // Live streaming states (Thinking + File Edits)
  const [streamingThought, setStreamingThought] = useState('');
  const [streamingPhase, setStreamingPhase] = useState<string | null>(null);
  const [streamingFiles, setStreamingFiles] = useState<EditedFileLog[]>([]);
  const [streamingFilePath, setStreamingFilePath] = useState<string | null>(null);
  const [streamingFilesContent, setStreamingFilesContent] = useState<Record<string, string>>({});
  const [streamingMeta, setStreamingMeta] = useState<{
    appName?: string;
    slug?: string;
    htmlTitle?: string;
  } | null>(null);
  const [thoughtSeconds, setThoughtSeconds] = useState(0);
  const [requestedFile, setRequestedFile] = useState<{ path: string; seq: number } | null>(null);
  const streamStartRef = useRef<number>(0);

  const [deployments, setDeployments] = useState<CloudRunDeployment[]>([]);
  const [isLoadingDeployments, setIsLoadingDeployments] = useState(false);
  const [deployModalOpen, setDeployModalOpen] = useState(false);
  const [models, setModels] = useState<CoarenaModel[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('gpt-6-2-astra');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem(STORAGE_THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(projects));
    } catch {
      // Ignore storage quota errors
    }
  }, [projects]);

  useEffect(() => {
    if (activeProjectId) {
      window.localStorage.setItem(STORAGE_ACTIVE_ID_KEY, activeProjectId);
    } else {
      window.localStorage.removeItem(STORAGE_ACTIVE_ID_KEY);
    }
  }, [activeProjectId]);

  useEffect(() => {
    if (!isGenerating) return;
    const timer = window.setInterval(() => {
      setThoughtSeconds(Math.max(1, Math.floor((Date.now() - streamStartRef.current) / 1000)));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  const fetchDeployments = useCallback(async () => {
    setIsLoadingDeployments(true);
    try {
      const res = await fetch('/api/deployments');
      if (res.ok) {
        const data = (await res.json()) as { deployments: CloudRunDeployment[] };
        setDeployments(data.deployments || []);
      }
    } catch {
      // Ignore network errors during initial fetch
    } finally {
      setIsLoadingDeployments(false);
    }
  }, []);

  useEffect(() => {
    fetchDeployments();
    fetch('/api/models')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { models?: CoarenaModel[]; defaultModel?: string } | null) => {
        if (data?.models?.length) {
          setModels(data.models);
        }
        if (data?.defaultModel) {
          setSelectedModel(data.defaultModel);
        }
      })
      .catch(() => {
        // Keep fallback default model
      });
  }, [fetchDeployments]);

  const upsertProject = useCallback((proj: RhinestoneProject) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === proj.id);
      if (exists) {
        return prev.map((p) => (p.id === proj.id ? proj : p));
      }
      return [proj, ...prev];
    });
    setActiveProjectId(proj.id);
  }, []);

  const handleGenerate = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? prompt).trim();
    if (!text || isGenerating) return;

    setGenerateError(null);
    setCompileError(null);
    setIsGenerating(true);
    setStreamingThought('');
    setStreamingPhase('Iniciando...');
    setStreamingFiles([]);
    setStreamingFilePath(null);
    setStreamingFilesContent(
      activeProject
        ? { 'src/App.tsx': activeProject.appTsx, 'src/index.css': activeProject.indexCss }
        : {}
    );
    setStreamingMeta(
      activeProject
        ? {
            appName: activeProject.appName,
            slug: activeProject.slug,
            htmlTitle: activeProject.htmlTitle,
          }
        : null
    );
    streamStartRef.current = Date.now();
    setThoughtSeconds(0);
    setActiveTab('studio');

    const userTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: formatTimeNow(),
    };

    const existingProject = activeProject;
    if (!overridePrompt) {
      setPrompt('');
    }

    let localThought = '';
    const localFileLogs: EditedFileLog[] = [];

    try {
      const res = await fetch('/api/generate-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: text,
          model: selectedModel,
          currentAppTsx: existingProject?.appTsx,
          currentIndexCss: existingProject?.indexCss,
          appName: existingProject?.appName,
          slug: existingProject?.slug,
          history: existingProject?.history || [],
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !res.body || !contentType.includes('text/event-stream')) {
        const errPayload = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(errPayload.error || 'Erro ao iniciar geração em streaming.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let sseBuffer = '';
      let finalDonePayload: {
        appName: string;
        slug: string;
        htmlTitle: string;
        summary: string;
        appTsx: string;
        indexCss: string;
        previewHtml: string;
        thought?: string;
      } | null = null;

      const handleSseEvent = (eventName: string, rawData: string) => {
        if (!rawData) return;
        const parsed = JSON.parse(rawData);

        if (eventName === 'status') {
          setStreamingPhase(parsed.message || null);
        } else if (eventName === 'thought') {
          const delta = String(parsed.delta || '');
          localThought += delta;
          setStreamingThought(localThought);
        } else if (eventName === 'meta') {
          setStreamingMeta(parsed);
        } else if (eventName === 'file_start') {
          const filePath = String(parsed.path || '');
          if (filePath) {
            setStreamingFilePath(filePath);
            setStreamingFilesContent((prev) => ({ ...prev, [filePath]: '' }));
            const existingIdx = localFileLogs.findIndex((f) => f.path === filePath);
            if (existingIdx === -1) {
              localFileLogs.push({ path: filePath, status: 'editing' });
            } else {
              localFileLogs[existingIdx] = { path: filePath, status: 'editing' };
            }
            setStreamingFiles([...localFileLogs]);
          }
        } else if (eventName === 'file_delta') {
          const filePath = String(parsed.path || '');
          const delta = String(parsed.delta || '');
          if (filePath) {
            setStreamingFilesContent((prev) => ({
              ...prev,
              [filePath]: parsed.replace ? delta : (prev[filePath] || '') + delta,
            }));
          }
        } else if (eventName === 'file_end') {
          const filePath = String(parsed.path || '');
          if (filePath) {
            const idx = localFileLogs.findIndex((f) => f.path === filePath);
            if (idx !== -1) {
              localFileLogs[idx] = { path: filePath, status: 'done' };
              setStreamingFiles([...localFileLogs]);
            }
            setStreamingFilePath((curr) => (curr === filePath ? null : curr));
          }
        } else if (eventName === 'error') {
          throw new Error(parsed.error || 'Erro durante a geração.');
        } else if (eventName === 'done') {
          finalDonePayload = parsed;
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseBuffer += decoder.decode(value, { stream: true });

        const blocks = sseBuffer.split(/\r?\n\r?\n/);
        sseBuffer = blocks.pop() || '';

        for (const block of blocks) {
          let eventName = 'message';
          const dataLines: string[] = [];
          for (const line of block.split(/\r?\n/)) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trim());
            }
          }
          if (dataLines.length > 0) {
            handleSseEvent(eventName, dataLines.join('\n'));
          }
        }
      }

      if (!finalDonePayload) {
        throw new Error('A conexão encerrou antes de concluir a compilação do aplicativo.');
      }

      const elapsedMs = Date.now() - streamStartRef.current;
      const doneData = finalDonePayload as {
        appName: string;
        slug: string;
        htmlTitle: string;
        summary: string;
        appTsx: string;
        indexCss: string;
        previewHtml: string;
        thought?: string;
      };

      const finalLogs: EditedFileLog[] =
        localFileLogs.length > 0
          ? localFileLogs.map((f) => ({ path: f.path, status: 'done' }))
          : [
              { path: 'src/index.css', status: 'done' },
              { path: 'src/App.tsx', status: 'done' },
            ];

      const assistantTurn: ChatTurn = {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        text: doneData.summary || 'Interface gerada e compilada com sucesso.',
        timestamp: formatTimeNow(),
        thought: (doneData.thought || localThought).trim() || undefined,
        thoughtDurationMs: elapsedMs,
        editedFiles: finalLogs,
      };

      const nextProject: RhinestoneProject = {
        id: existingProject?.id || `proj-${Date.now()}`,
        appName: doneData.appName,
        slug: doneData.slug,
        htmlTitle: doneData.htmlTitle,
        summary: doneData.summary,
        appTsx: doneData.appTsx,
        indexCss: doneData.indexCss,
        previewHtml: doneData.previewHtml,
        history: [...(existingProject?.history || []), userTurn, assistantTurn],
        updatedAt: new Date().toISOString(),
        publishedSlug: existingProject?.publishedSlug,
      };

      upsertProject(nextProject);
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsGenerating(false);
      setStreamingFilePath(null);
      setStreamingPhase(null);
    }
  };

  const handleLoadSample = async () => {
    setIsCompiling(true);
    setCompileError(null);
    setGenerateError(null);
    try {
      const res = await fetch('/api/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appTsx: SAMPLE_LOCAL_APP.appTsx,
          indexCss: SAMPLE_LOCAL_APP.indexCss,
          htmlTitle: SAMPLE_LOCAL_APP.htmlTitle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro ao compilar exemplo.');
      }

      const sampleProj: RhinestoneProject = {
        id: `proj-${Date.now()}`,
        appName: SAMPLE_LOCAL_APP.appName,
        slug: SAMPLE_LOCAL_APP.slug,
        htmlTitle: SAMPLE_LOCAL_APP.htmlTitle,
        summary: SAMPLE_LOCAL_APP.summary,
        appTsx: SAMPLE_LOCAL_APP.appTsx,
        indexCss: SAMPLE_LOCAL_APP.indexCss,
        previewHtml: data.previewHtml,
        history: [
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: SAMPLE_LOCAL_APP.summary,
            timestamp: formatTimeNow(),
            editedFiles: [
              { path: 'src/index.css', status: 'done' },
              { path: 'src/App.tsx', status: 'done' },
            ],
          },
        ],
        updatedAt: new Date().toISOString(),
      };

      upsertProject(sampleProj);
      setActiveTab('studio');
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCompiling(false);
    }
  };

  const handleUpdateCode = (appTsx: string, indexCss: string) => {
    if (!activeProject) return;
    upsertProject({
      ...activeProject,
      appTsx,
      indexCss,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRecompile = async () => {
    if (!activeProject || isCompiling) return;
    setIsCompiling(true);
    setCompileError(null);
    try {
      const res = await fetch('/api/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          appTsx: activeProject.appTsx,
          indexCss: activeProject.indexCss,
          htmlTitle: activeProject.htmlTitle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Erro de compilação.');
      }
      upsertProject({
        ...activeProject,
        previewHtml: data.previewHtml,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setCompileError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsCompiling(false);
    }
  };

  const handleDeleteDeployment = async (slug: string) => {
    try {
      await fetch(`/api/deployments/${encodeURIComponent(slug)}`, { method: 'DELETE' });
      setDeployments((prev) => prev.filter((d) => d.slug !== slug));
    } catch {
      // Ignore error
    }
  };

  const handlePublished = (deployment: CloudRunDeployment) => {
    if (activeProject) {
      upsertProject({
        ...activeProject,
        slug: deployment.slug,
        publishedSlug: deployment.slug,
        updatedAt: new Date().toISOString(),
      });
    }
    fetchDeployments();
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-white dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      <TopBar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab === 'deployments') {
            fetchDeployments();
          }
        }}
        onOpenDeploy={() => setDeployModalOpen(true)}
        canDeploy={Boolean(activeProject) && !isGenerating}
      />

      {/* Mobile navigation strip */}
      <div className="flex md:hidden items-center gap-4 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D121B] overflow-x-auto shrink-0">
        {(
          [
            { id: 'studio', label: 'Estúdio' },
            { id: 'projects', label: 'Projetos' },
            { id: 'deployments', label: 'Publicações' },
            { id: 'docs', label: 'Cloud Run' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === item.id
                ? 'text-red-600 dark:text-red-400 font-semibold'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {activeTab === 'studio' && (
        <main className="flex-1 min-h-0 flex flex-col lg:flex-row">
          <PromptSidebar
            prompt={prompt}
            onPromptChange={setPrompt}
            onSubmitPrompt={handleGenerate}
            isGenerating={isGenerating}
            hasProject={Boolean(activeProject)}
            history={activeProject?.history || []}
            errorMessage={generateError}
            onClearError={() => setGenerateError(null)}
            onNewProject={() => {
              setActiveProjectId(null);
              setPrompt('');
              setGenerateError(null);
              setCompileError(null);
            }}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            models={models}
            selectedModel={selectedModel}
            onSelectModel={setSelectedModel}
            streamingThought={streamingThought}
            streamingPhase={streamingPhase}
            streamingFiles={streamingFiles}
            thoughtSeconds={thoughtSeconds}
            onInspectFile={(filePath) =>
              setRequestedFile((prev) => ({ path: filePath, seq: (prev?.seq || 0) + 1 }))
            }
          />
          <WorkspaceStage
            project={activeProject}
            isGenerating={isGenerating}
            isCompiling={isCompiling}
            compileError={compileError}
            streamingFilePath={streamingFilePath}
            streamingFilesContent={streamingFilesContent}
            streamingPhase={streamingPhase}
            streamingMeta={streamingMeta}
            requestedFile={requestedFile}
            onSelectStarter={(starterPrompt) => {
              setPrompt(starterPrompt);
              handleGenerate(starterPrompt);
            }}
            onLoadSample={handleLoadSample}
            onUpdateCode={handleUpdateCode}
            onRecompile={handleRecompile}
            onExportZip={() => {
              if (!activeProject) return;
              exportProjectAsZip({
                appName: activeProject.appName,
                slug: activeProject.slug,
                htmlTitle: activeProject.htmlTitle,
                appTsx: activeProject.appTsx,
                indexCss: activeProject.indexCss,
              });
            }}
            onFixWithAi={(errorText) =>
              handleGenerate(`Corrija este erro de compilação/execução no código atual: ${errorText}`)
            }
            onOpenDeploy={() => setDeployModalOpen(true)}
          />
        </main>
      )}

      {activeTab === 'projects' && (
        <ProjectsView
          projects={projects}
          activeProjectId={activeProjectId}
          onOpenProject={(proj) => {
            setActiveProjectId(proj.id);
            setActiveTab('studio');
          }}
          onDeleteProject={(id) => {
            setProjects((prev) => prev.filter((p) => p.id !== id));
            if (activeProjectId === id) {
              setActiveProjectId(null);
            }
          }}
          onCreateNew={() => {
            setActiveProjectId(null);
            setActiveTab('studio');
          }}
        />
      )}

      {activeTab === 'deployments' && (
        <DeploymentsView
          deployments={deployments}
          isLoading={isLoadingDeployments}
          onRefresh={fetchDeployments}
          onDelete={handleDeleteDeployment}
          onBackToStudio={() => setActiveTab('studio')}
        />
      )}

      {activeTab === 'docs' && <DocsView onBackToStudio={() => setActiveTab('studio')} />}

      <CloudRunModal
        isOpen={deployModalOpen}
        onClose={() => setDeployModalOpen(false)}
        project={activeProject}
        onPublished={handlePublished}
      />
    </div>
  );
}
