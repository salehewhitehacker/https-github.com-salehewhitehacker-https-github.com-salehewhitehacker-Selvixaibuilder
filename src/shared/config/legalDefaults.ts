import type {
  DomainConfigDTO,
  LegalDocumentDTO,
  LegalDocumentsBundleDTO,
} from '../types/models.ts';

export const DEFAULT_PRIVACY_DOCUMENT: LegalDocumentDTO = {
  id: 'privacy',
  title: 'Privacy Policy',
  subtitle:
    'How Selvix AI Builder collects, stores, secures, and uses your account, project, payment, and analytics information.',
  lastUpdatedLabel: 'December 2026',
  contentMarkdown: `## 1. Overview & Data Controller
Selvix AI Builder ("Selvix", "we", "our", or "us"), operating at {{STUDIO_DOMAIN}}, provides an AI-powered software creation, code preview, and application hosting workspace. This Privacy Policy explains how we handle personal and workspace data when you visit our website, sign up for an account, generate applications, or publish projects on *.{{PUBLISH_DOMAIN}} or custom domains.

## 2. Information We Collect
We collect only the information needed to deliver a reliable, secure builder and hosting platform:
- **Account & Authentication Details**: Name, email address, workspace name, region, authentication provider identifier (Google, GitHub, Apple, or email/password via Firebase Authentication), and account role.
- **Projects, Prompts & Media Uploads**: Natural-language prompts, generated TypeScript/React/CSS source files, uploaded reference images/documents, and saved project versions.
- **Billing & Payment Metadata**: Selected subscription plan, credit balances, payment provider reference codes, transaction status, currency, and mobile network or card rail used (for example M-Pesa, Mixx by Yas, Airtel Money, HaloPesa, Stripe, or PayPal). We never store full payment card numbers or mobile money PINs on our servers.
- **Workspace Preferences & Localization**: Selected interface language (saved locally in browser storage so all 77 supported languages remain consistent across visits) and appearance preferences.
- **Aggregated Analytics & Security Logs**: Daily rotating SHA-256 hashed visitor telemetry, device category, country code, page path, and administrative audit logs protecting workspace integrity.

## 3. How We Use Your Information
- Provisioning your workspace, saving generated files, and bundling downloadable Universal Web (.zip) packages.
- Executing AI code generation, architecture planning, and error auto-fixing workflows via configured AI model providers.
- Processing credit top-ups, plan upgrades, and watermark entitlement checks.
- Detecting abuse, preventing duplicate referral fraud, enforcing domain/SSL checks, and maintaining immutable administrative audit trails.
- Sending essential account notices, password reset messages, and support replies from {{SUPPORT_EMAIL}}.

## 4. Security, Encryption & Row-Level Isolation
- **PostgreSQL Row-Level Security (RLS)**: Workspace records, project metadata, and credit balances are isolated at the database policy level so unauthorized users cannot access another user's private records.
- **Encrypted Credentials & Secrets**: Platform API keys and OAuth tokens are encrypted at rest on the server and never exposed to public client bundles.
- **Privacy-Preserving Analytics**: Live visitor analytics rotate visitor hashes daily with SHA-256 and never track sensitive keystrokes or private source code contents.

## 5. Ownership of Generated Code & Content
You retain 100% ownership of the source code, designs, and exported ZIP bundles you create inside Selvix AI Builder. We process your prompts and generated files solely to render previews, deploy your sites when requested, and operate your workspace.

## 6. Third-Party Services & Subprocessors
Depending on the features you use, data may be processed through:
- Identity and authentication providers (Firebase Authentication, Google, GitHub, Apple).
- Configured AI inference services to fulfill your build prompts.
- Configured regional and international payment gateways active in your selected country.

## 7. Data Retention & Your Rights
You may access, update, export, or request deletion of your workspace profile and local project data at any time. To request account deletion, data export, or corrections to server-stored records, contact our privacy team at {{SUPPORT_EMAIL}}.

## 8. Cookies & Local Storage
Selvix AI Builder uses minimal browser storage solely to remember your session state, theme preference, active projects, and selected UI language. We do not sell personal data or run third-party behavioral advertising trackers.

## 9. Changes to This Policy & Contact
We may update this Privacy Policy as our platform evolves, such as when new custom domain features or payment corridors are added. The latest revision date is displayed at the top of this page. If you have any questions about privacy or data protection, email {{SUPPORT_EMAIL}}.`,
  updatedBy: 'system',
  updatedAt: null,
};

