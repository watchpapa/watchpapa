import { useState } from "react";
import { Link } from "react-router-dom";
import Button from "../ui/Button.jsx";

// Directing and writing come first; a film's full crew runs to hundreds of rows.
const FIRST_SHOWN = 2;

function CrewSection({ crew = [] }) {
  const [showAll, setShowAll] = useState(false);
  if (!crew.length) return null;
  const visible = showAll ? crew : crew.slice(0, FIRST_SHOWN);

  return (
    <div className="space-y-6">
      {visible.map(({ department, jobs }) => (
        <div key={department}>
          <h3 className="mb-1 text-base font-bold text-white">{department}</h3>
          <div>
            {jobs.map(({ job, people }) => (
              <div key={job} className="flex flex-col gap-1 border-b border-border py-2 text-sm sm:flex-row sm:gap-3">
                <span className="shrink-0 text-text-muted sm:w-44">{job}</span>
                <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1">
                  {people.map((p) => (
                    <Link key={p.id} to={`/people/${p.personId}`} className="text-white underline-offset-4 hover:underline">
                      {p.name}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
      {crew.length > FIRST_SHOWN && (
        <Button variant="outline" size="sm" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show less crew" : "Show full crew"}
        </Button>
      )}
    </div>
  );
}

export default CrewSection;
