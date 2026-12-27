import type { AutonomousIntelligenceSnapshot } from './intelligence.ts';
export * from './intelligence.ts';

export type FileLanguage =
  | 'typescript'
  | 'tsx'
  | 'javascript'
  | 'jsx'
  | 'css'
  | 'html'
  | 'json'
  | 'markdown'
  | 'python'
  | 'php'
  | 'java'
  | 'csharp'
  | 'go'
  | 'rust'
  | 'dart'
  | 'kotlin'
  | 'swift'
  | 'sql'
  | 'c'
  | 'cpp'
  | 'vue'
  | 'svelte'
  | 'yaml'
  | 'toml'
  | 'xml'
  | 'shell'
  | 'plaintext';

export type ProjectStackId =
  | 'auto'
  | 'react-vite'
  | 'nextjs'
  | 'vue'
  | 'nuxt'
  | 'angular'
  | 'svelte'
  | 'html-css-js'
  | 'node-express'
  | 'nestjs'
  | 'python-fastapi'
  | 'python-django'
  | 'python-cli'
  | 'php-laravel'
  | 'java-spring'
  | 'csharp-aspnet'
  | 'go-api'
  | 'rust-cli'
  | 'flutter-dart'
  | 'kotlin-android'
  | 'swift-ios'
  | 'c-cli'
  | 'cpp-cli'
  | 'sql-database';

export type DatabaseTargetId =
  | 'auto'
  | 'postgresql'
  | 'mysql'
  | 'mongodb'
  | 'sqlite'
  | 'redis'
  | 'supabase'
  | 'none';

export type StackVerificationTier =
  | 'native_execute'
  | 'browser_preview'
  | 'static_check_only';

export interface RuntimeBinaryStatusDTO {
  id: string;
  label: string;
  command: string;
  available: boolean;
  version: string | null;
}

export interface StackRuntimeCapabilityDTO {
  id: Exclude<ProjectStackId, 'auto'>;
  label: string;
  category: 'frontend' | 'backend' | 'mobile' | 'systems' | 'database';
  languages: string[];
  verificationTier: StackVerificationTier;
  canPreviewInBrowser: boolean;
  canExecuteOnServer: boolean;
  canRunTestsOnServer: boolean;
  requiredBinary: string | null;
  binaryInstalled: boolean;
  binaryVersion: string | null;
  notes: string;
}

export interface RuntimeCapabilitiesResponseDTO {
  probedAt: string;
  hostOs: string;
  binaries: RuntimeBinaryStatusDTO[];
  stacks: StackRuntimeCapabilityDTO[];
  databases: Array<{
    id: Exclude<DatabaseTargetId, 'auto' | 'none'>;
    label: string;
    localEngineAvailable: boolean;
    engineDetail: string;
  }>;
}

export interface SandboxDiagnostic {
  file?: string;
  line?: number;
  column?: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  tool: string;
}

export interface SqlTableResult {
  statement: string;
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
  rowCount: number;
}

export interface SandboxExecutionResult {
  success: boolean;
  action: 'validate' | 'run' | 'test';
  detectedStack: Exclude<ProjectStackId, 'auto'>;
  executionStatus:
    | 'executed'
    | 'validated_only'
    | 'runtime_unavailable_on_host'
    | 'failed';
  runtimeUsed: string;
  commandRun: string;
  durationMs: number;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  diagnostics: SandboxDiagnostic[];
  sqlTables?: SqlTableResult[];
  installHint?: string;
}

export type PlanTier =
  | 'Free'
  | 'Pay-As-You-Go'
  | 'Pro'
  | 'Business'
  | 'White-Label'
  | 'Enterprise'
  | 'MVP Free'
  | 'Builder Pro';

export type WatermarkOverride = 'auto' | 'force_on' | 'force_off';

export interface SelectedPreviewElement {
  tagName: string;
  textSnippet: string;
  selector: string;
  className?: string;
}

export type CollaboratorRole = 'owner' | 'admin' | 'editor' | 'viewer';
export type ProjectVisibility = 'private' | 'workspace' | 'public';
export type LinkAccessPermission = 'none' | 'view' | 'edit';

export interface ProjectCollaborator {
  id: string;
  name: string;
  email: string;
  role: CollaboratorRole;
  status?: 'pending' | 'verified' | 'revoked';
  verifyUrl?: string;
  verifiedAt?: string | null;
  addedAt: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  workspaceName: string;
  role: string;
  region: string;
  planTier: PlanTier;
  monthlyCreditsLimit?: number;
  topUpCredits?: number;
  creditsBalance?: number;
  billingCycle?: 'monthly' | 'annual';
  templatesEnabled?: boolean;
  avatarUrl?: string | null;
  authProviders?: string[];
  hasPassword?: boolean;
  emailVerified?: boolean;
  githubUsername?: string | null;
  status?: string;
  createdAt: string;
}

export interface GeneratedFile {
  path: string;
  content: string;
  language: FileLanguage;
  updatedAt: string;
}

