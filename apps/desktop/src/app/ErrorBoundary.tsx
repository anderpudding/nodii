import { t } from '@nodii/i18n';
import { Component, type ReactNode } from 'react';
import { Button } from '../components/ui/button';

type State = { failed: boolean };

/**
 * 설계서 §11.4: 렌더링 오류가 나도 빈 창으로 남지 않고 다시 시도할 수 있게 한다.
 * 오류 보고는 main.tsx의 React 19 훅과 공통 개인정보 필터를 거친다.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="center-screen">
        <section className="auth-panel" aria-labelledby="error-title">
          <header className="auth-heading">
            <p className="brand">Nodii</p>
            <h1 id="error-title" role="alert">
              {t('mobile.error.title')}
            </h1>
            <p className="supporting">{t('app.error.description')}</p>
          </header>
          <Button
            size="auth"
            className="full-width"
            onClick={() => this.setState({ failed: false })}
          >
            {t('common.tryAgain')}
          </Button>
        </section>
      </main>
    );
  }
}
