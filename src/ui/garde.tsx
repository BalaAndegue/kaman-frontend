// Garde-fou : une erreur dans une page affiche un message, jamais un écran blanc.
import { Component, type ReactNode } from "react";
import { Bouton } from "./base";

export class Garde extends Component<{ children: ReactNode; cle?: string }, { erreur: Error | null }> {
  state = { erreur: null as Error | null };

  static getDerivedStateFromError(erreur: Error) {
    return { erreur };
  }

  componentDidUpdate(precedent: { cle?: string }) {
    if (precedent.cle !== this.props.cle && this.state.erreur) this.setState({ erreur: null });
  }

  render() {
    if (!this.state.erreur) return this.props.children;
    return (
      <div className="m-4 rounded-2xl bg-surface p-8 text-center">
        <p className="font-sans text-xl text-encre">Cette page a rencontré un problème</p>
        <p className="mt-2 text-sm text-encre-3">Vos données ne sont pas en cause : elles restent chiffrées. Rechargez la page pour réessayer.</p>
        <p className="mt-3 font-mono text-xs text-encre-3">{this.state.erreur.message}</p>
        <Bouton className="mt-5" icone="refresh" onClick={() => location.reload()}>Recharger</Bouton>
      </div>
    );
  }
}
