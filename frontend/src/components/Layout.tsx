import { ReactNode, Suspense } from "react";
import { useLocation } from "react-router-dom";
import Header from "./Header";
import Footer from "./Footer";
import SEO from "./SEO";
import ErrorBoundary from "./ErrorBoundary";

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <div className="min-h-screen flex flex-col">
      <SEO />
      <Header />
      {/* Route chunks load lazily; keep header/footer up while they do. */}
      <main className="flex-1"><ErrorBoundary resetKey={pathname}><Suspense fallback={null}>{children}</Suspense></ErrorBoundary></main>
      <Footer />
    </div>
  );
}
