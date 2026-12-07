import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Info, Loader2, Plus, ShieldCheck, X } from 'lucide-react';
import { DemoNoticeStrip, ErrorState } from '../components/ui/Primitives';
import { CreateInvestigationInput, InvestigationProfile } from '../types/osint';

interface NewInvestigationPageProps {
  defaultProfile?: InvestigationProfile;
  requireAuthTicketRef?: boolean;
  onSubmit: (input: CreateInvestigationInput) => Promise<void>;
  onCancel: () => void;
}

const DOMAIN_FQDN_REGEX =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

function normalizeDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
}

const PROFILE_OPTIONS: {
  id: InvestigationProfile;
  title: string;
  description: string;
}[] = [
  {
    id: 'full_passive_footprint',
    title: 'Full Passive Footprint',
    description:
      'CT log subdomain discovery, passive DNS/DMARC posture, and authorized email metadata correlation.',
  },
  {
    id: 'dns_and_mail_posture',
    title: 'DNS & Mail Authentication',
    description: 'Passive inspection of MX, SPF, DMARC, CAA, and SOA records without host probing.',
  },
  {
    id: 'certificate_transparency',
    title: 'Certificate Transparency Audit',
    description: 'Enumerates public CT log entries, SAN boundaries, and certificate expiration windows.',
  },
];

const SYNTHESIS_STAGES = [
  'Validating owner authorization scope...',
  'Correlating sample CT logs and passive DNS records...',
  'Constructing evidence-backed exposure graph...',
];

