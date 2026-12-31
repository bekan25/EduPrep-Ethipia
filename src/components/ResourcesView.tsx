import { useMemo, useState } from 'react';
import { Download, FolderOpen, Search } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations.ts';
import { getLocalizedField, getSubjectTitle } from '../shared/curriculum.ts';
import type { Language, ResourceItem, Subject } from '../shared/types.ts';
import { Button, Card, EmptyState, Input, SectionHeader, Select } from './ui/index.ts';

interface ResourcesViewProps {
  lang: Language;
  t: TranslationStrings;
  subjects: Subject[];
  resources: ResourceItem[];
}

export function ResourcesView({ lang, t, subjects, resources }: ResourcesViewProps) {
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return resources.filter((r) => {
      if (subjectFilter !== 'all' && r.subjectId !== subjectFilter) return false;
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (!term) return true;
      return (
        r.titleEn.toLowerCase().includes(term) ||
        r.descriptionEn.toLowerCase().includes(term) ||
        r.chapter.toLowerCase().includes(term)
      );
    });
  }, [resources, search, subjectFilter, categoryFilter]);

  const handleDownloadNotes = (res: ResourceItem) => {
    const content = [
      `# ${res.titleEn}`,
      `Subject: ${res.subjectId}`,
      `Chapter: ${res.chapter}`,
      `License: ${res.licenseLabel}`,
      '',
      res.descriptionEn,
      '',
      'Prepared by EduPrep Ethiopia (Independent study resource).',
    ].join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${res.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <SectionHeader
        title={t.nav.resources}
        subtitle="Verified study guides, formula sheets, and open-license practice materials."
      />

      <Card padding="sm" variant="muted">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`${t.common.search} resources...`}
              aria-label="Search resources"
              className="pl-10"
            />
          </div>
          <Select
            aria-label="Filter resource by subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="w-full sm:w-auto sm:min-w-[170px]"
          >
            <option value="all">{t.common.all} Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {getSubjectTitle(s, lang)}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter resource by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full sm:w-auto sm:min-w-[170px]"
          >
            <option value="all">{t.common.all} Categories</option>
            <option value="formula_sheet">Formula Sheets</option>
            <option value="revision_guide">Revision Guides</option>
            <option value="notes">Study Notes</option>
            <option value="practice_pack">Practice Worksheets</option>
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="h-6 w-6" aria-hidden="true" />}
          title={t.common.noResults}
          description="Try clearing your subject or category filters to view all study resources."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((res) => {
            const titleLoc = getLocalizedField(lang, res.titleEn, res.titleOm, res.titleAm);
            const subj = subjects.find((s) => s.id === res.subjectId);
            return (
              <Card
                key={res.id}
                variant="interactive"
                padding="lg"
                className="flex flex-col justify-between"
              >
                <div>
                  <p className="font-mono text-xs font-medium text-[var(--text-accent)]">
                    {getSubjectTitle(subj, lang)} · {res.chapter} ·{' '}
                    {res.category.replace('_', ' ')}
                  </p>
                  <h2 className="mt-2 text-base font-bold text-[var(--text-primary)]">
                    {titleLoc.text}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                    {res.descriptionEn}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
                  <span className="text-xs text-[var(--text-muted)]">{res.licenseLabel}</span>
                  {res.downloadAllowed && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleDownloadNotes(res)}
                      leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
                    >
                      {t.common.download}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
