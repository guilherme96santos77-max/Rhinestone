import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import * as esbuild from 'esbuild';
import { compile as compileTailwind } from 'tailwindcss';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEPLOYMENTS_FILE = path.join(__dirname, '.rhinestone-deployments.json');
const PORT = Number(process.env.PORT || 3000);
function normalizeCoarenaBaseUrl(raw?: string): string {
  let url = (raw || '').trim().replace(/^["']|["']$/g, '').trim();
  if (!url) {
    return 'https://coarena.ai/api/v1';
  }
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  url = url.replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
  if (/^https?:\/\/coarena\.ai$/i.test(url)) {
    url = `${url}/api/v1`;
  }
  return url;
}

const COARENA_BASE_URL = normalizeCoarenaBaseUrl(process.env.COARENA_BASE_URL);
const DEFAULT_COARENA_MODEL = process.env.COARENA_MODEL?.trim() || 'gpt-6-2-astra';

interface StoredDeployment {
  slug: string;
  appName: string;
  domain: string;
  serviceName: string;
  region: string;
  gcpProjectId: string;
  publishedAt: string;
  livePath: string;
  html: string;
}

const deploymentsMap = new Map<string, StoredDeployment>();

async function loadDeployments() {
  try {
    const raw = await fsp.readFile(DEPLOYMENTS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as StoredDeployment[];
    for (const item of parsed) {
      if (item && item.slug) {
        deploymentsMap.set(item.slug, item);
      }
    }
  } catch {
    // First run without persisted deployments
  }
}

async function saveDeployments() {
  const list = Array.from(deploymentsMap.values());
  await fsp.writeFile(DEPLOYMENTS_FILE, JSON.stringify(list, null, 2), 'utf8');
}

function sanitizeSlug(input: string): string {
  const normalized = (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return normalized || 'meu-app';
}

// Cache Tailwind core CSS stylesheet once
let cachedTailwindCss: string | null = null;
function getTailwindIndexCss(): string {
  if (!cachedTailwindCss) {
    const twPath = path.resolve(__dirname, 'node_modules/tailwindcss/index.css');
    cachedTailwindCss = fs.readFileSync(twPath, 'utf8');
  }
  return cachedTailwindCss;
}

// Build and cache vendor runtime bundle (/vendor/runtime.js)
let cachedVendorBundle: string | null = null;
async function getVendorRuntimeJs(): Promise<string> {
  if (cachedVendorBundle) return cachedVendorBundle;
  const result = await esbuild.build({
    stdin: {
      contents: `
        import * as React from 'react';
        import * as ReactDOM from 'react-dom';
        import * as ReactDOMClient from 'react-dom/client';
        import * as LucideReact from 'lucide-react';
        window.__RHINESTONE_VENDOR__ = {
          React,
          ReactDOM,
          ReactDOMClient,
          LucideReact
        };
      `,
      resolveDir: __dirname,
      loader: 'js',
    },
    bundle: true,
    minify: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    define: {
      'process.env.NODE_ENV': '"production"',
    },
    write: false,
  });
  cachedVendorBundle = result.outputFiles[0].text;
  return cachedVendorBundle;
}

function extractTailwindCandidates(source: string): string[] {
  const tokens = new Set<string>();
  const matches = source.match(/[a-zA-Z0-9_:/\[\].#%!-]+/g);
  if (matches) {
    for (const token of matches) {
      if (token.length >= 2 && token.length <= 120) {
        tokens.add(token);
      }
    }
  }
  return Array.from(tokens);
}

async function compilePreviewHtml(params: {
  appTsx: string;
  indexCss: string;
  htmlTitle: string;
  originUrl?: string;
}): Promise<string> {
  const { appTsx, indexCss, htmlTitle, originUrl } = params;

  const vendorPlugin: esbuild.Plugin = {
    name: 'rhinestone-vendor',
    setup(build) {
      build.onResolve({ filter: /^\.\/__rhinestone_app__\.tsx$/ }, () => ({
        path: '__rhinestone_app__.tsx',
        namespace: 'rhinestone-app',
      }));

      build.onLoad({ filter: /.*/, namespace: 'rhinestone-app' }, () => ({
        contents: appTsx,
        loader: 'tsx',
        resolveDir: __dirname,
      }));

      build.onResolve({ filter: /^react$/ }, () => ({
        path: 'react',
        namespace: 'rhinestone-shim',
      }));
      build.onResolve({ filter: /^react\/jsx-(dev-)?runtime$/ }, () => ({
        path: 'react-jsx-runtime',
        namespace: 'rhinestone-shim',
      }));
      build.onResolve({ filter: /^react-dom$/ }, () => ({
        path: 'react-dom',
        namespace: 'rhinestone-shim',
      }));
      build.onResolve({ filter: /^react-dom\/client$/ }, () => ({
        path: 'react-dom-client',
        namespace: 'rhinestone-shim',
      }));
      build.onResolve({ filter: /^lucide-react$/ }, () => ({
        path: 'lucide-react',
        namespace: 'rhinestone-shim',
      }));

      build.onLoad({ filter: /.*/, namespace: 'rhinestone-shim' }, (args) => {
        if (args.path === 'react') {
          return {
            contents: `const R = window.__RHINESTONE_VENDOR__.React; export default R; export const { Children, Component, Fragment, Profiler, PureComponent, StrictMode, Suspense, cloneElement, createContext, createElement, createRef, forwardRef, isValidElement, lazy, memo, startTransition, useCallback, useContext, useDebugValue, useDeferredValue, useEffect, useId, useImperativeHandle, useInsertionEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, useTransition, version, use, useActionState, useOptimistic } = R;`,
            loader: 'js',
          };
        }
        if (args.path === 'react-jsx-runtime') {
          return {
            contents: `
              const R = window.__RHINESTONE_VENDOR__.React;
              export const Fragment = R.Fragment;
              export function jsx(type, props, key) {
                if (key !== undefined) {
                  return R.createElement(type, Object.assign({}, props, { key }));
                }
                return R.createElement(type, props);
              }
              export const jsxs = jsx;
              export const jsxDEV = jsx;
            `,
            loader: 'js',
          };
        }
        if (args.path === 'react-dom') {
          return {
            contents: `const D = window.__RHINESTONE_VENDOR__.ReactDOM; export default D; export const { createPortal, flushSync } = D;`,
            loader: 'js',
          };
        }
        if (args.path === 'react-dom-client') {
          return {
            contents: `const C = window.__RHINESTONE_VENDOR__.ReactDOMClient; export default C; export const { createRoot, hydrateRoot } = C;`,
            loader: 'js',
          };
        }
        if (args.path === 'lucide-react') {
          return {
            contents: `
              const R = window.__RHINESTONE_VENDOR__.React;
              const L = window.__RHINESTONE_VENDOR__.LucideReact;
              const FallbackIcon = function FallbackIcon(props) {
                return R.createElement('svg', {
                  width: props.size || 18,
                  height: props.size || 18,
                  viewBox: '0 0 24 24',
                  fill: 'none',
                  stroke: 'currentColor',
                  strokeWidth: 2,
                  strokeLinecap: 'round',
                  strokeLinejoin: 'round',
                  className: props.className || ''
                }, R.createElement('rect', { x: 4, y: 4, width: 16, height: 16, rx: 3 }));
              };
              const safeIcons = new Proxy(L, {
                get(target, prop) {
                  if (prop in target) return target[prop];
                  if (typeof prop === 'string' && prop[0] === prop[0].toUpperCase()) {
                    return FallbackIcon;
                  }
                  return undefined;
                }
              });
              module.exports = safeIcons;
            `,
            loader: 'js',
          };
        }
        return { contents: '', loader: 'js' };
      });
    },
  };

  const entryWrapper = `
    import React from 'react';
    import { createRoot } from 'react-dom/client';
    import * as AppModule from './__rhinestone_app__.tsx';

    const RootComponent =
      AppModule.default ||
      AppModule.App ||
      Object.values(AppModule).find((v) => typeof v === 'function');

    class PreviewErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: null };
      }
      static getDerivedStateFromError(error) {
        return { error };
      }
      componentDidCatch(error) {
        try {
          window.parent.postMessage({ type: 'rhinestone-preview-error', message: String(error?.message || error) }, '*');
        } catch {}
      }
      render() {
        if (this.state.error) {
          return React.createElement('div', {
            style: {
              fontFamily: 'system-ui, sans-serif',
              padding: '24px',
              margin: '24px',
              borderRadius: '12px',
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              color: '#991B1B'
            }
          },
            React.createElement('h2', { style: { fontWeight: 600, marginBottom: '8px' } }, 'Erro de execução no componente'),
            React.createElement('pre', { style: { fontSize: '13px', whiteSpace: 'pre-wrap' } }, String(this.state.error?.message || this.state.error))
          );
        }
        return this.props.children;
      }
    }

    const rootEl = document.getElementById('root');
    if (rootEl && RootComponent) {
      createRoot(rootEl).render(
        React.createElement(PreviewErrorBoundary, null, React.createElement(RootComponent))
      );
    } else if (rootEl) {
      rootEl.innerHTML = '<div style="padding:24px;font-family:sans-serif;color:#dc2626">Nenhum componente React padrão exportado em src/App.tsx.</div>';
    }
  `;

  const bundled = await esbuild.build({
    stdin: {
      contents: entryWrapper,
      resolveDir: __dirname,
      loader: 'tsx',
    },
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    write: false,
    plugins: [vendorPlugin],
  });

  const compiledJs = bundled.outputFiles[0].text;

  // Compile Tailwind v4 CSS
  const normalizedCss = indexCss?.trim()
    ? indexCss.includes('@import "tailwindcss"') || indexCss.includes("@import 'tailwindcss'")
      ? indexCss
      : `@import "tailwindcss";\n${indexCss}`
    : `@import "tailwindcss";`;

  const twCompiler = await compileTailwind(normalizedCss, {
    loadStylesheet: async (id, base) => {
      if (id === 'tailwindcss') {
        return {
          path: 'tailwindcss/index.css',
          base,
          content: getTailwindIndexCss(),
        };
      }
      throw new Error(`Folha de estilo não suportada no preview: ${id}`);
    },
  });

  const candidates = extractTailwindCandidates(`${appTsx}\n${indexCss}`);
  const compiledCss = twCompiler.build(candidates);
  const vendorScriptUrl = originUrl ? `${originUrl}/vendor/runtime.js` : '/vendor/runtime.js';

  const safeTitle = (htmlTitle || 'App Rhinestone').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  // Prevent premature </script> termination inside inline script tag
  const safeJs = compiledJs.replace(/<\/script>/gi, '<\\/script>');

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Outfit:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
    <style>${compiledCss}</style>
  </head>
  <body>
    <div id="root"></div>
    <script>
      window.addEventListener('error', function(e) {
        try {
          window.parent.postMessage({ type: 'rhinestone-preview-error', message: e.message || 'Erro de script' }, '*');
        } catch {}
      });
    </script>
    <script src="${vendorScriptUrl}"></script>
    <script>${safeJs}</script>
  </body>
</html>`;
}

interface GeneratedAppPayload {
  appName: string;
  slug: string;
  htmlTitle: string;
  summary: string;
  appTsx: string;
  indexCss: string;
}

const SYSTEM_INSTRUCTION = `Você é o motor de engenharia de interface do Rhinestone, um construtor de web apps com IA.
Sua tarefa é gerar aplicações web completas, funcionais, responsivas e visualmente refinadas em React 19 + TypeScript + Tailwind CSS v4.

FORMATO DE SAÍDA OBRIGATÓRIO:
Responda EXCLUSIVAMENTE com um objeto JSON válido (sem texto antes ou depois) contendo exatamente estas 6 chaves de string:
{
  "appName": "Nome curto e marcante do web app",
  "slug": "identificador-kebab-case-para-ai-studio",
  "htmlTitle": "Título da aba do navegador",
  "summary": "Resumo objetivo em 1 a 2 frases do que foi criado ou atualizado",
  "appTsx": "Código TypeScript/React completo de src/App.tsx",
  "indexCss": "Conteúdo CSS de src/index.css iniciando com @import \\"tailwindcss\\";"
}

REGRAS TÉCNICAS OBRIGATÓRIAS:
1. O código de \`appTsx\` deve ser totalmente autocontido em um único arquivo \`src/App.tsx\` com \`export default function App()\`.
2. Importe SOMENTE de \`'react'\` (ex: \`useState\`, \`useMemo\`, \`useEffect\`, \`useRef\`) e \`'lucide-react'\` (ícones padrão conhecidos como \`Search\`, \`Plus\`, \`Check\`, \`ArrowRight\`, \`BarChart3\`, \`Calendar\`, \`Settings\`, \`Users\`, \`Trash2\`, \`Edit3\`, \`Filter\`, \`Download\`, \`ChevronRight\`, \`Menu\`, \`X\`, \`Bell\`, \`TrendingUp\`, \`Clock\`, \`Star\`, etc.). NUNCA importe bibliotecas externas como recharts, framer-motion, axios, clsx ou arquivos locais \`./...\`.
3. NUNCA use URLs de imagem externas (\`images.unsplash.com\`, \`picsum.photos\`, \`placeholder.com\`, etc.). Em vez de fotos externas quebradas, crie visuais de alta qualidade com SVG inline, gradientes elegantes, ilustrações geométricas, gráficos SVG interativos com dados reais ou avatares tipográficos com iniciais.
4. Implemente TODAS as interações pedidas: filtros funcionais, buscas ao vivo, abas, modais/gavetas, criação/edição/exclusão de itens em estado React, ordenação de tabelas, alternância de visualizações e estados vazios.
5. Design de alto padrão:
   - Tipografia nítida (\`Plus Jakarta Sans\`, \`Outfit\`, \`JetBrains Mono\` com \`tabular-nums\` para números/métricas).
   - Paleta disciplinada (60% fundo neutro, 30% superfícies estruturais com bordas sutis de 1px, 10% cor de destaque intencional).
   - Layout completo adaptado para desktop 1440px e responsivo para mobile.
   - Escreva textos, rótulos, dados e placeholders no idioma do prompt do usuário (em português por padrão quando o prompt for em português).
6. Em \`indexCss\`, comece sempre com \`@import "tailwindcss";\` e adicione fontes ou tokens CSS úteis.
7. Se o usuário enviar código existente (\`currentAppTsx\`) pedindo alterações, preserve o que funciona bem e aplique exatamente as melhorias solicitadas.`;

function parseGeneratedPayload(rawText: string): GeneratedAppPayload {
  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  const parsed = JSON.parse(cleaned) as Partial<GeneratedAppPayload>;
  if (!parsed.appTsx || !parsed.appName) {
    throw new Error('A resposta do modelo não contém os campos obrigatórios do aplicativo.');
  }
  return {
    appName: String(parsed.appName),
    slug: String(parsed.slug || parsed.appName),
    htmlTitle: String(parsed.htmlTitle || parsed.appName),
    summary: String(parsed.summary || 'Interface gerada com sucesso.'),
    appTsx: String(parsed.appTsx),
    indexCss: String(parsed.indexCss || '@import "tailwindcss";'),
  };
}

const FALLBACK_COARENA_MODELS = [
  { id: 'gpt-6-2-astra', displayName: 'GPT-6.2 Astra', ownedBy: 'openai' },
  { id: 'gpt-6-2-sol', displayName: 'GPT-6.2 Sol', ownedBy: 'openai' },
  { id: 'gemini-4-carbon', displayName: 'Gemini 4 Carbon', ownedBy: 'google' },
  { id: 'gemini-4-argon', displayName: 'Gemini 4 Argon', ownedBy: 'google' },
  { id: 'gemini-3-8-flash', displayName: 'Gemini 3.8 Flash', ownedBy: 'google' },
  { id: 'deepseek-v4-1-flash-1017', displayName: 'DeepSeek V4.1 Flash 1017', ownedBy: 'deepseek' },
  { id: 'kimi-k3-1-pro', displayName: 'Kimi K3.1 Pro', ownedBy: 'moonshot' },
];

let cachedModelsList: Array<{ id: string; displayName: string; ownedBy: string }> | null = null;
let cachedModelsAt = 0;

async function fetchCoarenaModels(): Promise<Array<{ id: string; displayName: string; ownedBy: string }>> {
  if (cachedModelsList && Date.now() - cachedModelsAt < 300_000) {
    return cachedModelsList;
  }
  try {
    const response = await fetch(`${COARENA_BASE_URL}/models`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      return FALLBACK_COARENA_MODELS;
    }
    const payload = (await response.json()) as {
      data?: Array<{
        id: string;
        display_name?: string;
        owned_by?: string;
        lifecycle?: string;
      }>;
    };
    const models = (payload.data || [])
      .filter((m) => m.lifecycle !== 'deprecated')
      .map((m) => ({
        id: m.id,
        displayName: m.display_name || m.id,
        ownedBy: m.owned_by || 'coarena',
      }));
    if (models.length > 0) {
      cachedModelsList = models;
      cachedModelsAt = Date.now();
      return models;
    }
    return FALLBACK_COARENA_MODELS;
  } catch {
    return FALLBACK_COARENA_MODELS;
  }
}

async function resolveCoarenaModelId(requested?: string): Promise<string> {
  const models = await fetchCoarenaModels();
  const candidate = (requested || DEFAULT_COARENA_MODEL).trim();
  const exact = models.find((m) => m.id === candidate);
  if (exact) return exact.id;

  const strip = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const strippedCandidate = strip(candidate);
  const fuzzy = models.find((m) => strip(m.id) === strippedCandidate);
  if (fuzzy) return fuzzy.id;

  const preferred = models.find((m) => m.id === 'gpt-6-2-astra') || models[0];
  return preferred.id;
}

async function callCoarenaChatCompletion(params: {
  model: string;
  systemInstruction: string;
  userPrompt: string;
}): Promise<GeneratedAppPayload> {
  const apiKey = process.env.COARENA_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'Variável de ambiente COARENA_API_KEY não configurada no servidor. Configure COARENA_API_KEY em Settings > Secrets ou no ambiente.'
    );
  }

  const resolvedModel = await resolveCoarenaModelId(params.model);
  const endpoint = `${COARENA_BASE_URL}/chat/completions`;

  const extractTextFromPayload = (data: {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }> | null;
        reasoning_content?: string | null;
      };
    }>;
  }): string => {
    const msg = data.choices?.[0]?.message;
    const content = msg?.content;
    const primary = Array.isArray(content)
      ? content.map((part) => part.text || '').join('')
      : typeof content === 'string'
        ? content
        : '';
    if (primary.trim()) return primary;
    if (typeof msg?.reasoning_content === 'string' && msg.reasoning_content.includes('"appTsx"')) {
      return msg.reasoning_content;
    }
    return '';
  };

  const executeAttempt = async (modelId: string, useJsonFormat: boolean): Promise<string> => {
    const body: Record<string, unknown> = {
      model: modelId,
      max_tokens: 16384,
      messages: [
        { role: 'system', content: params.systemInstruction },
        { role: 'user', content: params.userPrompt },
      ],
    };
    if (useJsonFormat) {
      body.response_format = { type: 'json_object' };
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (res.status === 400 && useJsonFormat) {
      const errBody = await res.text();
      if (errBody.toLowerCase().includes('response_format')) {
        return executeAttempt(modelId, false);
      }
      throw new Error(`Coarena API (400): ${errBody}`);
    }

    if (res.status === 404) {
      return '';
    }

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Erro na Coarena API (${res.status}): ${errText || res.statusText}`);
    }

    const data = await res.json();
    return extractTextFromPayload(data);
  };

  let rawText = await executeAttempt(resolvedModel, true);
  if (!rawText.trim()) {
    rawText = await executeAttempt(resolvedModel, false);
  }
  if (!rawText.trim() && resolvedModel !== 'gpt-6-2-astra') {
    rawText = await executeAttempt('gpt-6-2-astra', true);
  }

  if (!rawText.trim()) {
    throw new Error('O modelo da Coarena.ai retornou uma resposta vazia. Tente outro modelo no seletor.');
  }

  return parseGeneratedPayload(rawText);
}

function getOriginUrl(req: Request): string {
  const protoHeader = req.get('x-forwarded-proto');
  const proto = protoHeader ? protoHeader.split(',')[0].trim() : req.protocol || 'http';
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function startServer() {
  await loadDeployments();
  // Warm up vendor bundle in background
  getVendorRuntimeJs().catch((err) => {
    console.error('Erro ao preparar runtime de preview:', err);
  });

  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '4mb' }));

  app.get('/vendor/runtime.js', async (_req: Request, res: Response) => {
    try {
      const js = await getVendorRuntimeJs();
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(js);
    } catch (err) {
      res.status(500).send(`// Falha ao carregar runtime: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  app.get('/api/models', async (_req: Request, res: Response) => {
    const models = await fetchCoarenaModels();
    const defaultModel = await resolveCoarenaModelId(DEFAULT_COARENA_MODEL);
    res.json({ models, defaultModel });
  });

  app.post('/api/generate', async (req: Request, res: Response) => {
    try {
      const { prompt, model, currentAppTsx, currentIndexCss, appName, slug, history } = req.body as {
        prompt?: string;
        model?: string;
        currentAppTsx?: string;
        currentIndexCss?: string;
        appName?: string;
        slug?: string;
        history?: Array<{ role: string; text: string }>;
      };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'Descreva o web app que deseja gerar.' });
        return;
      }

      const selectedModel = model?.trim() || DEFAULT_COARENA_MODEL;

      const recentHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .map((h) => `${h.role === 'user' ? 'Usuário' : 'Rhinestone'}: ${h.text}`)
            .join('\n')
        : '';

      const userContents = currentAppTsx
        ? `MODO: Atualização incremental do app existente "${appName || 'App'}" (slug: "${slug || 'app'}").
Histórico recente:
${recentHistory}

Solicitação do usuário:
${prompt.trim()}

Código atual de src/App.tsx:
\`\`\`tsx
${currentAppTsx}
\`\`\`

CSS atual de src/index.css:
\`\`\`css
${currentIndexCss || '@import "tailwindcss";'}
\`\`\`

Atualize o aplicativo aplicando a solicitação com qualidade de produção.`
        : `MODO: Novo web app do zero.
Descrição do usuário:
${prompt.trim()}

Gere a interface completa, interativa e pronta para uso.`;

      let generated = await callCoarenaChatCompletion({
        model: selectedModel,
        systemInstruction: SYSTEM_INSTRUCTION,
        userPrompt: userContents,
      });

      const originUrl = getOriginUrl(req);
      let previewHtml = '';

      try {
        previewHtml = await compilePreviewHtml({
          appTsx: generated.appTsx,
          indexCss: generated.indexCss,
          htmlTitle: generated.htmlTitle,
          originUrl,
        });
      } catch (compileErr) {
        // Automatic 1-shot repair pass via Coarena if generated TSX/CSS had a syntax issue
        const errMessage = compileErr instanceof Error ? compileErr.message : String(compileErr);
        generated = await callCoarenaChatCompletion({
          model: selectedModel,
          systemInstruction: SYSTEM_INSTRUCTION,
          userPrompt: `O código TSX/CSS gerado apresentou o seguinte erro de compilação:
${errMessage}

Corrija o código mantendo toda a interface e funcionalidades intactas. Lembre-se: importe apenas de 'react' e 'lucide-react'.

src/App.tsx:
\`\`\`tsx
${generated.appTsx}
\`\`\`

src/index.css:
\`\`\`css
${generated.indexCss}
\`\`\``,
        });

        previewHtml = await compilePreviewHtml({
          appTsx: generated.appTsx,
          indexCss: generated.indexCss,
          htmlTitle: generated.htmlTitle,
          originUrl,
        });
      }

      res.json({
        appName: generated.appName,
        slug: sanitizeSlug(generated.slug),
        htmlTitle: generated.htmlTitle || generated.appName,
        summary: generated.summary,
        appTsx: generated.appTsx,
        indexCss: generated.indexCss,
        previewHtml,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Erro em /api/generate:', msg);
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/generate-stream', async (req: Request, res: Response) => {
    const sendEvent = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const abortController = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const { prompt, model, currentAppTsx, currentIndexCss, appName, slug, history } = req.body as {
        prompt?: string;
        model?: string;
        currentAppTsx?: string;
        currentIndexCss?: string;
        appName?: string;
        slug?: string;
        history?: Array<{ role: string; text: string }>;
      };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'Descreva o web app que deseja gerar.' });
        return;
      }

      const apiKey = process.env.COARENA_API_KEY?.trim();
      if (!apiKey) {
        res.status(500).json({
          error:
            'Variável de ambiente COARENA_API_KEY não configurada no servidor. Configure COARENA_API_KEY em Settings > Secrets ou no ambiente.',
        });
        return;
      }

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();

      const resolvedModel = await resolveCoarenaModelId(model?.trim() || DEFAULT_COARENA_MODEL);

      const streamSystemInstruction = `Você é o motor de engenharia de interface do Rhinestone, um construtor de web apps com IA.
Sua tarefa é planejar e gerar aplicações web completas, funcionais, responsivas e visualmente refinadas em React 19 + TypeScript + Tailwind CSS v4.

FORMATO DE RESPOSTA EM STREAMING (SIGA EXATAMENTE ESTA ORDEM DE TAGS):
1. Primeiro, escreva seu raciocínio arquitetural em português dentro de <thought>...</thought> (curto, claro, explicando layout, paleta, estados e componentes que você vai construir ou alterar).
2. Em seguida, emita os metadados JSON em uma única linha dentro de <meta>{"appName":"Nome","slug":"slug-kebab","htmlTitle":"Título","summary":"Resumo em 1 a 2 frases do que foi criado ou alterado."}</meta>.
3. Em seguida, escreva o CSS dentro de <file path="src/index.css">...</file> começando sempre com @import "tailwindcss";.
4. Por fim, escreva o componente completo dentro de <file path="src/App.tsx">...</file> com export default function App().

REGRAS TÉCNICAS OBRIGATÓRIAS:
- Importe SOMENTE de 'react' (useState, useMemo, useEffect, useRef) e 'lucide-react'. NUNCA importe bibliotecas externas nem arquivos locais ./....
- NUNCA use URLs de imagem externas (unsplash, picsum, placeholder). Use SVG inline, gradientes, gráficos SVG interativos e avatares tipográficos.
- Implemente todas as interações pedidas (filtros, buscas, abas, modais, criação/edição/exclusão em estado React).
- Tipografia nítida (Plus Jakarta Sans, Outfit, JetBrains Mono com tabular-nums) e textos no idioma do usuário (português).
- Não envolva o conteúdo das tags <file> em blocos markdown (\`\`\`). Escreva o código puro diretamente dentro das tags <file>.`;

      const recentHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .map((h) => `${h.role === 'user' ? 'Usuário' : 'Rhinestone'}: ${h.text}`)
            .join('\n')
        : '';

      const userContents = currentAppTsx
        ? `MODO: Atualização incremental do app existente "${appName || 'App'}" (slug: "${slug || 'app'}").
Histórico recente:
${recentHistory}

Solicitação do usuário:
${prompt.trim()}

Código atual de src/App.tsx:
${currentAppTsx}

CSS atual de src/index.css:
${currentIndexCss || '@import "tailwindcss";'}

Planeje em <thought>, atualize <meta>, e reescreva os arquivos necessários em <file path="src/index.css"> e <file path="src/App.tsx">.`
        : `MODO: Novo web app do zero.
Descrição do usuário:
${prompt.trim()}

Planeje em <thought>, defina <meta>, escreva <file path="src/index.css"> e <file path="src/App.tsx">.`;

      sendEvent('status', { phase: 'thinking', message: 'Pensando na arquitetura...' });

      const upstream = await fetch(`${COARENA_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: resolvedModel,
          max_tokens: 16384,
          stream: true,
          messages: [
            { role: 'system', content: streamSystemInstruction },
            { role: 'user', content: userContents },
          ],
        }),
        signal: abortController.signal,
      });

      if (!upstream.ok || !upstream.body) {
        const errText = await upstream.text().catch(() => upstream.statusText);
        sendEvent('error', { error: `Erro na Coarena API (${upstream.status}): ${errText}` });
        res.end();
        return;
      }

      // Stateful XML-tag parser over streamed delta.content
      const parserState: {
        mode: 'outside' | 'thought' | 'meta' | 'file';
        currentFilePath: string;
        buffer: string;
        metaBuffer: string;
        fileJustOpened: boolean;
      } = {
        mode: 'outside',
        currentFilePath: '',
        buffer: '',
        metaBuffer: '',
        fileJustOpened: false,
      };

      let thoughtTotal = '';
      let rawFullContent = '';
      const filesContent: Record<string, string> = {};
      let parsedMeta: { appName?: string; slug?: string; htmlTitle?: string; summary?: string } = {};

      const emitThought = (delta: string) => {
        if (!delta) return;
        thoughtTotal += delta;
        sendEvent('thought', { delta });
      };

      const emitFileDelta = (filePath: string, delta: string) => {
        if (!delta) return;
        let text = delta;
        if (parserState.fileJustOpened) {
          text = text.replace(/^\r?\n/, '');
          if (text.length > 0) parserState.fileJustOpened = false;
        }
        if (!text) return;
        filesContent[filePath] = (filesContent[filePath] || '') + text;
        sendEvent('file_delta', { path: filePath, delta: text });
      };

      const processContentChunk = (chunk: string) => {
        rawFullContent += chunk;
        parserState.buffer += chunk;

        let progressed = true;
        while (progressed && parserState.buffer.length > 0) {
          progressed = false;

          if (parserState.mode === 'outside') {
            const thoughtOpen = parserState.buffer.match(/<(thought|think)>/i);
            const metaOpen = parserState.buffer.match(/<meta>/i);
            const fileOpen = parserState.buffer.match(/<file\s+path=["']([^"']+)["']\s*>/i);

            const candidates: Array<{ idx: number; len: number; kind: 'thought' | 'meta' | 'file'; path?: string }> = [];
            if (thoughtOpen && thoughtOpen.index !== undefined) {
              candidates.push({ idx: thoughtOpen.index, len: thoughtOpen[0].length, kind: 'thought' });
            }
            if (metaOpen && metaOpen.index !== undefined) {
              candidates.push({ idx: metaOpen.index, len: metaOpen[0].length, kind: 'meta' });
            }
            if (fileOpen && fileOpen.index !== undefined) {
              candidates.push({
                idx: fileOpen.index,
                len: fileOpen[0].length,
                kind: 'file',
                path: fileOpen[1],
              });
            }

            if (candidates.length > 0) {
              candidates.sort((a, b) => a.idx - b.idx);
              const first = candidates[0];
              parserState.buffer = parserState.buffer.slice(first.idx + first.len);
              if (first.kind === 'thought') {
                parserState.mode = 'thought';
                sendEvent('status', { phase: 'thinking', message: 'Raciocinando sobre a interface...' });
              } else if (first.kind === 'meta') {
                parserState.mode = 'meta';
                parserState.metaBuffer = '';
              } else if (first.kind === 'file' && first.path) {
                parserState.mode = 'file';
                parserState.currentFilePath = first.path;
                parserState.fileJustOpened = true;
                filesContent[parserState.currentFilePath] = '';
                sendEvent('status', { phase: 'editing', message: `Editando ${parserState.currentFilePath}...` });
                sendEvent('file_start', { path: parserState.currentFilePath });
              }
              progressed = true;
            } else {
              // Retain partial opening tag at tail
              const lastLt = parserState.buffer.lastIndexOf('<');
              if (lastLt !== -1 && parserState.buffer.length - lastLt < 64) {
                parserState.buffer = parserState.buffer.slice(lastLt);
              } else {
                parserState.buffer = '';
              }
            }
          } else if (parserState.mode === 'thought') {
            const closeMatch = parserState.buffer.match(/<\/(thought|think)>/i);
            if (closeMatch && closeMatch.index !== undefined) {
              emitThought(parserState.buffer.slice(0, closeMatch.index));
              parserState.buffer = parserState.buffer.slice(closeMatch.index + closeMatch[0].length);
              parserState.mode = 'outside';
              progressed = true;
            } else {
              const safeLen = Math.max(0, parserState.buffer.length - 12);
              if (safeLen > 0) {
                emitThought(parserState.buffer.slice(0, safeLen));
                parserState.buffer = parserState.buffer.slice(safeLen);
              }
            }
          } else if (parserState.mode === 'meta') {
            const closeIdx = parserState.buffer.toLowerCase().indexOf('</meta>');
            if (closeIdx !== -1) {
              parserState.metaBuffer += parserState.buffer.slice(0, closeIdx);
              parserState.buffer = parserState.buffer.slice(closeIdx + 7);
              parserState.mode = 'outside';
              try {
                const jsonStart = parserState.metaBuffer.indexOf('{');
                const jsonEnd = parserState.metaBuffer.lastIndexOf('}');
                if (jsonStart !== -1 && jsonEnd > jsonStart) {
                  parsedMeta = JSON.parse(parserState.metaBuffer.slice(jsonStart, jsonEnd + 1));
                  sendEvent('meta', parsedMeta);
                }
              } catch {
                // Ignore malformed partial meta; fallback at end
              }
              progressed = true;
            } else {
              const safeLen = Math.max(0, parserState.buffer.length - 8);
              if (safeLen > 0) {
                parserState.metaBuffer += parserState.buffer.slice(0, safeLen);
                parserState.buffer = parserState.buffer.slice(safeLen);
              }
            }
          } else if (parserState.mode === 'file') {
            const closeIdx = parserState.buffer.toLowerCase().indexOf('</file>');
            if (closeIdx !== -1) {
              const tail = parserState.buffer.slice(0, closeIdx).replace(/\r?\n$/, '');
              emitFileDelta(parserState.currentFilePath, tail);
              sendEvent('file_end', { path: parserState.currentFilePath });
              parserState.buffer = parserState.buffer.slice(closeIdx + 7);
              parserState.mode = 'outside';
              parserState.currentFilePath = '';
              progressed = true;
            } else {
              const safeLen = Math.max(0, parserState.buffer.length - 10);
              if (safeLen > 0) {
                emitFileDelta(parserState.currentFilePath, parserState.buffer.slice(0, safeLen));
                parserState.buffer = parserState.buffer.slice(safeLen);
              }
            }
          }
        }
      };

      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let sseLineBuffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        sseLineBuffer += decoder.decode(value, { stream: true });

        const lines = sseLineBuffer.split(/\r?\n/);
        sseLineBuffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const dataStr = trimmed.slice(5).trim();
          if (dataStr === '[DONE]') continue;

          try {
            const chunkJson = JSON.parse(dataStr) as {
              choices?: Array<{
                delta?: {
                  content?: string | null;
                  reasoning_content?: string | null;
                  reasoning?: string | null;
                };
              }>;
            };
            const delta = chunkJson.choices?.[0]?.delta;
            if (!delta) continue;

            const reasoningPiece = delta.reasoning_content || delta.reasoning;
            if (typeof reasoningPiece === 'string' && reasoningPiece.length > 0) {
              emitThought(reasoningPiece);
            }

            if (typeof delta.content === 'string' && delta.content.length > 0) {
              processContentChunk(delta.content);
            }
          } catch {
            // Ignore non-JSON SSE keepalives
          }
        }
      }

      // Flush remaining buffer if stream ended inside a tag
      if (parserState.mode === 'thought' && parserState.buffer) {
        emitThought(parserState.buffer);
      } else if (parserState.mode === 'file' && parserState.buffer && parserState.currentFilePath) {
        emitFileDelta(parserState.currentFilePath, parserState.buffer);
        sendEvent('file_end', { path: parserState.currentFilePath });
      }

      const cleanCodeFence = (code: string) =>
        code
          .trim()
          .replace(/^```(?:tsx|typescript|css|ts|jsx)?\s*\r?\n?/i, '')
          .replace(/\r?\n?```\s*$/i, '')
          .trim();

      let finalAppTsx = cleanCodeFence(filesContent['src/App.tsx'] || '');
      let finalIndexCss = cleanCodeFence(filesContent['src/index.css'] || '');

      // Fallback to JSON parsing if model returned JSON instead of XML tags
      if (!finalAppTsx) {
        try {
          const jsonPayload = parseGeneratedPayload(rawFullContent);
          parsedMeta = {
            appName: jsonPayload.appName,
            slug: jsonPayload.slug,
            htmlTitle: jsonPayload.htmlTitle,
            summary: jsonPayload.summary,
          };
          finalAppTsx = jsonPayload.appTsx;
          finalIndexCss = jsonPayload.indexCss;
          sendEvent('meta', parsedMeta);
          sendEvent('file_start', { path: 'src/index.css' });
          sendEvent('file_delta', { path: 'src/index.css', delta: finalIndexCss });
          sendEvent('file_end', { path: 'src/index.css' });
          sendEvent('file_start', { path: 'src/App.tsx' });
          sendEvent('file_delta', { path: 'src/App.tsx', delta: finalAppTsx });
          sendEvent('file_end', { path: 'src/App.tsx' });
        } catch {
          // Last-resort fallback via non-streaming call
          const fallback = await callCoarenaChatCompletion({
            model: resolvedModel,
            systemInstruction: SYSTEM_INSTRUCTION,
            userPrompt: userContents,
          });
          parsedMeta = {
            appName: fallback.appName,
            slug: fallback.slug,
            htmlTitle: fallback.htmlTitle,
            summary: fallback.summary,
          };
          finalAppTsx = fallback.appTsx;
          finalIndexCss = fallback.indexCss;
          sendEvent('meta', parsedMeta);
          sendEvent('file_start', { path: 'src/App.tsx' });
          sendEvent('file_delta', { path: 'src/App.tsx', delta: finalAppTsx });
          sendEvent('file_end', { path: 'src/App.tsx' });
        }
      }

      if (!finalIndexCss) {
        finalIndexCss = currentIndexCss || '@import "tailwindcss";';
      }

      const finalAppName = parsedMeta.appName || appName || 'App Rhinestone';
      const finalSlug = sanitizeSlug(parsedMeta.slug || finalAppName);
      const finalHtmlTitle = parsedMeta.htmlTitle || finalAppName;
      const finalSummary = parsedMeta.summary || 'Interface gerada e atualizada com sucesso.';

      sendEvent('status', { phase: 'compiling', message: 'Compilando preview em tempo real...' });

      const originUrl = getOriginUrl(req);
      let previewHtml = '';

      try {
        previewHtml = await compilePreviewHtml({
          appTsx: finalAppTsx,
          indexCss: finalIndexCss,
          htmlTitle: finalHtmlTitle,
          originUrl,
        });
      } catch (compileErr) {
        const errMessage = compileErr instanceof Error ? compileErr.message : String(compileErr);
        sendEvent('status', { phase: 'repairing', message: 'Corrigindo erro de compilação...' });

        const repaired = await callCoarenaChatCompletion({
          model: resolvedModel,
          systemInstruction: SYSTEM_INSTRUCTION,
          userPrompt: `O código TSX/CSS gerado apresentou o seguinte erro de compilação:
${errMessage}

Corrija o código mantendo toda a interface e funcionalidades intactas. Lembre-se: importe apenas de 'react' e 'lucide-react'.

src/App.tsx:
\`\`\`tsx
${finalAppTsx}
\`\`\`

src/index.css:
\`\`\`css
${finalIndexCss}
\`\`\``,
        });

        finalAppTsx = repaired.appTsx;
        finalIndexCss = repaired.indexCss;

        sendEvent('file_start', { path: 'src/App.tsx' });
        sendEvent('file_delta', { path: 'src/App.tsx', delta: finalAppTsx, replace: true });
        sendEvent('file_end', { path: 'src/App.tsx' });

        previewHtml = await compilePreviewHtml({
          appTsx: finalAppTsx,
          indexCss: finalIndexCss,
          htmlTitle: finalHtmlTitle,
          originUrl,
        });
      }

      sendEvent('done', {
        appName: finalAppName,
        slug: finalSlug,
        htmlTitle: finalHtmlTitle,
        summary: finalSummary,
        appTsx: finalAppTsx,
        indexCss: finalIndexCss,
        previewHtml,
        thought: thoughtTotal.trim(),
      });
      res.end();
    } catch (err) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Erro em /api/generate-stream:', msg);
      sendEvent('error', { error: msg });
      res.end();
    }
  });

  app.post('/api/compile', async (req: Request, res: Response) => {
    try {
      const { appTsx, indexCss, htmlTitle } = req.body as {
        appTsx?: string;
        indexCss?: string;
        htmlTitle?: string;
      };

      if (!appTsx) {
        res.status(400).json({ error: 'Código src/App.tsx não fornecido.' });
        return;
      }

      const originUrl = getOriginUrl(req);
      const previewHtml = await compilePreviewHtml({
        appTsx,
        indexCss: indexCss || '@import "tailwindcss";',
        htmlTitle: htmlTitle || 'Preview Rhinestone',
        originUrl,
      });

      res.json({ previewHtml });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(400).json({ error: msg });
    }
  });

  app.get('/api/deployments', (_req: Request, res: Response) => {
    const items = Array.from(deploymentsMap.values())
      .map(({ html: _html, ...meta }) => meta)
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    res.json({ deployments: items });
  });

  app.post('/api/deployments', async (req: Request, res: Response) => {
    try {
      const { slug, appName, htmlTitle, appTsx, indexCss, region, gcpProjectId, serviceName } =
        req.body as {
          slug?: string;
          appName?: string;
          htmlTitle?: string;
          appTsx?: string;
          indexCss?: string;
          region?: string;
          gcpProjectId?: string;
          serviceName?: string;
        };

      if (!slug || !appTsx) {
        res.status(400).json({ error: 'Slug e código do aplicativo são obrigatórios para publicar.' });
        return;
      }

      const cleanSlug = sanitizeSlug(slug);
      const compiledHtml = await compilePreviewHtml({
        appTsx,
        indexCss: indexCss || '@import "tailwindcss";',
        htmlTitle: htmlTitle || appName || cleanSlug,
      });

      const record: StoredDeployment = {
        slug: cleanSlug,
        appName: appName || cleanSlug,
        domain: `${cleanSlug}.ai.studio`,
        serviceName: serviceName?.trim() || `rhinestone-${cleanSlug}`,
        region: region?.trim() || 'us-central1',
        gcpProjectId: gcpProjectId?.trim() || 'meu-projeto-gcp',
        publishedAt: new Date().toISOString(),
        livePath: `/p/${cleanSlug}`,
        html: compiledHtml,
      };

      deploymentsMap.set(cleanSlug, record);
      await saveDeployments();

      const { html: _html, ...meta } = record;
      res.json({ deployment: meta });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(400).json({ error: msg });
    }
  });

  app.delete('/api/deployments/:slug', async (req: Request, res: Response) => {
    const cleanSlug = sanitizeSlug(String(req.params.slug || ''));
    if (deploymentsMap.has(cleanSlug)) {
      deploymentsMap.delete(cleanSlug);
      await saveDeployments();
    }
    res.json({ ok: true });
  });

  app.get('/p/:slug', (req: Request, res: Response) => {
    const cleanSlug = sanitizeSlug(String(req.params.slug || ''));
    const deployment = deploymentsMap.get(cleanSlug);
    if (!deployment) {
      res.status(404).send(`<!doctype html>
<html lang="pt-BR">
  <head><meta charset="utf-8"><title>App não encontrado — Rhinestone</title></head>
  <body style="font-family:system-ui,sans-serif;background:#0b0f17;color:#e2e8f0;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0">
    <div style="text-align:center;max-width:420px;padding:32px;border:1px solid #1e293b;border-radius:12px;background:#111827">
      <h1 style="font-size:20px;margin:0 0 8px">Aplicação "${cleanSlug}" não publicada</h1>
      <p style="font-size:14px;color:#94a3b8;margin:0 0 20px">Publique este snapshot pelo botão Publicar no Cloud Run dentro do Rhinestone.</p>
      <a href="/" style="display:inline-block;padding:10px 18px;background:#dc2626;color:#fff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:500">Voltar ao Rhinestone</a>
    </div>
  </body>
</html>`);
      return;
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(deployment.html);
  });

  // Vite dev middleware vs static production dist
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rhinestone server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Falha ao iniciar servidor Rhinestone:', err);
  process.exit(1);
});