export type AttachmentCategory = 'image' | 'screenshot' | 'document' | 'code';

export interface PromptAttachment {
  id: string;
  name: string;
  category: AttachmentCategory;
  mimeType: string;
  sizeBytes: number;
  base64Data?: string;
  extractedText?: string;
  previewUrl?: string;
  assetUrl?: string;
  scanStatus: 'scanning' | 'verified' | 'error';
  securityNote?: string;
}

export interface GeneratedMediaItem {
  id: string;
  url: string;
  prompt: string;
  name: string;
  mimeType: string;
  aspectRatio?: '1:1' | '16:9' | '4:3' | '3:4' | '9:16';
  createdAt: string;
}

export interface ToolStepSummary {
  tool: string;
  detail: string;
  status: 'done' | 'skipped';
}

export type AIWorkspaceMode = 'build' | 'chat' | 'plan' | 'fix';

export interface AIPlanStep {
  id: string;
  title: string;
  description: string;
  agent?: string;
  files?: string[];
  completed?: boolean;
}

export interface AIImplementationPlan {
  summary?: string;
  projectAnalysis: string;
  requirements: string[];
  architecture: string;
  databaseDesign: string;
  implementationSteps: AIPlanStep[];
  dependencies: string[];
  risks: string[];
  testingStrategy: string;
  affectedFiles: string[];
  status?: 'draft' | 'approved' | 'building' | 'completed';
}

export interface AvailableAIProviderModelDTO {
  id: string;
  provider: 'gemini' | 'deepseek' | 'openrouter' | 'groq';
  providerLabel: string;
  model: string;
  label: string;
  tier: 'fast' | 'balanced' | 'flagship';
  supportsVision: boolean;
  recommended?: boolean;
}

export interface AvailableAIProvidersResponseDTO {
  configured: boolean;
  defaultModelLabel: string;
  models: AvailableAIProviderModelDTO[];
  providers: Array<{
    id: 'gemini' | 'deepseek' | 'openrouter' | 'groq';
    label: string;
    configured: boolean;
  }>;
}

export interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  mode?: AIWorkspaceMode;
  attachments?: PromptAttachment[];
  generatedImages?: GeneratedMediaItem[];
  plan?: string[];
  planSpec?: AIImplementationPlan;
  modifiedFiles?: Array<{
    path: string;
    action: 'create' | 'update' | 'delete';
  }>;
  versionId?: string;
  versionLabel?: string;
  feedback?: 'up' | 'down';
  suggestedFollowUps?: string[];
  toolSteps?: ToolStepSummary[];
  errorDetail?: string;
  tokensUsed?: number;
  creditsCharged?: number;
  executionMode?: AIExecutionMode;
  selectedAgents?: string[];
  executionEvents?: AIExecutionStreamEvent[];
  executionMetrics?: AIExecutionMetrics;
  thoughtText?: string;
  thoughtDurationMs?: number;
  reviewWarnings?: string[];
  agentPipeline?: {
    architectModel: string;
    coderModel: string;
    debuggerModel: string;
    autoFixed: boolean;
    executionMode?: AIExecutionMode;
    complexity?: AITaskComplexity;
    selectedAgents?: string[];
  };
  createdAt: string;
}

export interface ProjectVersion {
  id: string;
  label: string;
  source: 'ai' | 'manual' | 'template';
  createdAt: string;
  files: Record<string, GeneratedFile>;
}

export interface Project {
  id: string;
  userId: string;
  name: string;
  description: string;
  templateId?: string;
  previewImage?: string;
  subdomainSlug?: string;
  publishedAt?: string;
  visibility?: ProjectVisibility;
  linkAccess?: LinkAccessPermission;
  collaborators?: ProjectCollaborator[];
  isShared?: boolean;
  sharedByName?: string;
  sharedByEmail?: string;
  sharedRole?: CollaboratorRole;
  files: Record<string, GeneratedFile>;
  messages: ConversationMessage[];
  versions: ProjectVersion[];
  starred: boolean;
  lastPrompt?: string;
  targetStack?: ProjectStackId;
  targetDatabase?: DatabaseTargetId;
  createdAt: string;
  updatedAt: string;
}

export interface AIUsageRecord {
  id: string;
  userId: string;
  projectId: string;
  projectName: string;
  model: string;
  mode: AIWorkspaceMode;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  creditsUsed: number;
  status: 'success' | 'error';
  createdAt: string;
}

export interface TemplateDefinition {
  id: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  targetUseCase: string;
  previewImage?: string;
  files: Record<string, GeneratedFile>;
}

export interface AIBuildAttachmentInput {
  id: string;
  name: string;
  category: AttachmentCategory;
  mimeType: string;
  base64Data?: string;
  extractedText?: string;
  assetUrl?: string;
}

