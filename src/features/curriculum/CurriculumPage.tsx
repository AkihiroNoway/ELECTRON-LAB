import { useMemo } from 'react';
import { href, navigate } from '../../app/router';
import { MISSIONS, missionById } from '../../content/missions';
import type { World } from '../../content/schema';
import { PLANNED_MISSIONS, WORLDS } from '../../content/worlds';
import { useLearningData } from '../dashboard/Dashboard';

const NODE = { width: 128, height: 60, gapX: 30, gapY: 16 };

const statusOf = (w: World): string => (w.implemented.length > 0 ? '一部実装済み' : `未実装(Phase ${w.phase}予定)`);

const LINE_LENGTH = 9;

/** 長い名称は、中黒を優先して2行に分ける。 */
function titleLines(title: string): string[] {
  if (title.length <= LINE_LENGTH) return [title];
  const dot = title.lastIndexOf('・', LINE_LENGTH - 1);
  const at = dot > 0 ? dot + 1 : title.length - LINE_LENGTH > 3 ? LINE_LENGTH - 1 : Math.ceil(title.length / 2);
  return [title.slice(0, at), title.slice(at)];
}

/** 前提関係の深さを列として、学習の流れを左から右へ並べる。 */
function layout() {
  const depth = new Map<string, number>();
  const depthOf = (id: string): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    const world = WORLDS.find((w) => w.id === id)!;
    const value = world.prerequisites.length === 0 ? 0 : 1 + Math.max(...world.prerequisites.map(depthOf));
    depth.set(id, value);
    return value;
  };
  WORLDS.forEach((w) => depthOf(w.id));
  const rows = new Map<number, number>();
  const position = new Map<string, { x: number; y: number }>();
  for (const w of WORLDS) {
    const column = depth.get(w.id)!;
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    position.set(w.id, { x: 6 + column * (NODE.width + NODE.gapX), y: 6 + row * (NODE.height + NODE.gapY) });
  }
  return {
    position,
    width: 12 + (Math.max(...depth.values()) + 1) * (NODE.width + NODE.gapX) - NODE.gapX,
    height: 12 + Math.max(...rows.values()) * (NODE.height + NODE.gapY),
  };
}

export function CurriculumPage({ worldId }: { worldId: string | undefined }) {
  const map = useMemo(layout, []);
  const world = WORLDS.find((w) => w.id === worldId) ?? WORLDS.find((w) => w.id === 'W02')!;
  const data = useLearningData();
  const completed = new Set(data?.progress.filter((p) => p.completedAt !== null).map((p) => p.missionId));
  const following = WORLDS.filter((w) => w.prerequisites.includes(world.id));
  const name = (id: string) => `${id} ${WORLDS.find((w) => w.id === id)?.title}`;

  return (
    <main className="page wide">
      <h1>カリキュラム</h1>
      <p>線は前提関係を表します。左から右へ進みます。実線の枠は一部実装済み、破線の枠は未実装です。</p>
      <div className="map-scroll">
        <svg className="world-map" width={map.width} height={map.height} role="group" aria-label="20ワールドの前提関係">
          {WORLDS.flatMap((w) =>
            w.prerequisites.map((p) => {
              const a = map.position.get(p)!;
              const b = map.position.get(w.id)!;
              const related = w.id === world.id || p === world.id;
              const x1 = a.x + NODE.width;
              const y1 = a.y + NODE.height / 2;
              const y2 = b.y + NODE.height / 2;
              const bend = b.x - NODE.gapX / 2;
              // 列をまたぐ線は、間にあるワールドの裏を通らないよう、行のすき間を通す。
              const lane = y1 + (NODE.height + NODE.gapY) / 2;
              const exit = x1 + NODE.gapX / 4;
              const adjacent = b.x - x1 <= NODE.gapX;
              const points = adjacent
                ? `${x1},${y1} ${bend},${y1} ${bend},${y2} ${b.x},${y2}`
                : `${x1},${y1} ${exit},${y1} ${exit},${lane} ${bend},${lane} ${bend},${y2} ${b.x},${y2}`;
              return <polyline key={`${p}-${w.id}`} className={related ? 'edge related' : 'edge'} points={points} />;
            }),
          )}
          {WORLDS.map((w) => {
            const p = map.position.get(w.id)!;
            return (
              <g
                key={w.id}
                className={`node${w.implemented.length > 0 ? ' available' : ''}${w.id === world.id ? ' current' : ''}`}
                transform={`translate(${p.x} ${p.y})`}
                role="link"
                tabIndex={0}
                aria-label={`${w.id} ${w.title}、${statusOf(w)}`}
                onClick={() => navigate('curriculum', w.id)}
                onKeyDown={(e) => e.key === 'Enter' && navigate('curriculum', w.id)}
              >
                <rect width={NODE.width} height={NODE.height} />
                <text x={8} y={17} className="node-id">{w.id}{w.implemented.length > 0 ? ' 一部実装済み' : ' 未実装'}</text>
                {titleLines(w.title).map((line, i) => <text key={line} x={8} y={34 + i * 16}>{line}</text>)}
              </g>
            );
          })}
        </svg>
      </div>

      <article aria-live="polite">
        <h2>{world.id} {world.title}</h2>
        <p>{world.goal}</p>
        <dl className="about">
          <dt>実装状況</dt><dd>{statusOf(world)}</dd>
          <dt>前提</dt><dd>{world.prerequisites.length > 0 ? world.prerequisites.map((p) => <a key={p} href={href('curriculum', p)}>{name(p)}</a>) : 'なし'}</dd>
          <dt>次に進む先</dt><dd>{following.length > 0 ? following.map((w) => <a key={w.id} href={href('curriculum', w.id)}>{name(w.id)}</a>) : 'なし'}</dd>
        </dl>
        <div className="columns">
          <section>
            <h3>学習内容</h3>
            <ul className="topics">
              {world.topics.map((t) => {
                const item = world.implemented.find((i) => i.topic === t);
                return (
                  <li key={t} className={item ? 'available' : 'planned'}>
                    {t}{' '}
                    {item
                      ? item.missions.map((id) => <a key={id} href={href('mission', id)}>{id}</a>)
                      : <small>未実装</small>}
                  </li>
                );
              })}
            </ul>
          </section>
          <section>
            <h3>ミッション</h3>
            <ul className="plain">
              {MISSIONS.filter((m) => m.world === world.id).map((m) => (
                <li key={m.id}>
                  <a href={href('mission', m.id)}>{m.id} {m.title}</a> <small>難易度{m.difficulty}、目安{m.estimatedMinutes}分、{completed.has(m.id) ? '完了' : '未完了'}</small>
                </li>
              ))}
              {PLANNED_MISSIONS.filter((m) => m.world === world.id && !missionById(m.id)).map((m) => (
                <li key={m.id} className="planned">{m.id} {m.title} <small>未実装(Phase {m.phase})</small></li>
              ))}
            </ul>
            <h3>実験の計画</h3>
            <ul>{world.experiments.map((e) => <li key={e}>{e}</li>)}</ul>
          </section>
        </div>
      </article>
    </main>
  );
}
