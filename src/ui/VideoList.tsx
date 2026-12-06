import { useEffect, useState } from 'preact/hooks';
import type { Repo, RepoError, ScriptData } from '../data/types';
import { mergeVideoIntoPrevious } from '../model/videos';

interface Props {
  repo: Repo;
  clientId: string;
  scriptId: string;
  go: (hash: string) => void;
  onError: (e: RepoError) => void;
}

export function VideoList({ repo, clientId, scriptId, go, onError }: Props) {
  const [data, setData] = useState<ScriptData | null | undefined>(undefined);
  useEffect(() => repo.watchScript(clientId, scriptId, setData, onError), [repo, clientId, scriptId]);
  if (data === undefined) return <p>Loading…</p>;
  if (data === null) return <p>This script was deleted.</p>;
  const { doc } = data;
  const merge = (videoId: string) => {
    const r = mergeVideoIntoPrevious(doc, videoId);
    if (r) void repo.saveScript(clientId, scriptId, data, r.doc);
  };
  const totalCards = doc.videos.reduce((n, v) => n + v.sections.length, 0);
  const totalDone = doc.videos.reduce((n, v) => n + v.sections.filter((s) => s.done).length, 0);
  return (
    <>
      <div class="page-head">
        <h2>{doc.name}</h2>
        <p class="status">{`${doc.videos.length} ${doc.videos.length === 1 ? 'video' : 'videos'} · ${totalDone}/${totalCards} cards done`}</p>
      </div>
      {!doc.videos[0]?.group && <h3 class="label">Videos <span class="count">{doc.videos.length}</span></h3>}
      {doc.videos.map((v, idx) => {
        const prevGroup = idx > 0 ? doc.videos[idx - 1].group ?? null : null;
        const showGroup = !!v.group && v.group !== prevGroup;
        const done = v.sections.filter((s) => s.done).length;
        const locs = [...new Set(v.sections.map((s) => s.location).filter(Boolean))].join(', ');
        const shots = v.broll ?? [];
        const shotsDone = shots.filter((b) => b.done).length;
        return (
          <div key={v.id}>
          {showGroup && <h3 class="group-head">{v.group}</h3>}
          <div class="script-row">
          <button class="list-item" onClick={() => go(`#/c/${clientId}/s/${scriptId}/v/${v.id}`)}>
            <span class="row">
              <span class={`dot${done === 0 ? '' : done === v.sections.length ? ' full' : ' part'}`} aria-hidden="true" />
              <span>{v.title}</span>
            </span>
            <small>{done}/{v.sections.length} done{locs ? ` · ${locs}` : ''}{shots.length ? ` · B-roll ${shotsDone}/${shots.length}` : ''}</small>
            <span class={`progress${v.sections.length && done === v.sections.length ? ' full' : ''}`} aria-hidden="true">
              <i style={{ width: `${v.sections.length ? (100 * done) / v.sections.length : 0}%` }} />
            </span>
          </button>
          {idx > 0 && <button class="merge-btn" aria-label={`Merge ${v.title} into the video above`} onClick={() => merge(v.id)}>↑ Merge</button>}
          </div>
          </div>
        );
      })}
      {doc.orphans.length > 0 && (
        <button class="list-item" onClick={() => go(`#/c/${clientId}/s/${scriptId}/orphans`)}>
          {doc.orphans.length} no longer in script
        </button>
      )}
    </>
  );
}