export const DEFAULT_TERMS_DOCUMENT: LegalDocumentDTO = {
  id: 'terms',
  title: 'Terms of Service',
  subtitle:
    'The rules, ownership guarantees, billing policies, and acceptable use terms governing Selvix AI Builder.',
  lastUpdatedLabel: 'December 2026',
  contentMarkdown: `## 1. Acceptance of Terms
By accessing {{STUDIO_DOMAIN}}, creating an account, or using Selvix AI Builder to generate, preview, export, or publish applications, you agree to be bound by these Terms of Service ("Terms"). If you are using Selvix AI Builder on behalf of a company or organization, you confirm that you have authority to bind that organization to these Terms.

## 2. Accounts, Access & Security
- You are responsible for safeguarding your login credentials and for all activity carried out under your workspace account.
- You must provide accurate registration details and refrain from creating multiple fraudulent accounts to abuse starter credits or referral rewards.
- Platform administrators reserve the right to suspend accounts or deployed sites that violate these Terms or pose security risks.

## 3. Ownership of Source Code & Exports
- **Your Code Belongs to You**: You retain full intellectual property ownership of the applications, source code, and Universal Web (.zip) exports you create using Selvix AI Builder.
- **Platform IP**: Selvix AI Builder's brand marks, platform architecture, multi-agent orchestration pipelines, and underlying infrastructure remain the property of Selvix AI Builder.

## 4. Credits, Subscriptions & Payment Gateways
- **Starter & Free Tier Credits**: New accounts receive starter credits to build, preview, and export projects. Error auto-repair (Auto-Fix) and version rollback controls are provided at no extra credit charge unless explicitly stated.
- **Paid Plans & Top-Ups**: Available payment methods (including regional Mobile Money rails such as M-Pesa, Mixx by Yas, Airtel Money, and HaloPesa, as well as supported Card gateways) depend on your selected country and active gateway configuration.
- **No Hidden Lock-In**: You may export your project files as a portable ZIP bundle at any time to host on your own infrastructure, cPanel, VPS, or cloud provider.

## 5. Selvix Attribution Badge & Watermark Policy
- Projects generated or published on the Free tier display the "Built with Selvix AI" attribution badge and Selvix favicon branding on published previews.
- Upgrading to an eligible paid plan (such as Pro, Business, White-Label, or Enterprise) or receiving an authorized administrative override removes the Selvix attribution badge where supported.

## 6. Published Sites, Subdomains & Custom Domains
- When you publish an application on *.{{PUBLISH_DOMAIN}} or link a custom domain, you are solely responsible for the content, privacy notices, payment compliance, and legality of your published application.
- You must not publish malware, phishing pages, deceptive financial scams, copyright-infringing clones, or unlawful content. Violating deployments may be suspended immediately (HTTP 403) without prior notice.

## 7. Acceptable Use Restrictions
You agree not to:
- Attempt to bypass credit limits, rate limits, Row-Level Security policies, or authentication barriers.
- Reverse-engineer, scrape, or stress-test platform APIs or server endpoints without authorization.
- Use generated applications to distribute harmful software, spam, or abusive material.

## 8. AI Output & Service Disclaimers
AI-generated code, layouts, and configurations are provided "as is" and "as available". While Selvix AI Builder includes automated validation, TypeScript checks, and sandbox verification, you remain responsible for reviewing, testing, and securing production code, payment flows, and regulatory compliance before launching to end users.

## 9. Limitation of Liability
To the maximum extent permitted by applicable law, Selvix AI Builder shall not be liable for indirect, incidental, special, or consequential damages, loss of profits, or business interruption arising from your use of generated code, third-party payment rails, or external hosting providers.

## 10. Amendments & Contact Information
We may update these Terms of Service from time to time by publishing the revised version on this page and updating the effective date above. For legal notices, enterprise agreements, billing questions, or abuse reports, contact {{SUPPORT_EMAIL}}.`,
  updatedBy: 'system',
  updatedAt: null,
};

export const DEFAULT_LEGAL_DOCUMENTS: LegalDocumentsBundleDTO = {
  privacy: DEFAULT_PRIVACY_DOCUMENT,
  terms: DEFAULT_TERMS_DOCUMENT,
};

export function interpolateLegalText(
  raw: string,
  domainConfig?: Pick<DomainConfigDTO, 'studioDomain' | 'publishDomain' | 'supportEmail'> | null
): string {
  const studioDomain = domainConfig?.studioDomain || 'selvixtech.online';
  const publishDomain = domainConfig?.publishDomain || studioDomain;
  const supportEmail = domainConfig?.supportEmail || `support@${studioDomain}`;
  return raw
    .replace(/\{\{STUDIO_DOMAIN\}\}/g, studioDomain)
    .replace(/\{\{PUBLISH_DOMAIN\}\}/g, publishDomain)
    .replace(/\{\{SUPPORT_EMAIL\}\}/g, supportEmail);
}

export function interpolateLegalDocument(
  doc: LegalDocumentDTO,
  domainConfig?: Pick<DomainConfigDTO, 'studioDomain' | 'publishDomain' | 'supportEmail'> | null
): LegalDocumentDTO {
  return {
    ...doc,
    title: interpolateLegalText(doc.title, domainConfig),
    subtitle: interpolateLegalText(doc.subtitle, domainConfig),
    lastUpdatedLabel: interpolateLegalText(doc.lastUpdatedLabel, domainConfig),
    contentMarkdown: interpolateLegalText(doc.contentMarkdown, domainConfig),
  };
}