export interface AIBuildRequest {
  userId?: string;
  userPlanTier?: string;
  projectId?: string;
  prompt: string;
  mode: AIWorkspaceMode;
  projectName: string;
  targetStack?: ProjectStackId;
  targetDatabase?: DatabaseTargetId;
  preferredProvider?: 'gemini' | 'deepseek' | 'openrouter' | 'groq';
  preferredModel?: string;
  approvedPlan?: string;
  existingFiles: Array<{ path: string; content: string }>;
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>;
  attachments?: AIBuildAttachmentInput[];
  selectedElement?: SelectedPreviewElement;
  errorContext?: string;
}

export interface AIFileMutation {
  path: string;
  action: 'create' | 'update' | 'delete';
  content: string;
}

export type AITaskComplexity = 'simple' | 'medium' | 'complex' | 'large';
export type AIExecutionMode =
  | 'chat_only'
  | 'fast_build'
  | 'assisted'
  | 'multi_agent'
  | 'parallel_decomposed';
export type AIExecutionStageId =
  | 'understanding'
  | 'thinking'
  | 'selecting_mode'
  | 'inspecting_files'
  | 'planning'
  | 'writing_code'
  | 'security_check'
  | 'validating'
  | 'fixing_errors'
  | 'completed';

export interface AIExecutionStreamEvent {
  runId: string;
  stage: AIExecutionStageId;
  status: 'active' | 'done' | 'skipped' | 'error';
  message: string;
  timestamp: string;
  detail?: string;
  agent?: string;
  executionMode?: AIExecutionMode;
  thoughtDelta?: string;
  thoughtDurationMs?: number;
}

export interface AIExecutionMetrics {
  totalDurationMs: number;
  agentDurationsMs: Record<string, number>;
  avgModelResponseMs: number;
  modelCallCount: number;
  retryCount: number;
  validationDurationMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  buildStatus: 'running' | 'completed' | 'completed_with_warnings' | 'failed' | 'cancelled';
  lastStage: AIExecutionStageId;
  contextStats?: {
    filesInspected: number;
    totalProjectFiles: number;
    historyCompressed: boolean;
    analysisCacheHit: boolean;
  };
}

