export type IntelligenceComplexityLevel = 'simple' | 'medium' | 'complex' | 'large';

export interface DeepThinkingAlternative {
  approach: string;
  pros: string;
  cons: string;
  selected: boolean;
}

export interface DeepThinkingAnalysis {
  complexity: IntelligenceComplexityLevel;
  complexityScore: number; // 1-10
  planningDepth: 'minimal' | 'standard' | 'deep';
  skippedHeavyPlanning: boolean;
  summary: string;
  explicitRequirements: string[];
  implicitRequirements: string[];
  alternatives: DeepThinkingAlternative[];
  risks: string[];
  selectedStrategy: string;
  executionPlan: string[];
}

export interface DesignSystemProfile {
  industry: string;
  audience: string;
  typography: {
    headingFont: string;
    bodyFont: string;
    scaleNotes: string;
  };
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    surface: string;
    ink: string;
  };
  layoutStyle: string;
  spacingSystem: string;
  navigationPattern: string;
  responsiveStrategy: string;
  accessibilityNotes: string;
}

export type RequirementStatus = 'implemented' | 'partial' | 'pending';

export interface RequirementChecklistItem {
  id: string;
  label: string;
  category: 'frontend' | 'backend' | 'database' | 'auth' | 'payments' | 'admin' | 'security' | 'seo';
  priority: 'core' | 'recommended';
  status: RequirementStatus;
  evidenceFiles: string[];
  notes?: string;
}

export interface KnownBugEntry {
  id: string;
  summary: string;
  affectedFiles: string[];
  source: 'validation' | 'security' | 'manual' | 'self_healing';
  status: 'open' | 'resolved';
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface BuildHistoryEntry {
  runId: string;
  timestamp: string;
  mode: string;
  summary: string;
  filesChanged: number;
  validationPassed: boolean;
  autoHealed: boolean;
  tokensUsed: number;
  estimatedCostUsd: number;
  durationMs: number;
}

export interface ProjectResourceSummary {
  totalRuns: number;
  totalTokens: number;
  totalEstimatedCostUsd: number;
  totalRetries: number;
  avgBuildDurationMs: number;
  totalStorageBytes: number;
  lastUpdatedAt: string;
}

export interface ProjectMemoryDTO {
  projectId: string;
  ownerUid: string;
  architectureSummary: string;
  techStack: string;
  fileStructure: string[];
  designSystem: DesignSystemProfile | null;
  implementationDecisions: string[];
  completedFeatures: string[];
  pendingFeatures: string[];
  requirementsChecklist: RequirementChecklistItem[];
  knownBugs: KnownBugEntry[];
  userRequirements: string[];
  buildHistory: BuildHistoryEntry[];
  resourceSummary: ProjectResourceSummary;
  lastInspectedAt: string;
  updatedAt: string;
}

export type SecuritySeverity = 'critical' | 'high' | 'medium' | 'low';

export interface SecurityAuditFinding {
  id: string;
  rule: string;
  severity: SecuritySeverity;
  category: 'secrets' | 'auth' | 'database' | 'xss' | 'injection' | 'uploads' | 'access_control' | 'config';
  file: string;
  line?: number;
  message: string;
  remediation: string;
}

export interface SecurityAuditReport {
  scannedFiles: number;
  passed: boolean;
  blocksDeploy: boolean;
  score: number; // 0-100
  counts: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  findings: SecurityAuditFinding[];
  scannedAt: string;
}

export interface QualityCategoryScore {
  category:
    | 'performance'
    | 'accessibility'
    | 'seo'
    | 'responsiveness'
    | 'database'
    | 'maintainability'
    | 'security'
    | 'reliability';
  label: string;
  score: number; // 0-100
  status: 'good' | 'needs_attention' | 'critical';
  evidence: string;
  recommendations: string[];
}

export interface QualityAuditReport {
  overallScore: number; // 0-100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  categories: QualityCategoryScore[];
  evaluatedAt: string;
}

export interface BrowserCheckReport {
  headlessBrowserAvailable: boolean;
  mode: 'headless_browser' | 'static_route_analysis';
  statusNote: string;
  pagesDetected: string[];
  routesDetected: string[];
  internalLinksChecked: number;
  brokenInternalLinks: Array<{ sourceFile: string; target: string; reason: string }>;
  formsDetected: number;
  authFlowsDetected: boolean;
  responsiveClassesPresent: boolean;
  checkedAt: string;
}

export interface SelfHealingAttempt {
  attempt: number;
  errorSummary: string;
  affectedFiles: string[];
  filesPatched: string[];
  resolved: boolean;
  durationMs: number;
}

export interface SelfHealingReport {
  triggered: boolean;
  maxAttempts: number;
  attempts: SelfHealingAttempt[];
  resolved: boolean;
  needsHumanAssistance: boolean;
  escalationReason?: string;
}

export interface ModelRoutingRoleEntry {
  role: 'planning' | 'coding' | 'review' | 'debugging' | 'testing' | 'documentation';
  assignedLabel: string;
  fallbackConfigured: boolean;
  status: 'ready' | 'unavailable';
}

export interface ParallelTaskSummary {
  taskId: string;
  ownerAgent: string;
  dependsOn: string[];
  targetPaths: string[];
  conflictDetected: boolean;
  status: 'completed' | 'skipped' | 'failed';
}

export type ApprovalActionType =
  | 'delete_data'
  | 'production_deploy'
  | 'paid_service'
  | 'billing_change'
  | 'external_comms'
  | 'destructive_db';

export interface ApprovalRequirement {
  type: ApprovalActionType;
  severity: 'warning' | 'critical';
  title: string;
  reason: string;
}

export interface ProjectCheckpointSummary {
  id: string;
  projectId: string;
  label: string;
  source: 'ai' | 'manual' | 'pre_restore' | 'recovery';
  summary: string;
  filesCount: number;
  addedFiles: string[];
  modifiedFiles: string[];
  deletedFiles: string[];
  validationPassed: boolean | null;
  createdAt: string;
}

export interface CompletionReportDTO {
  readyForProduction: boolean;
  featuresCompleted: string[];
  featuresPending: string[];
  pagesCreated: string[];
  backendImplemented: boolean;
  databaseImplemented: boolean;
  buildVerified: boolean;
  securityPassed: boolean;
  testsPassed: number;
  testsFailed: number;
  knownLimitations: string[];
  documentationPresent: boolean;
  generatedAt: string;
}

export interface AutonomousIntelligenceSnapshot {
  deepThinking: DeepThinkingAnalysis;
  designSystem: DesignSystemProfile | null;
  securityAudit: SecurityAuditReport;
  qualityAudit: QualityAuditReport;
  browserCheck: BrowserCheckReport;
  selfHealing: SelfHealingReport;
  requirementsChecklist: RequirementChecklistItem[];
  modelRouting: ModelRoutingRoleEntry[];
  parallelTasks: ParallelTaskSummary[];
  approvalsRequired: ApprovalRequirement[];
  completionReport: CompletionReportDTO;
  checkpointId?: string;
  memoryUpdated: boolean;
  costNotice?: string;
}
