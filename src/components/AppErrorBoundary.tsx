import { Component, type ErrorInfo, type ReactNode } from "react";
import "./app-error-boundary.css";

type Props = { children: ReactNode };
type State = { failed: boolean };

/** Impede uma exceção de renderização de deixar a página inteira em branco. */
export default class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State { return { failed: true }; }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Mensagem técnica fica apenas no console local, sem enviar dados para servidores.
    console.error("Falha inesperada na interface do Meu Freela", error, info.componentStack);
  }

  render() {
    if (this.state.failed) return <main className="mf235-error-page" role="alert">
      <section className="mf235-error-card">
        <span className="mf235-error-kicker">MEU FREELA</span>
        <h1>Não foi possível exibir esta tela</h1>
        <p>Ocorreu um erro inesperado na interface. Nenhum pagamento foi registrado por esta mensagem.</p>
        <div className="mf235-error-actions">
          <button type="button" onClick={() => this.setState({ failed: false })}>Tentar novamente</button>
          <button type="button" onClick={() => window.location.reload()}>Recarregar aplicativo</button>
        </div>
        <p className="mf235-error-help">Se continuar, abra F12 → Console e registre a mensagem de erro para diagnóstico.</p>
      </section>
    </main>;
    return this.props.children;
  }
}
