import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@footquant/ui/components/card';
import { DataKindBadge } from '@footquant/ui/components/data-kind-badge';
import { StateMessage } from '@footquant/ui/components/state-message';
import type { DashboardFixture } from '@footquant/validation';
import { formatDateTime } from '@/lib/format';

interface FixtureListProps {
  readonly title: string;
  readonly description: string;
  readonly fixtures: readonly DashboardFixture[];
  readonly empty: { readonly title: string; readonly description: string };
}

export function FixtureList({ title, description, fixtures, empty }: FixtureListProps) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>
          <h2 className="text-base font-semibold">{title}</h2>
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {fixtures.length === 0 ? (
          <StateMessage variant="empty" title={empty.title} description={empty.description} />
        ) : (
          <ul className="divide-y">
            {fixtures.map((fixture) => (
              <FixtureRow key={fixture.id} fixture={fixture} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function FixtureRow({ fixture }: { fixture: DashboardFixture }) {
  const when = formatDateTime(fixture.kickoffAt);
  return (
    <li className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          <time dateTime={fixture.kickoffAt} className="tabular">
            {when ?? 'Fecha no disponible'}
          </time>
          <span aria-hidden> · </span>
          <span>{fixture.competition.name}</span>
        </span>
        <DataKindBadge kind={fixture.dataKind} />
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-sm">
        <span className="min-w-0 font-medium break-words">{fixture.home.name}</span>
        {fixture.score ? (
          <span
            className="tabular rounded-md bg-muted px-2 py-0.5 text-center font-semibold"
            aria-label={`Marcador ${fixture.score.home} a ${fixture.score.away}`}
          >
            {fixture.score.home} – {fixture.score.away}
          </span>
        ) : (
          <span className="text-center text-xs text-muted-foreground">vs</span>
        )}
        <span className="min-w-0 text-right font-medium break-words">{fixture.away.name}</span>
      </div>
    </li>
  );
}
