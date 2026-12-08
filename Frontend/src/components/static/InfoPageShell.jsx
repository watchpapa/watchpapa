import { Children, cloneElement, isValidElement } from "react";
import AppLayout from "../../layouts/AppLayout.jsx";
import PageContainer from "../ui/PageContainer.jsx";
import PageHeader from "../ui/PageHeader.jsx";
import SectionNav from "../ui/SectionNav.jsx";
import { headingId, textOf } from "../../lib/infoSections.js";
import { cn } from "../../lib/cn.js";

// A page with fewer sections than this is read through, not jumped around in.
const MIN_INDEXED_SECTIONS = 3;

const BODY_STYLES = [
  "min-w-0 space-y-4 text-[15px] leading-relaxed text-text sm:text-base",
  // Only the running text is held to a reading measure: rules and tables run to the
  // edge of the title rule above.
  "[&>p]:max-w-[75ch]",
  "[&_a]:text-white [&_a]:underline [&_a]:decoration-border-hover [&_a]:underline-offset-4 hover:[&_a]:decoration-ink",
  "[&>h2]:!mt-12 [&>h2]:scroll-mt-20 [&>h2]:border-t-2 [&>h2]:border-ink [&>h2]:pt-3 [&>h2]:text-xl [&>h2]:font-extrabold [&>h2]:tracking-tight [&>h2]:text-white",
  // The first heading sits under the page title's rule and needs none of its own.
  "[&>h2:first-child]:!mt-0 [&>h2:first-child]:border-t-0 [&>h2:first-child]:pt-0",
  "[&>h3]:!mt-6 [&>h3]:border-t [&>h3]:border-border [&>h3]:pt-4 [&>h3]:font-bold [&>h3]:text-white",
  "[&>h2+h3]:border-t-0 [&>h2+h3]:pt-0",
  "[&_ul]:border-t [&_ul]:border-border [&_ul_li]:border-b [&_ul_li]:border-border [&_ul_li]:py-2.5",
  "[&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-5",
  "[&_strong]:font-bold [&_strong]:text-white",
  "[&_.muted]:text-sm [&_.muted]:text-text-muted",
].join(" ");

// The footer pages: the title on its rule, an index of the sections beside the
// text. Sections are the h2 elements passed as direct children.
function InfoPageShell({ session, breadcrumbs, title, lead, children }) {
  const sections = [];
  const body = Children.map(children, (child) => {
    if (!isValidElement(child) || child.type !== "h2") return child;
    const label = textOf(child.props.children);
    const id = headingId(label);
    sections.push({ id, label });
    return cloneElement(child, { id });
  });
  const hasIndex = sections.length >= MIN_INDEXED_SECTIONS;

  return (
    <AppLayout session={session} breadcrumbs={breadcrumbs}>
      <PageContainer as="article" width={hasIndex ? "standard" : "reading"}>
        <PageHeader title={title} subtitle={lead} size="lg" ruled />
        <div className={cn(hasIndex && "gap-12 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]")}>
          {hasIndex && (
            <div className="mb-6 lg:mb-0">
              <div className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
                <SectionNav label={`${title} sections`} sections={sections} />
              </div>
            </div>
          )}
          <div className={BODY_STYLES}>{body}</div>
        </div>
      </PageContainer>
    </AppLayout>
  );
}

export default InfoPageShell;