export const NewInvestigationPage: React.FC<NewInvestigationPageProps> = ({
  defaultProfile = 'full_passive_footprint',
  requireAuthTicketRef = false,
  onSubmit,
  onCancel,
}) => {
  const [organizationName, setOrganizationName] = useState('');
  const [targetDomain, setTargetDomain] = useState('');
  const [domainTouched, setDomainTouched] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [authorizedEmails, setAuthorizedEmails] = useState<string[]>([]);
  const [profile, setProfile] = useState<InvestigationProfile>(defaultProfile);
  const [authorizationRef, setAuthorizationRef] = useState('');
  const [scopeNotes, setScopeNotes] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [stageIndex, setStageIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setProfile(defaultProfile);
  }, [defaultProfile]);

  const normalizedDomain = useMemo(() => normalizeDomain(targetDomain), [targetDomain]);
  const isDomainValid = useMemo(
    () => normalizedDomain.length > 0 && DOMAIN_FQDN_REGEX.test(normalizedDomain),
    [normalizedDomain]
  );

  useEffect(() => {
    if (!submitting) {
      setStageIndex(0);
      return;
    }
    const timer = window.setInterval(() => {
      setStageIndex((prev) => (prev + 1 < SYNTHESIS_STAGES.length ? prev + 1 : prev));
    }, 220);
    return () => window.clearInterval(timer);
  }, [submitting]);

  const handleAddEmail = () => {
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setErrorMessage('Enter a valid authorized email address format (e.g., security@domain.example).');
      return;
    }
    if (!authorizedEmails.includes(trimmed)) {
      setAuthorizedEmails((prev) => [...prev, trimmed]);
    }
    setEmailInput('');
    setErrorMessage(null);
  };

  const handleRemoveEmail = (email: string) => {
    setAuthorizedEmails((prev) => prev.filter((item) => item !== email));
  };

  const handleFillSample = () => {
    setOrganizationName('Helios Robotics Demo');
    setTargetDomain('helios-robotics.example');
    setDomainTouched(true);
    setAuthorizedEmails(['security@helios-robotics.example', 'noc@helios-robotics.example']);
    setAuthorizationRef('AUTH-DEMO-2026-0815');
    setScopeNotes(
      'Sample authorized passive reconnaissance baseline for external domain and NOC aliases.'
    );
    setConsentConfirmed(true);
    setErrorMessage(null);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDomainTouched(true);
    setSubmitAttempted(true);
    setErrorMessage(null);

    const pendingEmail = emailInput.trim().toLowerCase();
    if (pendingEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(pendingEmail)) {
      setErrorMessage('The email address currently typed in the email field is invalid.');
      return;
    }

    const combinedEmails =
      pendingEmail && !authorizedEmails.includes(pendingEmail)
        ? [...authorizedEmails, pendingEmail]
        : authorizedEmails;

    if (!isDomainValid) {
      setErrorMessage(
        'Enter a valid fully qualified domain name without protocols or paths (e.g., meridian-cloud.example).'
      );
      return;
    }
    if (requireAuthTicketRef && !authorizationRef.trim()) {
      setErrorMessage('Workspace policy requires an Authorization Ticket / Reference ID.');
      return;
    }
    if (!consentConfirmed) {
      setErrorMessage('You must confirm explicit owner authorization before initiating an investigation.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        targetDomain: normalizedDomain,
        authorizedEmails: combinedEmails,
        organizationName,
        profile,
        authorizationRef,
        scopeNotes,
        consentConfirmed,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to create demo investigation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Editorial Masthead */}
      <div className="pb-4 border-b border-[#383A30]">
        <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C7FF35]">
          02 · AUTHORIZED INTAKE
        </div>
        <h1 className="mt-1.5 text-2xl sm:text-3xl font-display font-bold tracking-tight text-[#F4F4E9]">
          Configure Passive OSINT Investigation
        </h1>
        <p className="mt-1 text-xs text-[#A5A79B]">
          Define authorized domain and email scope for passive footprint correlation and Exposure DNA mapping.
        </p>
      </div>

      <DemoNoticeStrip context="Submitting this form synthesizes a local DEMO investigation record. No external hosts are contacted or scanned." />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Column */}
        <form
          onSubmit={handleFormSubmit}
          className="lg:col-span-8 rounded-[4px] border border-[#383A30] border-t-2 border-t-[#C7FF35] bg-[#191A16] p-6 space-y-6"
          noValidate
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#383A30]">
            <div>
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A5A79B]">
                Scope Parameters
              </span>
              <h2 className="text-base font-display font-bold text-[#F4F4E9] mt-0.5">
                Target &amp; Authorization Attestation
              </h2>
            </div>
            <button
              type="button"
              onClick={handleFillSample}
              disabled={submitting}
              className="px-3 py-1.5 rounded-[4px] border border-[#383A30] bg-[#24251F] text-xs font-mono text-[#F4F4E9] hover:text-[#10110E] hover:bg-[#C7FF35] hover:border-[#C7FF35] disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              Load Sample Inputs
            </button>
          </div>

          {errorMessage && <ErrorState title="Validation Error" message={errorMessage} />}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="target-domain"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2"
              >
                Authorized Target Domain <span className="text-[#C7FF35]">*</span>
              </label>
              <input
                id="target-domain"
                type="text"
                value={targetDomain}
                onChange={(e) => setTargetDomain(e.target.value)}
                onBlur={() => setDomainTouched(true)}
                placeholder="e.g., meridian-cloud.example"
                aria-invalid={domainTouched && !isDomainValid}
                className={`w-full rounded-[4px] border bg-[#10110E] px-3 py-2.5 text-sm font-mono text-[#F4F4E9] placeholder:text-[#76786D] focus:outline-none transition-colors ${
                  domainTouched && !isDomainValid
                    ? 'border-[#FF654F] focus:border-[#FF654F]'
                    : isDomainValid
                    ? 'border-[#C7FF35]/60 focus:border-[#C7FF35]'
                    : 'border-[#383A30] focus:border-[#C7FF35]'
                }`}
                required
              />
              {domainTouched && !isDomainValid ? (
                <p className="mt-1.5 text-[11px] text-[#FF654F]">
                  Enter a valid domain (e.g., organization.example).
                </p>
              ) : isDomainValid && targetDomain.trim() !== normalizedDomain ? (
                <p className="mt-1.5 text-[11px] text-[#C7FF35] font-mono">
                  Normalized target: {normalizedDomain}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="org-name"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2"
              >
                Organization / Asset Owner
              </label>
              <input
                id="org-name"
                type="text"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                placeholder="e.g., Meridian Cloud Systems"
                className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2.5 text-sm text-[#F4F4E9] placeholder:text-[#76786D] focus:border-[#C7FF35] focus:outline-none"
              />
            </div>
          </div>

          {/* Authorized Email Inputs */}
          <div>
            <label
              htmlFor="authorized-email"
              className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2"
            >
              Authorized Email Identifiers (Optional)
            </label>
            <div className="flex gap-2">
              <input
                id="authorized-email"
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddEmail();
                  }
                }}
                placeholder="security@organization.example"
                className="flex-1 rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2.5 text-sm font-mono text-[#F4F4E9] placeholder:text-[#76786D] focus:border-[#C7FF35] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddEmail}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[4px] border border-[#383A30] bg-[#24251F] text-xs font-semibold text-[#F4F4E9] hover:border-[#C7FF35] hover:text-[#C7FF35] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Email
              </button>
            </div>
            {authorizedEmails.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-2">
                {authorizedEmails.map((email) => (
                  <span
                    key={email}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] border border-[#383A30] bg-[#24251F] text-xs font-mono text-[#F4F4E9]"
                  >
                    {email}
                    <button
                      type="button"
                      onClick={() => handleRemoveEmail(email)}
                      aria-label={`Remove ${email}`}
                      className="text-[#A5A79B] hover:text-[#FF654F] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Investigation Profile */}
          <div>
            <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2">
              Passive Collection Profile
            </span>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {PROFILE_OPTIONS.map((opt) => {
                const active = profile === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setProfile(opt.id)}
                    className={`text-left rounded-[4px] border p-3.5 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#C7FF35] bg-[#24251F]'
                        : 'border-[#383A30] bg-[#10110E] hover:border-[#4E5144]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-display font-bold text-[#F4F4E9]">
                        {opt.title}
                      </span>
                      {active && <CheckCircle2 className="w-3.5 h-3.5 text-[#C7FF35] shrink-0" />}
                    </div>
                    <p className="mt-1.5 text-[11px] text-[#A5A79B] leading-relaxed">
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Authorization Ticket & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="auth-ref"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2"
              >
                Authorization Ticket / Reference ID{' '}
                {requireAuthTicketRef && <span className="text-[#C7FF35]">*</span>}
              </label>
              <input
                id="auth-ref"
                type="text"
                value={authorizationRef}
                onChange={(e) => setAuthorizationRef(e.target.value)}
                placeholder="e.g., AUTH-SEC-2026-0412"
                required={requireAuthTicketRef}
                aria-invalid={submitAttempted && requireAuthTicketRef && !authorizationRef.trim()}
                className={`w-full rounded-[4px] border bg-[#10110E] px-3 py-2.5 text-sm font-mono text-[#F4F4E9] placeholder:text-[#76786D] focus:outline-none ${
                  submitAttempted && requireAuthTicketRef && !authorizationRef.trim()
                    ? 'border-[#FF654F] focus:border-[#FF654F]'
                    : 'border-[#383A30] focus:border-[#C7FF35]'
                }`}
              />
              {submitAttempted && requireAuthTicketRef && !authorizationRef.trim() && (
                <p className="mt-1.5 text-[11px] text-[#FF654F]">
                  Authorization ticket reference is required by workspace policy.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="scope-notes"
                className="block font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#A5A79B] mb-2"
              >
                Scope &amp; Engagement Notes
              </label>
              <input
                id="scope-notes"
                type="text"
                value={scopeNotes}
                onChange={(e) => setScopeNotes(e.target.value)}
                placeholder="Quarterly external posture review"
                className="w-full rounded-[4px] border border-[#383A30] bg-[#10110E] px-3 py-2.5 text-sm text-[#F4F4E9] placeholder:text-[#76786D] focus:border-[#C7FF35] focus:outline-none"
              />
            </div>
          </div>

          {/* Consent & Authorization Notice */}
          <div
            className={`rounded-[4px] border p-4 space-y-3 transition-colors ${
              submitAttempted && !consentConfirmed
                ? 'border-[#FF654F] bg-[#FF654F]/8'
                : 'border-[#383A30] bg-[#141511]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#C7FF35] shrink-0 mt-0.5" />
              <div className="text-xs text-[#F4F4E9] leading-relaxed">
                <strong className="font-display font-semibold">
                  Authorized Passive Reconnaissance Notice
                </strong>
                <p className="mt-1 text-[#A5A79B]">
                  GhostTrace performs strictly passive OSINT analysis of publicly available metadata
                  (Certificate Transparency logs, DNS records, and registry data). Active scanning,
                  credential harvesting, and unauthorized probing are prohibited.
                </p>
              </div>
            </div>

            <label className="flex items-start gap-2.5 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(e) => setConsentConfirmed(e.target.checked)}
                className="mt-0.5 rounded-[2px] border-[#4E5144] bg-[#10110E] accent-[#C7FF35]"
              />
              <span className="text-xs text-[#F4F4E9] leading-relaxed">
                I attest that I hold documented authorization from the domain/organization owner to
                investigate{' '}
                <span className="font-mono text-[#C7FF35]">
                  {isDomainValid ? normalizedDomain : 'this target scope'}
                </span>
                .
              </span>
            </label>
            {submitAttempted && !consentConfirmed && (
              <p className="text-[11px] text-[#FF654F]">
                Confirmation of owner authorization is required before starting.
              </p>
            )}
          </div>

          {/* Polished Loading Progress Strip */}
          {submitting && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-[4px] border border-[#C7FF35]/50 bg-[#24251F] p-3.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2.5 text-xs text-[#F4F4E9]">
                <Loader2 className="w-4 h-4 text-[#C7FF35] animate-spin shrink-0" />
                <span>{SYNTHESIS_STAGES[stageIndex]}</span>
              </div>
              <span className="font-mono text-[11px] text-[#C7FF35] tabular-nums whitespace-nowrap">
                DEMO · {stageIndex + 1}/{SYNTHESIS_STAGES.length}
              </span>
            </div>
          )}

          {/* Submit Actions */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-[#383A30]">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="px-4 py-2 rounded-[4px] border border-[#383A30] text-xs font-medium text-[#A5A79B] hover:text-[#F4F4E9] hover:bg-[#24251F] disabled:opacity-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[4px] bg-[#C7FF35] text-[#10110E] text-xs font-semibold hover:bg-[#D7FF6B] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
            >
              {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {submitting ? 'Creating Demo Investigation...' : 'Start Investigation'}
            </button>
          </div>
        </form>

        {/* Guardrails Info Column */}
        <aside className="lg:col-span-4 rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 space-y-5">
          <div>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#A5A79B]">
              Governance Spec
            </span>
            <h2 className="text-sm font-display font-bold text-[#F4F4E9] mt-1">
              Passive OSINT Boundaries
            </h2>
            <p className="text-xs text-[#A5A79B] mt-1 leading-relaxed">
              Designed for defensive security teams, vendor risk reviews, and authorized attack
              surface hygiene.
            </p>
          </div>

          <div className="space-y-3 border-t border-[#383A30] pt-4 text-xs">
            <div>
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#C7FF35]">
                Included Passive Sources
              </div>
              <ul className="mt-2 space-y-1.5 text-[#F4F4E9]">
                <li>· Certificate Transparency SAN logs</li>
                <li>· Passive DNS (A, MX, TXT, SPF, DMARC, CAA)</li>
                <li>· Public ASN &amp; RDAP ownership context</li>
                <li>· Authorized corporate alias exposure signals</li>
              </ul>
            </div>

            <div className="pt-3 border-t border-[#383A30]">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#FF654F]">
                Explicitly Excluded
              </div>
              <ul className="mt-2 space-y-1.5 text-[#A5A79B]">
                <li>· Active port scanning or fuzzing</li>
                <li>· Credential collection or password testing</li>
                <li>· Exploitation or unauthorized access attempts</li>
              </ul>
            </div>
          </div>

          <div className="rounded-[4px] border border-[#383A30] bg-[#10110E] p-3.5 text-xs text-[#A5A79B] flex items-start gap-2.5">
            <Info className="w-4 h-4 text-[#C7FF35] shrink-0 mt-0.5" />
            <span>
              In live deployments, requests route through your server-side NitroStack MCP proxy with
              secrets stored strictly on the backend.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
};
