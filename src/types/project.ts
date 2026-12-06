export interface GeneratedFile {
  path: string;
  content: string;
  language: 'tsx' | 'css' | 'html' | 'json' | 'dockerfile' | 'yaml' | 'ts';
}

export interface EditedFileLog {
  path: string;
  status: 'editing' | 'done';
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  thought?: string;
  thoughtDurationMs?: number;
  editedFiles?: EditedFileLog[];
}

export interface RhinestoneProject {
  id: string;
  appName: string;
  slug: string;
  htmlTitle: string;
  summary: string;
  appTsx: string;
  indexCss: string;
  previewHtml: string;
  history: ChatTurn[];
  updatedAt: string;
  publishedSlug?: string;
}

export interface CloudRunDeployment {
  slug: string;
  appName: string;
  domain: string;
  serviceName: string;
  region: string;
  gcpProjectId: string;
  publishedAt: string;
  livePath: string;
}

export interface CoarenaModel {
  id: string;
  displayName: string;
  ownedBy: string;
}
