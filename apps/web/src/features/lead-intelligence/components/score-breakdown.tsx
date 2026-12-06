import type { ScoreRevision } from "../../../../../../packages/shared/phase2/contracts";
import { dateLabel, label, panel } from "./workspace";

export function ScoreBreakdown({
  score,
  revision,
  headingId = "score-breakdown",
  heading = "Opportunity score",
  evidencePrefix = "evidence",
}: {
  score: number | null;
  revision?: ScoreRevision | undefined;
  headingId?: string;
  heading?: string;
  evidencePrefix?: string;
}) {
  return (
    <section className={panel} aria-labelledby={headingId}>
      <h2 className="font-semibold" id={headingId}>
        {heading}
      </h2>
      <p className="mt-3 text-2xl font-semibold tabular-nums">
        {score === null ? "Unscored" : `${score} / 100`}
      </p>
      {revision ? (
        <>
          <p className="text-muted-foreground mt-2 text-sm">
            {revision.scorerVersion} · {dateLabel(revision.scoredAt)}
          </p>
          <ul className="mt-4 divide-y">
            {revision.factors.map((factor) => (
              <li key={factor.key} className="grid gap-1 py-3 text-sm">
                <p className="font-medium capitalize">
                  {label(factor.key)} · {factor.points > 0 ? "+" : ""}
                  {factor.points}
                </p>
                <p>{factor.rationale}</p>
                <ul
                  aria-label="Supporting evidence"
                  className="text-muted-foreground grid gap-1 text-xs break-all"
                >
                  {factor.evidenceIds.map((id) => (
                    <li key={id}>
                      <a className="underline" href={`#${evidencePrefix}-${id}`}>
                        Evidence {id}
                      </a>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-muted-foreground mt-2 text-sm">
          {score === null
            ? "No score has been recorded for this lead."
            : "This score has no recorded breakdown."}
        </p>
      )}
    </section>
  );
}
