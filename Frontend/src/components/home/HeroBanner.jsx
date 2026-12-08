const FEATURES = [
  { label: "Ratings", tagline: "Score what you've watched" },
  { label: "Watchlists", tagline: "Plan what to watch next" },
  { label: "Details", tagline: "Cast, crew and episodes" },
  { label: "Calendar", tagline: "Upcoming releases" },
  { label: "Follow", tagline: "Track titles you love" },
  { label: "Discover", tagline: "Browse films and shows" },
];

// Shown while the trending titles load, or when there are none.
function HeroBanner() {
  return (
    <section aria-label="About watchpapa" className="border-b-2 border-ink pb-6">
      <h2 className="max-w-[18ch] break-words text-3xl font-black leading-none tracking-tight text-white sm:text-5xl">
        Discover, track and rate movies and TV shows
      </h2>
      <p className="mt-3 max-w-[62ch] text-base text-text sm:text-lg">
        watchpapa brings films, shows and people together: follow releases, build watchlists,
        and keep your watch life in one place.
      </p>
      <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
        {FEATURES.map(({ label, tagline }) => (
          <div key={label}>
            <dt className="font-bold text-white">{label}</dt>
            <dd className="text-text-muted">{tagline}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export default HeroBanner;