export interface AIBuildResponse {
  runId?: string;
  assistantMessage: string;
  plan: string[];
  planSpec?: AIImplementationPlan;
  projectTitle?: string;
  detectedStack?: Exclude<ProjectStackId, 'auto'>;
  files: AIFileMutation[];
  generatedImages?: GeneratedMediaItem[];
  suggestedFollowUps?: string[];
  toolSteps?: ToolStepSummary[];
  validationSummary?: SandboxExecutionResult;
  creditsCharged?: number;
  executionMode?: AIExecutionMode;
  taskComplexity?: AITaskComplexity;
  selectedAgents?: string[];
  executionEvents?: AIExecutionStreamEvent[];
  executionMetrics?: AIExecutionMetrics;
  thoughtText?: string;
  thoughtDurationMs?: number;
  reviewWarnings?: string[];
  intelligence?: AutonomousIntelligenceSnapshot;
  agentPipeline?: {
    architectModel: string;
    coderModel: string;
    debuggerModel: string;
    autoFixed: boolean;
    executionMode?: AIExecutionMode;
    complexity?: AITaskComplexity;
    selectedAgents?: string[];
  };
  usage: {
    model: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface PreviewBundleResult {
  success: boolean;
  previewType?: 'react' | 'static-web' | 'non-browser';
  entryFile?: string;
  code?: string;
  css?: string;
  htmlDocument?: string;
  nonBrowserInfo?: {
    detectedStack: Exclude<ProjectStackId, 'auto'>;
    reason: string;
  };
  errors?: Array<{
    text: string;
    file?: string;
    line?: number;
    column?: number;
  }>;
}

export type ResourceSlug = 'hosting' | 'architecture' | 'payments' | 'connectors';

export type AppRoute =
  | 'dashboard'
  | 'builder'
  | 'deployments'
  | 'projects'
  | 'analytics'
  | 'templates'
  | 'integrations'
  | 'usage'
  | 'plans'
  | 'settings'
  | 'help'
  | 'profile'
  | 'privacy'
  | 'terms'
  | 'solutions'
  | 'capabilities'
  | 'community'
  | 'resources'
  | 'pricing'
  | 'security'
  | 'founder-guide'
  | 'verify-invite'
  | 'admin-login'
  | 'admin';

export type PlatformRole = 'super_admin' | 'admin' | 'support' | 'user';

export interface AdminUserRecord {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  workspaceName: string;
  region: string;
  planTier: string;
  creditsBalance: number;
  monthlyCreditsLimit: number;
  topUpCredits: number;
  status: 'active' | 'suspended';
  watermarkOverride: WatermarkOverride;
  templatesEnabled: boolean;
  role: PlatformRole;
  lastActiveAt: string | null;
  createdAt: string | null;
}

export interface PlanTierEntry {
  credits: number;
  monthlyUsd: number;
}

export interface PlanConfigDTO {
  id: string;
  name: string;
  subtitle: string;
  monthlyPriceUsd: number;
  defaultMonthlyCredits: number;
  features: string[];
  tiers: PlanTierEntry[];
  highlighted: boolean;
  updatedAt?: string | null;
}

export interface PlatformTemplateSummary {
  id: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  targetUseCase: string;
  previewImage: string;
  files?: Record<string, GeneratedFile>;
  filesCount?: number;
  isActive: boolean;
  updatedAt?: string | null;
}

export interface AIConfigSummary {
  activeModel: string;
  fallbackModel: string;
  freeTierModel: string;
  proTierModel: string;
  architectModel: string;
  coderModel: string;
  debuggerModel: string;
  multiAgentEnabled: boolean;
  defaultWatermarkEnabled: boolean;
  watermarkTargetUrl?: string | null;
  hasEnvKey: boolean;
  hasOverrideKey: boolean;
  keySource: 'database_override' | 'environment_secret' | 'unconfigured';
  maskedKey: string;
  hasOpenrouterKey: boolean;
  maskedOpenrouterKey: string;
  hasDeepseekKey: boolean;
  maskedDeepseekKey: string;
  hasGroqKey: boolean;
  maskedGroqKey: string;
  maxTokensPerRequest: number;
  dailyFreeCredits: number;
  maintenanceMode: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface AuditLogEntry {
  id: number;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

export interface AdminSessionInfo {
  uid: string;
  email: string;
  fullName: string;
  role: PlatformRole;
  authMethod: 'firebase_oauth' | 'admin_password';
  twoFactorEnabled: boolean;
}

export type AnalyticsDateRange = '7d' | '30d' | '90d' | 'custom';

export interface AnalyticsOverviewDTO {
  dataMode: 'live' | 'demo_preview';
  range: AnalyticsDateRange;
  projectId: string;
  totalVisits: number;
  uniqueVisitors: number;
  pageViews: number;
  avgDurationSec: number;
  bounceRatePct: number;
  deltas: {
    visitsPct: number;
    uniquePct: number;
    pageViewsPct: number;
    durationPct: number;
    bouncePct: number;
  };
  series: {
    daily: Array<{ label: string; visits: number; unique: number }>;
    weekly: Array<{ label: string; visits: number; unique: number }>;
    monthly: Array<{ label: string; visits: number; unique: number }>;
  };
  sources: Array<{ name: string; visitors: number; percentage: number; color: string }>;
  topPages: Array<{ url: string; views: number; percentage: number }>;
  devices: Array<{ name: string; count: number; percentage: number; color: string }>;
  countries: Array<{ code: string; name: string; flag: string; visitors: number; percentage: number }>;
  liveVisitors: {
    onlineNow: number;
    activitySeries: Array<{ label: string; active: number }>;
  };
  platformSummary: {
    totalRegisteredUsers: number;
    totalPublishedProjects: number;
    platformVisits: number;
    estimatedMrrUsd: number;
  };
}

export interface AdminAnalyticsDTO {
  totalUsers: number;
  activeUsers: number;
  newRegistrations: number;
  projectsCreated: number;
  publishedProjects: number;
  aiGenerations: number;
  apiUsageTokens: number;
  subscriptionRevenueUsd: number;
  mrrUsd: number;
  totalReferralsRewarded: number;
  totalReferralCreditsIssued: number;
  growthSeries: Array<{ label: string; users: number; visits: number; revenueUsd: number }>;
  planBreakdown: Array<{ plan: string; users: number; mrrUsd: number }>;
  recentDeployments: Array<{
    slug: string;
    title: string;
    ownerUid: string;
    visitsCount: number;
    publishedAt: string;
  }>;
}

export type DeploymentFramework = 'auto' | 'react-vite' | 'react' | 'vite' | 'html-css-js';
export type DeploymentEnvironment = 'local_dev' | 'vps_production';
export type DeploymentRunStatus = 'queued' | 'validating' | 'building' | 'ready' | 'failed' | 'deleted';
export type SslProvisioningStatus = 'not_configured' | 'pending_dns' | 'active';

export interface DeploymentLogEntry {
  step: number;
  stage: string;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
  timestamp: string;
}

export interface ProjectValidationSummary {
  valid: boolean;
  framework: Exclude<DeploymentFramework, 'auto'>;
  entryFile: string | null;
  filesAnalyzed: number;
  totalBytes: number;
  hasPackageJson: boolean;
  hasIndexHtml: boolean;
  hasCss: boolean;
  warnings: string[];
  errors: string[];
}

export interface ProjectBuildConfigDTO {
  projectId: string;
  slug: string;
  framework: DeploymentFramework;
  detectedFramework: Exclude<DeploymentFramework, 'auto'>;
  buildCommand: string;
  installCommand: string;
  outputDirectory: string;
  rootDirectory: string;
  nodeVersion: string;
  customDomain: string | null;
  customDomainVerified: boolean;
  autoSslEnabled: boolean;
  environmentMode: DeploymentEnvironment;
  runtimeType: 'static' | 'node';
  hostingPlan: 'starter' | 'pro' | 'scale';
  cpuLimit: string;
  memoryLimitMb: number;
  timeoutSec: number;
  dbProvisioned: boolean;
  envVarKeys: Array<{ key: string; isSecret: boolean }>;
  updatedAt: string;
}

export interface DeploymentRunDTO {
  id: string;
  projectId: string;
  ownerUid: string;
  slug: string;
  versionNumber: number;
  title: string;
  environment: DeploymentEnvironment;
  status: DeploymentRunStatus;
  triggerType: 'manual' | 'redeploy' | 'rollback';
  framework: string;
  buildCommand: string;
  outputDirectory: string;
  filesCount: number;
  bundleSizeBytes: number;
  durationMs: number;
  deploymentCreditsUsed: number;
  liveUrl: string | null;
  localPreviewUrl: string;
  futureDomainUrl: string;
  customDomain: string | null;
  sslStatus: SslProvisioningStatus;
  logs: DeploymentLogEntry[];
  validation: ProjectValidationSummary | null;
  artifactChecksum: string | null;
  errorMessage: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface DeploymentInfrastructureStatusDTO {
  vpsConfigured: boolean;
  vpsHostingEnabled: boolean;
  cloudflareConfigured: boolean;
  dockerSandboxReady: boolean;
  nginxTemplatesReady: boolean;
  hostingBaseDomain: string;
  mode: 'local_development' | 'vps_production';
  noticeMessage: string;
  limits: {
    maxCpuCores: string;
    maxMemoryMb: number;
    maxBuildTimeoutSec: number;
    maxFilesPerDeploy: number;
    maxBundleMb: number;
  };
  supportedFrameworks: Array<{ id: Exclude<DeploymentFramework, 'auto'>; label: string; defaultOutputDir: string }>;
}

export type AccurateDeploymentStatus =
  | 'Preview Ready'
  | 'Building'
  | 'Deploying'
  | 'Published'
  | 'Failed'
  | 'SSL Pending'
  | 'DNS Pending'
  | 'Unpublished'
  | 'Suspended';

export interface SlugAvailabilityDTO {
  requestedSlug: string;
  normalizedSlug: string;
  available: boolean;
  reserved: boolean;
  reason: string | null;
  suggestedSlug: string;
  alternatives: string[];
}

export interface ProductionUrlVerificationDTO {
  url: string;
  hostname: string;
  verified: boolean;
  dnsResolved: boolean;
  resolvedIps: string[];
  httpStatus: number | null;
  httpsReachable: boolean;
  sslActive: boolean;
  accurateStatus: AccurateDeploymentStatus;
  checkedAt: string;
  message: string;
}

export interface CustomDomainVerificationDTO {
  domain: string;
  projectId: string;
  verified: boolean;
  verificationToken: string;
  txtRecordHost: string;
  txtRecordValue: string;
  cnameTarget: string;
  dnsMatched: boolean;
  conflictProjectId?: string | null;
  sslStatus: SslProvisioningStatus;
  message: string;
  checkedAt: string;
}

export interface PublishedDeploymentDTO {
  slug: string;
  projectId: string;
  title: string;
  livePath: string;
  subdomainAlias: string;
  filesCount: number;
  visitsCount: number;
  status: 'active' | 'suspended' | 'unpublished';
  isFeatured: boolean;
  deployEngine: 'selvix_local_dev' | 'selvix_vps';
  activeRunId?: string | null;
  framework?: string;
  externalUrl?: string | null;
  customDomain?: string | null;
  showWatermark: boolean;
  publishedAt: string;
  updatedAt: string;
}

export interface AdminDeploymentRecord extends PublishedDeploymentDTO {
  ownerUid: string;
  ownerEmail?: string;
  sourceFiles?: Array<{ path: string; content: string }> | null;
}

export interface IntegrationConfigSummary {
  azampayEnabled: boolean;
  hasAzampayKey: boolean;
  maskedAzampayKey: string;
  selcomEnabled: boolean;
  hasSelcomKey: boolean;
  maskedSelcomKey: string;
  flutterwaveEnabled: boolean;
  hasFlutterwaveKey: boolean;
  maskedFlutterwaveKey: string;
  stripeEnabled: boolean;
  hasStripeKey: boolean;
  maskedStripeKey: string;
  paypalEnabled: boolean;
  hasPaypalKey: boolean;
  maskedPaypalKey: string;
  palmpesaEnabled: boolean;
  hasPalmpesaKey: boolean;
  maskedPalmpesaKey: string;
  hasPalmpesaSigningSecret: boolean;
  maskedPalmpesaSigningSecret: string;
  whatsappMerchantPhone: string;
  whatsappEnabled: boolean;
  gatewayRules: Record<PaymentGatewayId, GatewayCapabilityConfig>;
  vpsHostingEnabled: boolean;
  vpsHost: string;
  vpsAgentUrl: string;
  hasVpsAgentSecret: boolean;
  maskedVpsAgentSecret: string;
  vpsDockerImage: string;
  hasCloudflareToken: boolean;
  maskedCloudflareToken: string;
  cloudflareZoneId: string;
  hostingBaseDomain: string;
  hasGithubOauth: boolean;
  maskedGithubOauth: string;
  githubClientId?: string;
  hasGoogleOauth?: boolean;
  maskedGoogleOauth?: string;
  googleClientId?: string;
  hasSupabaseOauth: boolean;
  maskedSupabaseOauth: string;
  cpanelHost: string;
  cpanelUsername: string;
  hasCpanelToken: boolean;
  maskedCpanelToken: string;
  hasResendKey: boolean;
  maskedResendKey: string;
  supportEmail: string;
  primaryDomain: string;
  wildcardDomain: string;
  keySources?: Record<string, 'database' | 'env' | 'none'>;
  unreadableKeys?: Record<string, boolean>;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export type PaymentGatewayId = 'palmpesa' | 'azampay' | 'selcom' | 'flutterwave' | 'stripe' | 'paypal';
export type PaymentMethodCategory = 'mobile_money' | 'card' | 'whatsapp';

export interface GatewayCapabilityConfig {
  enabled: boolean;
  supportedCountries: string[];
  supportsMobileMoney: boolean;
  supportsCard: boolean;
}

export interface PaymentCountryOption {
  code: string;
  name: string;
  flag: string;
  currency: 'TZS' | 'KES' | 'UGX' | 'USD' | 'EUR';
  usdRate: number;
  region: 'east_africa' | 'africa' | 'international';
}

export interface AvailablePaymentGatewayDTO {
  id: PaymentGatewayId;
  label: string;
  description: string;
  supportsMobileMoney: boolean;
  supportsCard: boolean;
  supportedCountries: string[];
  mobileNetworks: string[];
}

export interface PublicPaymentMethodsDTO {
  detectedCountryCode: string;
  selectedCountryCode: string;
  detectionSource: 'ip_header' | 'ip_lookup' | 'accept_language' | 'manual' | 'fallback';
  selectedCountry: PaymentCountryOption;
  countries: PaymentCountryOption[];
  availableGateways: AvailablePaymentGatewayDTO[];
  mobileMoneyNetworks: string[];
  hasMobileMoney: boolean;
  hasCardPayment: boolean;
  hasAutomatedGateway: boolean;
  whatsappAvailable: boolean;
  whatsappMerchantPhone: string;
  palmpesaEnabled: boolean;
  azampayEnabled: boolean;
  selcomEnabled: boolean;
  flutterwaveEnabled: boolean;
  stripeEnabled: boolean;
  paypalEnabled: boolean;
  vpsProductionReady: boolean;
  hostingBaseDomain: string;
}

export interface PaymentTransactionDTO {
  id: number;
  userUid: string;
  userEmail: string;
  customerName?: string | null;
  market: 'local_tz' | 'international' | string;
  provider: string;
  currency: string;
  amount: number;
  planTier: string;
  creditsAdded: number;
  phoneNumber?: string | null;
  status: 'pending' | 'completed' | 'failed';
  reference: string;
  externalOrderId?: string | null;
  providerReference?: string | null;
  providerChannel?: string | null;
  providerStatus?: string | null;
  failureReason?: string | null;
  lastEventId?: string | null;
  statusUrl?: string | null;
  fulfilledAt?: string | null;
  updatedAt?: string | null;
  createdAt: string;
}

export interface PaymentRevenueBucketDTO {
  tzs: number;
  usd: number;
  usdEquivalent: number;
  count: number;
}

export interface PaymentRevenueSummaryDTO {
  today: PaymentRevenueBucketDTO;
  lastWeek: PaymentRevenueBucketDTO;
  thisMonth: PaymentRevenueBucketDTO;
  allTime: PaymentRevenueBucketDTO;
}

export interface ReferralSettingsDTO {
  enabled: boolean;
  referrerRewardCredits: number;
  inviteeBonusCredits: number;
  requireFirstAiUse: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface ReferralRecordDTO {
  id: number;
  referralCode: string;
  referrerUid: string;
  referredUid: string;
  referredEmail: string;
  status: 'pending' | 'rewarded' | 'blocked';
  rewardCredits: number;
  inviteeBonusGranted: number;
  fraudFlag?: string | null;
  createdAt: string;
  qualifiedAt?: string | null;
  rewardedAt?: string | null;
}

export interface ReferralSummaryDTO {
  code: string;
  settings: ReferralSettingsDTO;
  stats: {
    totalInvitations: number;
    successfulReferrals: number;
    pendingReferrals: number;
    earnedCredits: number;
  };
  history: ReferralRecordDTO[];
}

export interface AdminProjectRecord {
  projectId: string;
  ownerUid: string;
  ownerEmail: string;
  ownerPlanTier: string;
  name: string;
  subdomainSlug: string;
  filesCount: number;
  watermarkOverride: WatermarkOverride;
  effectiveWatermark: boolean;
  deploymentSlug: string | null;
  deploymentStatus: 'active' | 'suspended' | null;
  visitsCount: number;
  updatedAt: string | null;
  createdAt: string | null;
}

export interface WatermarkEntitlementDTO {
  planTier: string;
  creditsBalance: number;
  userWatermarkOverride: WatermarkOverride;
  projectWatermarkOverride: WatermarkOverride;
  globalWatermarkEnabled: boolean;
  showWatermark: boolean;
  templatesEnabled: boolean;
  canRemoveByPlan: boolean;
  requiresPlanUsd: number;
}

export interface DomainConfigDTO {
  studioDomain: string;
  publishDomain: string;
  supportEmail: string;
  studioUrl: string;
  publishBaseUrl: string;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface DnsInstructionRecord {
  id: string;
  purpose: 'studio' | 'published_apps' | 'wildcard' | 'verification';
  label: string;
  recordType: 'A' | 'CNAME' | 'TXT';
  host: string;
  value: string;
  ttl: string;
  note: string;
}

export interface DomainHealthCheckDTO {
  domain: string;
  role: 'studio' | 'publish' | 'custom';
  checkedAt: string;
  dnsStatus: 'connected' | 'partial' | 'unconfigured' | 'error';
  dnsResolvedIps: string[];
  dnsCnameTargets: string[];
  dnsError?: string | null;
  httpReachable: boolean;
  httpStatusCode?: number | null;
  sslStatus: 'valid' | 'expiring_soon' | 'invalid' | 'unavailable';
  sslIssuer?: string | null;
  sslSubject?: string | null;
  sslValidFrom?: string | null;
  sslValidTo?: string | null;
  sslDaysRemaining?: number | null;
  sslMatchesDomain: boolean;
  sslError?: string | null;
}

export interface AdminDomainManagementDTO {
  config: DomainConfigDTO;
  dnsInstructions: DnsInstructionRecord[];
  appHostTarget: string;
  vpsHostTarget: string;
}

export type LegalDocumentId = 'privacy' | 'terms';

export interface LegalDocumentDTO {
  id: LegalDocumentId;
  title: string;
  subtitle: string;
  lastUpdatedLabel: string;
  contentMarkdown: string;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface LegalDocumentsBundleDTO {
  privacy: LegalDocumentDTO;
  terms: LegalDocumentDTO;
}

export interface CustomerStoryMetricDTO {
  value: string;
  label: string;
}

export interface CustomerStoryDTO {
  id: string;
  company: string;
  headline: string;
  summary: string;
  beforeText: string;
  outcomeText: string;
  imageUrl: string;
  metrics: CustomerStoryMetricDTO[];
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export type WorkspaceIntegrationAuthType = 'google_oauth' | 'api_key' | 'webhook';
export type GoogleWorkspaceServiceType = 'gmail' | 'drive' | 'sheets' | 'calendar';

export type ConnectorEnvironment = 'sandbox' | 'live';
export type ConnectorAccessScope = 'workspace' | 'private' | 'restricted';
export type ConnectorApprovalMode = 'ask' | 'always_allow' | 'read_only';

export interface WorkspaceIntegrationCatalogItemDTO {
  id: string;
  name: string;
  category: string;
  authType: WorkspaceIntegrationAuthType;
  googleService: GoogleWorkspaceServiceType | null;
  description: string;
  logoUrl: string;
  brandColor: string;
  apiKeyLabel: string;
  apiKeyPlaceholder: string;
  docsUrl?: string;
  termsUrl?: string;
  pricingUrl?: string;
  providerRulesUrl?: string;
  credentialsUrl?: string;
  createdByLabel?: string;
  createdByUrl?: string;
  limitationsText?: string;
  usesCredits?: boolean;
  supportsEnvironment?: boolean;
  isRecommended: boolean;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface UserIntegrationConnectionDTO {
  id: string;
  integrationId: string;
  customName?: string | null;
  customCategory?: string | null;
  customDescription?: string | null;
  customLogoUrl?: string | null;
  customEndpointUrl?: string | null;
  authType: WorkspaceIntegrationAuthType;
  status: 'connected' | 'disconnected';
  accountLabel: string;
  maskedSecret: string;
  environment?: ConnectorEnvironment;
  publicClientId?: string | null;
  accessScope?: ConnectorAccessScope;
  approvalMode?: ConnectorApprovalMode;
  linkedProjectIds?: string[];
  creditsUsed30d?: number;
  connectedAt: string;
  updatedAt: string;
}

export interface ProjectInvitationDTO {
  id: string;
  projectId: string;
  projectName: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  inviteeEmail: string;
  inviteeName: string;
  inviteeUid?: string | null;
  role: CollaboratorRole;
  status: 'pending' | 'verified' | 'revoked';
  verifyUrl?: string;
  expiresAt: string;
  verifiedAt?: string | null;
  createdAt: string;
}

export type SolutionMockupVariant =
  | 'renewal-radar'
  | 'feedback-hub'
  | 'design-system'
  | 'commerce-pos'
  | 'ops-metrics'
  | 'portal-records';

export interface SolutionShowcaseCardDTO {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  promptTemplate?: string;
  mockupVariant?: SolutionMockupVariant;
}

export interface SolutionTrustedCompanyDTO {
  id: string;
  name: string;
  logoUrl?: string;
  glyph?: string;
}

export interface SolutionSecurityItemDTO {
  id: string;
  icon: 'lock' | 'shield' | 'database' | 'key';
  title: string;
  description: string;
  imageUrl?: string;
}

export interface SolutionPageDTO {
  slug: string;
  menuLabel: string;
  menuDescription: string;
  isActive: boolean;
  sortOrder: number;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  primaryCtaText: string;
  secondaryCtaText: string;
  heroImageUrl: string;
  heroLeftTopImageUrl?: string;
  heroLeftBottomImageUrl?: string;
  heroRightTopImageUrl?: string;
  heroRightBottomImageUrl?: string;
  trustedHeading: string;
  trustedCompanies: SolutionTrustedCompanyDTO[];
  showcaseCards: SolutionShowcaseCardDTO[];
  workflowBuildTitle: string;
  workflowBuildDescription: string;
  workflowBuildPromptPlaceholder: string;
  workflowBuildImageUrl: string;
  workflowRunTitle: string;
  workflowRunDescription: string;
  workflowGovernTitle: string;
  workflowGovernDescription: string;
  connectorsHeading: string;
  connectorsCtaText: string;
  connectorsImageUrl: string;
  securityHeading: string;
  securityItems: SolutionSecurityItemDTO[];
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface LandingMarqueeBrandDTO {
  id: string;
  name: string;
  glyph: string;
  logoUrl: string;
  isActive: boolean;
  sortOrder: number;
}

export interface LandingMarqueeConfigDTO {
  heading: string;
  brands: LandingMarqueeBrandDTO[];
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export type LandingStackBadgeTone = 'ready' | 'available';

export type LandingStackAccentTheme =
  | 'sky'
  | 'violet'
  | 'indigo'
  | 'mint'
  | 'lavender'
  | 'azure'
  | 'rose'
  | 'cyan'
  | 'cobalt';

export interface LandingStackItemDTO {
  id: string;
  name: string;
  subtitle: string;
  badgeText: string;
  badgeTone: LandingStackBadgeTone;
  iconKey: string;
  logoUrl: string;
  accentTheme: LandingStackAccentTheme;
  targetAction?: string;
  isActive: boolean;
  sortOrder: number;
}

export interface LandingStackConfigDTO {
  heading: string;
  subheading: string;
  footerTitle: string;
  footerSubtitle: string;
  items: LandingStackItemDTO[];
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface StackStudioLogosConfigDTO {
  stackLogos: Record<string, string>;
  databaseLogos: Record<string, string>;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface SocialMediaLinksDTO {
  x?: string;
  instagram?: string;
  facebook?: string;
  youtube?: string;
  linkedin?: string;
  tiktok?: string;
  website?: string;
}

export interface EmailBrandingConfigDTO {
  companyName: string;
  companyAddress: string;
  footerTagline: string;
  verifiedBadgeEnabled: boolean;
  socialLinks: SocialMediaLinksDTO;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface EmailCampaignRecordDTO {
  id: string;
  subject: string;
  heading: string;
  recipientMode: 'all' | 'selected';
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  imageUrl?: string;
  sentBy: string;
  createdAt: string;
}

export interface AdminEmailRecipientSummary {
  uid: string;
  email: string;
  fullName: string;
  planTier: string;
  status?: string;
}

export interface AdminEmailCenterDataDTO {
  branding: EmailBrandingConfigDTO;
  deliveryStatus: {
    configured: boolean;
    provider: 'smtp' | 'resend' | 'none';
    fromAddress: string;
  };
  users: AdminEmailRecipientSummary[];
  campaigns: EmailCampaignRecordDTO[];
}

export type InAppNotificationKind = 'welcome' | 'announcement' | 'system' | 'personal';

export interface NotificationSoundSettingsDTO {
  soundEnabled: boolean;
  ringtoneAssetId: string | null;
  ringtoneName: string | null;
  ringtoneMimeType: string | null;
  ringtoneUrl: string | null;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface UserNotificationItemDTO {
  id: string;
  title: string;
  message: string;
  imageUrl: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  kind: InAppNotificationKind;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface UserNotificationsFeedDTO {
  notifications: UserNotificationItemDTO[];
  unreadCount: number;
  soundSettings: NotificationSoundSettingsDTO;
}

export interface AdminNotificationRecordDTO {
  id: string;
  title: string;
  message: string;
  imageUrl: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  kind: InAppNotificationKind;
  targetMode: 'all' | 'selected';
  targetUids: string[];
  recipientCount: number;
  readCount: number;
  createdBy: string;
  createdAt: string;
}

export interface AdminNotificationsOverviewDTO {
  soundSettings: NotificationSoundSettingsDTO;
  notifications: AdminNotificationRecordDTO[];
  users: AdminEmailRecipientSummary[];
}
