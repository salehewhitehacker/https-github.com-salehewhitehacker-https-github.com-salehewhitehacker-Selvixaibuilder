import { auditLogs } from '../../../db/schema.ts';
import { withRlsContext } from '../../../db/index.ts';

export interface AuditActor {
  uid: string;
  email: string;
  role: string;
}

const AUTHORIZED_AUDIT_RLS_ROLES = new Set([
  'super_admin',
  'admin',
  'support',
  'owner_bootstrap',
  'system_auth',
]);

export async function recordAuditLog(
  actor: AuditActor,
  action: string,
  targetType:
    | 'user'
    | 'template'
    | 'plan'
    | 'ai_config'
    | 'auth'
    | 'system'
    | 'referral'
    | 'referral_settings'
    | 'deployment'
    | 'gateway'
    | 'payment'
    | 'deploy_engine'
    | 'project'
    | 'watermark'
    | 'legal_document'
    | 'customer_story'
    | 'workspace_integration'
    | 'solution_page'
    | 'landing_marquee'
    | 'landing_stack'
    | 'stack_studio_logos'
    | 'email_branding'
    | 'email_campaign'
    | 'notification_settings'
    | 'in_app_notification'
    | 'ai_budget'
    | 'support_ticket'
    | 'coupon'
    | 'announcement'
    | 'feature_flag'
    | 'backup'
    | 'security_event'
    | 'security_state'
    | 'admin_session'
    | 'rbac',
  targetId: string,
  details: Record<string, unknown>,
  ipAddress?: string | null
): Promise<void> {
  try {
    const rlsRole = AUTHORIZED_AUDIT_RLS_ROLES.has(actor.role)
      ? actor.role
      : 'system_auth';

    await withRlsContext(actor.uid || 'system', rlsRole, async (tx) => {
      await tx.insert(auditLogs).values({
        actorUid: actor.uid || 'anonymous',
        actorEmail: actor.email || 'unknown',
        actorRole: actor.role || 'unknown',
        action,
        targetType,
        targetId,
        details,
        ipAddress: ipAddress ?? null,
      });
    });
  } catch (err) {
    console.error('[AuditLog Write Failure]', err);
  }
}
