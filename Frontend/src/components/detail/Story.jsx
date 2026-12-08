// The opening of a detail page: the tagline as a pull line, then the synopsis.
function Story({ tagline, overview }) {
  if (!tagline && !overview) return null;
  return (
    <div className="max-w-[62ch]">
      {tagline && <p className="mb-3 text-2xl font-bold leading-snug tracking-tight text-white sm:text-3xl">{tagline}</p>}
      {overview && <p className="text-base leading-relaxed text-text sm:text-lg">{overview}</p>}
    </div>
  );
}

export default Story;
