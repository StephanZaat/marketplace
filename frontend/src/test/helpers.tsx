import { render } from "@testing-library/react";
import { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { CurrencyProvider } from "../contexts/CurrencyContext";
import { LanguageProvider } from "../contexts/LanguageContext";

/** Shows the current address, so tests can see where a click led. */
export function Address() {
  const { pathname, search } = useLocation();
  return <output data-testid="address">{pathname + search}</output>;
}

export function renderAt(path: string, ui: ReactNode) {
  return render(
    <LanguageProvider>
      <CurrencyProvider>
        <MemoryRouter initialEntries={[path]}>{ui}<Address /></MemoryRouter>
      </CurrencyProvider>
    </LanguageProvider>
  );
}

/** An axios-style error; without a status there was no answer at all. */
export function apiError(status?: number, detail?: string) {
  return Object.assign(new Error("request failed"), status ? { response: { status, data: { detail } } } : {});
}
