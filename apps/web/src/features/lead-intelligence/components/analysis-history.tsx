import Link from "next/link";
import type { readAnalyses } from "../server/analyses";
import { AnalysisControls } from "./analysis-controls";
import { ScoreBreakdown } from "./score-breakdown";
import { dateLabel, inlineLink, label, panel } from "./workspace";

type History = Awaited<ReturnType<typeof readAnalyses>>;
const closed = new Set(["won", "lost", "archived"]);

export function AnalysisHistory({
  leadId,
  updatedAt,
  stage,
  history,
  paged,
}: {
  leadId: string;
  updatedAt: string;
  stage: string;
  history: History;
  paged: boolean;
}) {
  const leadPath = `/leads/${leadId}`;
  return (
    <section className={panel} aria-labelledby="analysis-history">
      <h2 id="analysis-history" className="font-semibold">
        Analysis history
      </h2>
      {!history.ok ? (
        <p role="alert" className="text-muted-foreground mt-2 text-sm">
          Analysis history is unavailable.
        </p>
      ) : (
        <>
          {!paged && !closed.has(stage) && (
            <AnalysisControls
              key={`${updatedAt}:${history.items[0]?.id}:${history.items[0]?.status}`}
              leadId={leadId}
              updatedAt={updatedAt}
              active={history.items.some(
                ({ status }) => status === "queued" || status === "running",
              )}
              hasHistory={history.items.length > 0}
            />
          )}
          {history.items.length ? (
            <ul className="mt-3 divide-y">
              {history.items.map((item) => (
                <li key={item.id} className="grid gap-2 py-4 text-sm">
                  <p className="font-medium capitalize">
                    {item.status} · {dateLabel(item.createdAt)}
                  </p>
                  {item.observationStatus && (
                    <p className="text-muted-foreground">
                      Website {label(item.observationStatus)}
                      {item.observationReason ? ` · ${label(item.observationReason)}` : ""}
                    </p>
                  )}
                  {item.opportunitySummary && <p>{item.opportunitySummary}</p>}
                  {item.recommendations.length > 0 && (
                    <ul className="list-disc pl-5">
                      {item.recommendations.map(({ service }) => (
                        <li key={service}>{service}</li>
                      ))}
                    </ul>
                  )}
                  {item.score && (
                    <ScoreBreakdown
                      score={item.score.score}
                      revision={item.score}
                      headingId={`score-${item.id}`}
                      heading="Recorded score"
                      evidencePrefix={`analysis-evidence-${item.id}`}
                    />
                  )}
                  {item.evidence.length > 0 && (
                    <ul aria-label="Observations for this analysis" className="grid gap-2">
                      {item.evidence.map((evidence) => (
                        <li
                          key={evidence.id}
                          id={`analysis-evidence-${item.id}-${evidence.id}`}
                          className="scroll-mt-20 break-words"
                        >
                          <p className="font-medium capitalize">{label(evidence.type)}</p>
                          <p>{evidence.observation}</p>
                          <p className="text-muted-foreground text-xs">
                            {label(evidence.source)} · {dateLabel(evidence.observedAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground mt-3 text-sm">No analyses have been recorded.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-4 text-sm">
            {paged && (
              <Link href={`${leadPath}#analysis-history`} className={inlineLink}>
                Latest analyses
              </Link>
            )}
            {history.nextCursor && (
              <Link
                href={`${leadPath}?history=${history.nextCursor}#analysis-history`}
                className={inlineLink}
              >
                Older analyses
              </Link>
            )}
          </div>
        </>
      )}
    </section>
  );
}
