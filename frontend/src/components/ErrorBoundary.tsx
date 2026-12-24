import { Component, ReactNode } from "react";
import { useLang } from "../contexts/LanguageContext";

interface Props {
  children: ReactNode;
  /** When this changes (the next page), try again. */
  resetKey?: string;
}

/** One broken page shows a message with a reload button instead of a white screen. */
export default class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prev: Props) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? <PageError /> : this.props.children;
  }
}

function PageError() {
  const { t } = useLang();
  return (
    <div role="alert" className="max-w-md mx-auto px-4 py-20 text-center">
      <h1 className="text-xl font-bold text-gray-900 mb-2">{t.pageErrorTitle}</h1>
      <p className="text-gray-500 mb-6">{t.pageErrorText}</p>
      <button onClick={() => window.location.reload()} className="btn-primary">{t.reloadPage}</button>
    </div>
  );
}
