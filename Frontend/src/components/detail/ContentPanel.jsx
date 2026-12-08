function ContentPanel({ label, children, className = "" }) {
  return (
    <section className={`border-t-2 border-ink pt-3 ${className}`}>
      {label && <h2 className="mb-3 text-xl font-extrabold tracking-tight text-white">{label}</h2>}
      {children}
    </section>
  );
}

export default ContentPanel;
