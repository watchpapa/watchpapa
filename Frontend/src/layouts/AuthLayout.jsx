import { Link } from "react-router-dom";
import Footer from "../components/layout/Footer.jsx";
import PosterWall from "../components/layout/PosterWall.jsx";
import watchpapaBanner from "../assets/branding/watchpapa-banner.svg";

// Shell for auth pages: posters beside the form on wide screens, a strip of them
// above it on narrow ones. The wall takes the height of the form column.
function AuthLayout({ children }) {
  return (
    <div className="flex min-h-svh flex-col bg-bg text-text">
      <div className="grid flex-1 content-start lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:content-stretch xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="relative h-28 sm:h-40 lg:h-auto landscape-short:hidden">
          <PosterWall />
        </div>
        <main className="flex flex-col justify-center px-5 py-8 sm:px-10 sm:py-12 landscape-short:py-4">
          <div className="mx-auto w-full max-w-[440px]">
            <Link to="/" className="mb-8 inline-block sm:mb-10 landscape-short:mb-4" aria-label="watchpapa home">
              <img src={watchpapaBanner} alt="watchpapa" className="w-[180px] sm:w-[220px]" />
            </Link>
            {children}
          </div>
        </main>
      </div>
      <Footer />
    </div>
  );
}

export default AuthLayout;
