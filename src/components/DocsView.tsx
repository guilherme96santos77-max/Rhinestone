import React from 'react';

interface DocsViewProps {
  onBackToStudio: () => void;
}

export const DocsView: React.FC<DocsViewProps> = ({ onBackToStudio }) => {
  return (
    <div className="flex-1 overflow-y-auto bg-white dark:bg-[#0B0F17] p-6 lg:p-10">
      <div className="max-w-3xl mx-auto space-y-10">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-6 space-y-2">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Arquitetura Rhinestone & Deploy no Cloud Run
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Como os web apps gerados funcionam, como exportar o código-fonte e como publicar no domínio .ai.studio via Google Cloud Run.
          </p>
        </div>

        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            01. Geração e Compilação em Tempo Real
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Cada prompt envia sua especificação para o servidor Express do Rhinestone, que utiliza a API da Coarena.ai autenticada pela variável de ambiente <span className="font-mono">COARENA_API_KEY</span> para produzir o código completo em React 19, TypeScript e Tailwind CSS v4. O backend compila o TSX com esbuild e gera o CSS utilitário sob demanda, garantindo que o código exibido no editor seja exatamente o mesmo executado no preview.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            02. Estrutura do Pacote Exportado (.zip)
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Ao clicar em Exportar ZIP, o Rhinestone empacota um projeto completo pronto para produção:
          </p>
          <ul className="space-y-1.5 text-sm font-mono text-slate-700 dark:text-slate-300 pl-4 list-disc">
            <li>src/App.tsx e src/index.css — código editado no estúdio</li>
            <li>server.ts — servidor Express configurado para a variável PORT=8080</li>
            <li>Dockerfile — build multi-estágio Node 22 Alpine otimizado para Cloud Run</li>
            <li>cloudbuild.yaml — pipeline automatizado de build, push e deploy</li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            03. Subindo no Google Cloud Run e Domínio .ai.studio
          </h2>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Você pode publicar instantaneamente um snapshot ativo neste servidor (acessível em <span className="font-mono">/p/seu-slug</span>) ou baixar o pacote e subir em sua conta Google Cloud com:
          </p>
          <pre className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-200 font-mono text-xs overflow-x-auto leading-relaxed">
{`gcloud run deploy rhinestone-meu-app \\
  --source . \\
  --region southamerica-east1 \\
  --allow-unauthenticated \\
  --port 8080

gcloud beta run domain-mappings create \\
  --service rhinestone-meu-app \\
  --domain meu-app.ai.studio \\
  --region southamerica-east1`}
          </pre>
        </section>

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
    </div>
  );
};
