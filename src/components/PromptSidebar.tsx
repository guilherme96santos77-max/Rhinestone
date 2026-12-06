import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Loader2,
  Moon,
  Plus,
  Sun,
  Wand2,
} from 'lucide-react';
import type { ChatTurn, CoarenaModel, EditedFileLog } from '../types/project.ts';

interface PromptSidebarProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  onSubmitPrompt: (overridePrompt?: string) => void;
  isGenerating: boolean;
  hasProject: boolean;
  history: ChatTurn[];
  errorMessage: string | null;
  onClearError: () => void;
  onNewProject: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  models: CoarenaModel[];
  selectedModel: string;
  onSelectModel: (modelId: string) => void;
  streamingThought: string;
  streamingPhase: string | null;
  streamingFiles: EditedFileLog[];
  thoughtSeconds: number;
  onInspectFile: (filePath: string) => void;
}

const REFINEMENT_SUGGESTIONS = [
  'Adicionar filtro de busca e ordenação',
  'Incluir gráfico SVG interativo',
  'Refinar layout para mobile',
];

export const PromptSidebar: React.FC<PromptSidebarProps> = ({
  prompt,
  onPromptChange,
  onSubmitPrompt,
  isGenerating,
  hasProject,
  history,
  errorMessage,
  onClearError,
  onNewProject,
  theme,
  onToggleTheme,
  models,
  selectedModel,
  onSelectModel,
  streamingThought,
  streamingPhase,
  streamingFiles,
  thoughtSeconds,
  onInspectFile,
}) => {
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [liveThoughtOpen, setLiveThoughtOpen] = useState(true);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const liveThoughtPreRef = useRef<HTMLPreElement | null>(null);

  useEffect(() => {
    if (isGenerating) {
      setLiveThoughtOpen(true);
    }
  }, [isGenerating]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [history.length, isGenerating, streamingFiles.length]);

  useEffect(() => {
    if (liveThoughtPreRef.current) {
      liveThoughtPreRef.current.scrollTop = liveThoughtPreRef.current.scrollHeight;
    }
  }, [streamingThought]);

  const toggleTurnThought = (turnId: string) => {
    setExpandedThoughts((prev) => ({ ...prev, [turnId]: !prev[turnId] }));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isGenerating && prompt.trim()) {
        onSubmitPrompt();
      }
    }
  };

  return (
    <aside className="w-full lg:w-[330px] xl:w-[350px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#0E131D] flex flex-col min-h-0">
      {/* Header / Context */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800/90 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {hasProject ? 'Refinamento Contínuo' : 'Novo Aplicativo'}
        </span>
        {hasProject && (
          <button
            type="button"
            onClick={onNewProject}
            disabled={isGenerating}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo App
          </button>
        )}
      </div>

      {/* History Thread */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 min-h-[140px]">
        {history.length === 0 && !isGenerating ? (
          <div className="text-xs leading-relaxed text-slate-500 dark:text-slate-400 space-y-2">
            <p>
              Descreva o produto, o visual, os fluxos e os dados desejados. Você acompanhará o raciocínio do modelo e cada arquivo sendo editado em tempo real.
            </p>
            <p className="text-slate-400 dark:text-slate-500">
              Dica: pressione <kbd className="font-mono px-1 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[11px]">Ctrl + Enter</kbd> para gerar.
            </p>
          </div>
        ) : (
          history.map((turn) => {
            const isThoughtOpen = Boolean(expandedThoughts[turn.id]);
            return (
              <div
                key={turn.id}
                className={`rounded-lg p-3 text-xs leading-relaxed border space-y-2.5 ${
                  turn.role === 'user'
                    ? 'bg-white dark:bg-[#141B29] border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100'
                    : 'bg-red-50/40 dark:bg-red-950/15 border-red-200/70 dark:border-red-900/40 text-slate-700 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {turn.role === 'user' ? 'Você' : 'Rhinestone'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{turn.timestamp}</span>
                </div>

                {turn.role === 'assistant' && turn.thought && (
                  <div className="rounded-md border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-[#0B1019] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleTurnThought(turn.id)}
                      className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        {isThoughtOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        )}
                        <span>Pensamento</span>
                      </span>
                      {turn.thoughtDurationMs !== undefined && (
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                          {Math.max(1, Math.round(turn.thoughtDurationMs / 1000))}s
                        </span>
                      )}
                    </button>
                    {isThoughtOpen && (
                      <pre className="px-2.5 py-2 border-t border-slate-200/70 dark:border-slate-800/80 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400 font-sans whitespace-pre-wrap max-h-48 overflow-y-auto">
                        {turn.thought}
                      </pre>
                    )}
                  </div>
                )}

                {turn.role === 'assistant' && turn.editedFiles && turn.editedFiles.length > 0 && (
                  <div className="space-y-1">
                    {turn.editedFiles.map((f) => (
                      <button
                        key={f.path}
                        type="button"
                        onClick={() => onInspectFile(f.path)}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-[#0B1019] hover:border-red-400 dark:hover:border-red-700 text-[11px] transition-colors cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 font-mono text-slate-700 dark:text-slate-200 truncate">
                          <FileCode2 className="w-3.5 h-3.5 text-red-500 shrink-0" />
                          <span className="truncate">{f.path}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                          <Check className="w-3 h-3" />
                          <span>Atualizado</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <p className="whitespace-pre-wrap">{turn.text}</p>
              </div>
            );
          })
        )}

        {/* Live Streaming Assistant Turn (Thought + Real-time File Edits) */}
        {isGenerating && (
          <div className="rounded-lg p-3 border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/20 text-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-red-700 dark:text-red-300">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>{streamingPhase || 'Gerando resposta...'}</span>
              </span>
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                {thoughtSeconds}s
              </span>
            </div>

            {/* Live Collapsible Thinking */}
            <div className="rounded-md border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#0B1019] overflow-hidden">
              <button
                type="button"
                onClick={() => setLiveThoughtOpen((v) => !v)}
                className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  {liveThoughtOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 text-red-500" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-red-500" />
                  )}
                  <span>Pensamento em tempo real</span>
                </span>
              </button>
              {liveThoughtOpen && (
                <pre
                  ref={liveThoughtPreRef}
                  className="px-2.5 py-2 border-t border-slate-200/70 dark:border-slate-800/80 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 font-sans whitespace-pre-wrap max-h-48 overflow-y-auto"
                >
                  {streamingThought || 'Analisando solicitação e planejando estrutura...'}
                </pre>
              )}
            </div>

            {/* Live File Edit Activity */}
            {streamingFiles.length > 0 && (
              <div className="space-y-1">
                {streamingFiles.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => onInspectFile(file.path)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#0B1019] text-[11px] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 font-mono text-slate-800 dark:text-slate-200 truncate">
                      <FileCode2 className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      <span className="truncate">{file.path}</span>
                    </span>
                    {file.status === 'editing' ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-red-600 dark:text-red-400 shrink-0">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>Editando</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                        <Check className="w-3 h-3" />
                        <span>Concluído</span>
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {errorMessage && (
          <div className="rounded-lg p-3 border border-rose-200 dark:border-rose-900/70 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Falha na geração</span>
              <button
                type="button"
                onClick={onClearError}
                className="text-[11px] underline hover:no-underline cursor-pointer"
              >
                Fechar
              </button>
            </div>
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        )}
        <div ref={threadEndRef} />
      </div>

      {/* Quick refinements when editing an app */}
      {hasProject && !isGenerating && (
        <div className="px-4 pb-2 flex flex-wrap gap-1.5">
          {REFINEMENT_SUGGESTIONS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onSubmitPrompt(item)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141B29] text-slate-600 dark:text-slate-300 hover:border-red-400 dark:hover:border-red-600 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              <Wand2 className="w-3 h-3 text-red-500 shrink-0" />
              <span className="truncate max-w-[230px]">{item}</span>
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800/90 space-y-3 bg-white dark:bg-[#0B0F17]">
        {models.length > 0 && (
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="coarena-model-select"
              className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0"
            >
              Modelo (Coarena.ai)
            </label>
            <select
              id="coarena-model-select"
              value={selectedModel}
              onChange={(e) => onSelectModel(e.target.value)}
              disabled={isGenerating}
              className="min-w-0 max-w-[185px] truncate rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111722] px-2 py-1 text-[11px] font-mono text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-red-500"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </div>
        )}
        <label htmlFor="rhinestone-prompt" className="sr-only">
          Descreva o web app ou alteração desejada
        </label>
        <textarea
          id="rhinestone-prompt"
          rows={4}
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isGenerating}
          placeholder={
            hasProject
              ? 'Peça alterações no app atual (ex: adicione um modal de cadastro e tema escuro)...'
              : 'Ex: Crie um CRM imobiliário minimalista com funil de vendas, busca e detalhes do imóvel...'
          }
          className="w-full resize-none rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111722] px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-red-500 disabled:opacity-60"
        />
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Alternar tema da interface"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5" />
                <span>Claro</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" />
                <span>Escuro</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSubmitPrompt()}
            disabled={isGenerating || !prompt.trim()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 text-white hover:bg-red-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Gerando...</span>
              </>
            ) : (
              <>
                <ArrowUp className="w-3.5 h-3.5" />
                <span>{hasProject ? 'Atualizar App' : 'Gerar App'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </aside>
  );
};
