// Age-certification badge on movie/show pages, linking to /certifications.
// The certification catalog only feeds the tooltip, so it is fetched when the
// badge is first hovered or focused — not on every page view.
import { useState } from "react";
import { Link } from "react-router-dom";
import { useCertifications } from "../../features/content/hooks/useContent.js";
import { certificationMeaning } from "../../lib/certifications.js";

function CertBadge({ kind, region, value }) {
  const [wanted, setWanted] = useState(false);
  const { data: catalog } = useCertifications({ enabled: wanted });
  const meaning = certificationMeaning(catalog, kind, region, value);
  return (
    <Link
      to="/certifications"
      title={meaning ? `${meaning} — see all certifications` : "See all certifications"}
      onPointerEnter={() => setWanted(true)}
      onFocus={() => setWanted(true)}
      className="rounded-md border border-border-hover bg-surface-4 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white transition hover:border-brand-light hover:text-[#c8c8ff]"
    >
      {value}
    </Link>
  );
}

export default CertBadge;
