import { Component, useEffect, type ReactNode } from 'react';
import { CurriculumPage } from '../features/curriculum/CurriculumPage';
import { ReferencePage } from '../features/curriculum/ReferencePage';
import { Dashboard } from '../features/dashboard/Dashboard';
import { RecordsPage } from '../features/dashboard/RecordsPage';
import { FieldPage } from '../features/fields/FieldPage';
import { LabPage } from '../features/laboratory/LabPage';
import { MissionPage } from '../features/missions/MissionPage';
import { ReviewPage } from '../features/review/ReviewPage';
import { missionById } from '../content/missions';
import { WORLDS } from '../content/worlds';
import { href, useRoute } from './router';
import { useSettings, type FontSize, type Theme } from './settings';

const NAV: Array<[string, string]> = [
  ['', 'ダッシュボード'], ['curriculum', 'カリキュラム'], ['lab', '実験室'], ['field', '電磁気実験'], ['review', '復習'], ['reference', '資料'], ['records', '学習記録'],
];

export function App() {
  const [page = '', first, second] = useRoute();
  const { theme, fontSize, update } = useSettings();
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.fontSize = fontSize;
  }, [theme, fontSize]);

  const mission = page === 'mission' && first ? missionById(first) : undefined;
  const world = WORLDS.find((w) => w.id === mission?.world);

  return (
    <div className="app">
      <header>
        <a className="brand" href={href()}>ELECTRON LAB</a>
        <nav aria-label="主なメニュー">
          {NAV.map(([id, label]) => <a key={id} href={href(...(id ? [id] : []))} aria-current={page === id ? 'page' : undefined}>{label}</a>)}
        </nav>
        {mission && <span className="where">{world?.title} / {mission.id} {mission.title}</span>}
        <span className="spacer" />
        <label>
          <span className="visually-hidden">文字の大きさ</span>
          <select value={fontSize} onChange={(e) => update({ fontSize: e.target.value as FontSize })}>
            <option value="small">文字 小</option><option value="medium">文字 中</option><option value="large">文字 大</option>
          </select>
        </label>
        <label>
          <span className="visually-hidden">配色</span>
          <select value={theme} onChange={(e) => update({ theme: e.target.value as Theme })}>
            <option value="light">明るい配色</option><option value="dark">暗い配色</option>
          </select>
        </label>
      </header>
      <ErrorBoundary key={`${page}/${first ?? ''}`}>
        {page === '' && <Dashboard />}
        {page === 'curriculum' && <CurriculumPage worldId={first} />}
        {page === 'lab' && <LabPage key={`${first}/${second}`} source={first} id={second} />}
        {page === 'field' && <FieldPage key={`${first}/${second}`} source={first} id={second} />}
        {page === 'mission' && (mission ? <MissionPage key={mission.id} mission={mission} /> : <NotFound />)}
        {page === 'review' && <ReviewPage misconceptionId={first === 'misconception' ? second : undefined} />}
        {page === 'reference' && <ReferencePage />}
        {page === 'records' && <RecordsPage />}
        {![...NAV.map(([id]) => id), 'mission'].includes(page) && <NotFound />}
      </ErrorBoundary>
    </div>
  );
}

const NotFound = () => (
  <main className="page">
    <h1>ページが見つかりません</h1>
    <p>まだ実装していない単元の可能性があります。<a href={href('curriculum')}>カリキュラム</a>で実装状況を確認してください。</p>
  </main>
);

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="page">
        <h1>画面の表示中に問題が起きました</h1>
        <p>学習データは保存されています。再読み込みしても直らない場合は、学習記録からデータを書き出してください。</p>
        <p className="error-text">{this.state.error.message}</p>
        <button type="button" onClick={() => window.location.reload()}>再読み込み</button>
      </main>
    );
  }
}
