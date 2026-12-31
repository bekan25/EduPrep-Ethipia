import { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, FileText, FolderOpen, Search } from 'lucide-react';
import { auth } from '../lib/firebase.ts';
import type { TranslationStrings } from '../i18n/translations.ts';
import { getLocalizedField, getSubjectTitle } from '../shared/curriculum.ts';
import type { GradeLevel, Language, ResourceItem, StudyStream, Subject } from '../shared/types.ts';
import { Button, Card, EmptyState, Input, SectionHeader, Select } from './ui/index.ts';

interface ResourcesViewProps {
  lang: Language;
  t: TranslationStrings;
  subjects: Subject[];
  gradeLevel: GradeLevel;
  stream: StudyStream;
}

export function ResourcesView({ lang, t, subjects, gradeLevel, stream }: ResourcesViewProps) {
  const [materials, setMaterials] = useState<ResourceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const user = auth.currentUser;
        if (!user) throw new Error('Please sign in again to view study materials.');
        const token = await user.getIdToken();
        const response = await fetch('/api/resources', { headers: { Authorization: `Bearer ${token}` } });
        const payload = await response.json().catch(() => ({})) as { materials?: ResourceItem[]; error?: string };
        if (!response.ok) throw new Error(payload.error || 'Study materials could not be loaded.');
        if (active) setMaterials(payload.materials || []);
      } catch (error) {
        if (active) setDownloadError(error instanceof Error ? error.message : 'Study materials could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [gradeLevel, stream]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return materials.filter((r) => {
      if (r.gradeLevel !== undefined && r.gradeLevel !== gradeLevel) return false;
      if (r.stream && r.stream !== stream && r.stream !== 'common') return false;
      if (r.publicationStatus && r.publicationStatus !== 'published') return false;
      if (subjectFilter !== 'all' && r.subjectId !== subjectFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!term) return true;
      return (
        r.titleEn.toLowerCase().includes(term) ||
        r.descriptionEn.toLowerCase().includes(term) ||
        r.chapter.toLowerCase().includes(term)
      );
    });
  }, [materials, search, subjectFilter, categoryFilter, gradeLevel, stream]);

  const handleOpenResource = async (resource: ResourceItem) => {
    setDownloadError(null);
    if (resource.resourceUrl && !resource.mimeType) {
      window.open(resource.resourceUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (resource.publicationStatus !== 'published') {
      setDownloadError('This resource has no attached PDF file yet.');
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      setDownloadError('Please sign in again to download this material.');
      return;
    }
    setOpeningId(resource.id);
    try {
      const token = await user.getIdToken();
      const response = await fetch(`/api/resources/${encodeURIComponent(resource.id)}/download`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json().catch(() => ({})) as { url?: string; error?: string };
      if (!response.ok || !payload.url) throw new Error(payload.error || 'Download is temporarily unavailable.');
      const tab = window.open('about:blank', '_blank');
      if (tab) tab.location.href = payload.url;
      else window.location.href = payload.url;
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'Could not open this PDF.');
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <SectionHeader
        title={t.nav.resources}
        subtitle={`Study materials published for Grade ${gradeLevel} · ${stream === 'natural' ? 'Natural Science' : 'Social Science'}.`}
      />

      <Card padding="sm" variant="muted">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
            <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`${t.common.search} resources...`} aria-label="Search resources" className="pl-10" />
          </div>
          <Select aria-label="Filter resource by subject" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} className="w-full sm:w-auto sm:min-w-[170px]">
            <option value="all">{t.common.all} Subjects</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{getSubjectTitle(s, lang)}</option>)}
          </Select>
          <Select aria-label="Filter resource by category" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-full sm:w-auto sm:min-w-[170px]">
            <option value="all">{t.common.all} Categories</option>
            <option value="formula_sheet">Formula Sheets</option>
            <option value="revision_guide">Revision Guides</option>
            <option value="notes">Study Notes</option>
            <option value="practice_pack">Practice Worksheets</option>
          </Select>
        </div>
      </Card>

      {downloadError && <p role="alert" className="rounded-xl bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">{downloadError}</p>}

      {loading ? <Card padding="lg"><p className="text-sm text-[var(--text-muted)]">Loading your study materials...</p></Card> : filtered.length === 0 ? (
        <EmptyState icon={<FolderOpen className="h-6 w-6" aria-hidden="true" />} title={t.common.noResults} description="No published study materials match your grade, stream, and filters yet." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((res) => {
            const titleLoc = getLocalizedField(lang, res.titleEn, res.titleOm, res.titleAm);
            const subj = subjects.find((s) => s.id === res.subjectId);
            const hasFile = Boolean(res.mimeType === 'application/pdf' || res.resourceUrl);
            return (
              <Card key={res.id} variant="interactive" padding="lg" className="flex flex-col justify-between">
                <div>
                  <p className="font-mono text-xs font-medium text-[var(--text-accent)]">
                    {getSubjectTitle(subj, lang)} · {res.chapter} · {res.category.replace('_', ' ')}
                  </p>
                  <h2 className="mt-2 text-base font-bold text-[var(--text-primary)]">{titleLoc.text}</h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">{res.descriptionEn}</p>
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[var(--text-muted)]">
                    {res.gradeLevel && <span className="rounded-full bg-[var(--bg-surface-muted)] px-2 py-1">Grade {res.gradeLevel}</span>}
                    {res.sizeBytes && <span className="rounded-full bg-[var(--bg-surface-muted)] px-2 py-1">{(res.sizeBytes / 1024 / 1024).toFixed(1)} MB PDF</span>}
                    <span className="rounded-full bg-[var(--bg-surface-muted)] px-2 py-1">{res.licenseLabel}</span>
                  </div>
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                  <span className="text-xs text-[var(--text-muted)]">{hasFile ? 'PDF study material' : 'Online resource'}</span>
                  {hasFile && res.downloadAllowed && (
                    <Button variant="secondary" size="sm" disabled={openingId === res.id} onClick={() => void handleOpenResource(res)} leftIcon={res.resourceUrl && !res.storagePath ? <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> : <Download className="h-3.5 w-3.5" aria-hidden="true" />}>
                      {openingId === res.id ? 'Preparing...' : 'Open / Download PDF'}
                    </Button>
                  )}
                  {!hasFile && <span className="inline-flex items-center gap-1 text-xs text-amber-600"><FileText className="h-3.5 w-3.5"/> File not attached</span>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
