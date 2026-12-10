import { useState } from 'react';
import { Play } from 'lucide-react';
import { TutorialVideoPlayer } from '@/components/help/TutorialVideoPlayer';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { useTutorial } from '@/contexts/tutorial-state';
import { tutorialStepPositions } from '@/lib/tutorialAccess';
import { tutorialsForRole } from '@/lib/tutorials';

export function TutorialLibrary() {
  const { currentViewRole, user } = useAuth();
  const { active, start } = useTutorial();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const tutorials = tutorialsForRole(currentViewRole, user?.school_type)
    .map(guide => ({ ...guide, availableSteps: tutorialStepPositions(guide, user) }))
    .filter(guide => guide.availableSteps.length);
  const categories = Array.from(new Set(tutorials.map(guide => guide.category).filter(Boolean)));
  const terms = search.trim().toLowerCase().split(/\s+/);
  const results = tutorials.filter(guide => {
    const text = [guide.title, guide.description, guide.category, ...guide.steps.flatMap(step => [step.title, step.content])].join(' ').toLowerCase();
    return (!category || guide.category === category) && terms.every(term => text.includes(term));
  });
  return <section aria-label="Tutorials" className="space-y-5">
    <div className="grid gap-3 sm:grid-cols-[1fr_15rem]">
      <div className="space-y-1.5">
        <label className="text-sm font-medium" htmlFor="tutorial-search">Search guides</label>
        <Input id="tutorial-search" type="search" placeholder="Try timetable, message templates, or school roles" value={search} onChange={event => setSearch(event.target.value)} />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium" htmlFor="tutorial-category">Topic</label>
        <select id="tutorial-category" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">All topics</option>
          {categories.map(topic => <option key={topic}>{topic}</option>)}
        </select>
      </div>
    </div>
    <p aria-live="polite" className="text-sm text-muted-foreground">{results.length ? results.length + (results.length === 1 ? ' guide' : ' guides') : 'No guides match these filters.'}</p>
    {categories.map(topic => {
      const group = results.filter(guide => guide.category === topic);
      if (!group.length) return null;
      return <section key={topic} className="space-y-3">
        <h2 className="font-display text-xl font-semibold">{topic}</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {group.map(guide => <Card key={guide.id}>
            <CardContent className="flex h-full flex-col gap-3 p-5">
              <h3 className="font-semibold">{guide.title}</h3>
              <p className="text-sm text-muted-foreground">{guide.description}</p>
              <details className="text-sm">
                <summary className="cursor-pointer font-medium">Preview steps</summary>
                <ol className="mt-2 list-decimal space-y-2 pl-5 text-muted-foreground">
                  {guide.availableSteps.map(index => <li key={index}><strong>{guide.steps[index].title}.</strong> {guide.steps[index].content}</li>)}
                </ol>
                {guide.videoSlides && <div className="mt-3"><TutorialVideoPlayer title={guide.title} slides={guide.videoSlides} /></div>}
              </details>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-2">
                <span className="text-xs text-muted-foreground">{guide.duration} · {guide.availableSteps.length} {guide.availableSteps.length===1?'step':'steps'}</span>
                <Button size="sm" disabled={active?.tutorialId === guide.id} onClick={() => start(guide)}><Play className="mr-2 h-4 w-4" />{active?.tutorialId === guide.id ? 'Guide open' : 'Start guide'}</Button>
              </div>
            </CardContent>
          </Card>)}
        </div>
      </section>;
    })}
  </section>;
}
