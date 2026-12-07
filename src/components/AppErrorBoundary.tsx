import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportAppError } from '@/lib/appErrors';

type Props = { children: ReactNode };
type State = { failed: boolean };

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State { return { failed: true }; }

  componentDidCatch(error: Error, _info: ErrorInfo) {
    void reportAppError(error, 'react-render', 'critical');
  }

  private retry = () => this.setState({ failed: false });

  render() {
    if (this.state.failed) return <main role="alert" className="px-safe flex min-h-[60dvh] items-center justify-center"><section className="efit-surface w-full max-w-lg rounded-3xl border p-6 text-center"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600" aria-hidden="true">!</div><h1 className="mt-4 text-xl font-extrabold">Algo não saiu como esperado</h1><p className="mt-2 text-sm text-[var(--text-secondary)]">Tivemos um problema ao abrir esta tela. Seus dados continuam protegidos. Tente novamente.</p><button type="button" onClick={this.retry} className="touch-target efit-gradient mt-5 rounded-xl px-5 text-sm font-bold text-zinc-950">Tentar novamente</button></section></main>;
    return this.props.children;
  }
}

