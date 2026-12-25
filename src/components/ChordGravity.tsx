import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  blendKeyColors,
  buildGravityNodes,
  computeVoiceLeadingCost,
  getChordScaleNotes,
  getKeyColor,
  KEY_OPTIONS,
  PROGRESSION_PRESETS,
  type Degree,
  type HarmonicFunction,
  type HarmonicNodeSpec,
  type ScaleMode,
} from '../lib/theory';
import { getAudioEngine } from '../lib/audioEngine';

interface NodeLayout {
  id: string;
  x: number;
  y: number;
  radius: number;
}

type ClickMode = 'route' | 'inspect';

const STORAGE_KEY = 'diatonica:key-theme';

function getInitialKeyPc(): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { keyPc?: unknown };
    if (typeof parsed.keyPc === 'number' && parsed.keyPc >= 0 && parsed.keyPc < 12) {
      return parsed.keyPc;
    }
  } catch {
    // ignore storage errors
  }
  return 0;
}

const FUNCTION_COLOR: Record<HarmonicFunction, string> = {
  T: '#7dd3fc',
  SD: '#fbbf24',
  D: '#f472b6',
  borrowed: '#c084fc',
};

const FUNCTION_LABEL: Record<HarmonicFunction, string> = {
  T: 'Tonic (T)',
  SD: 'Subdominant (SD)',
  D: 'Dominant (D)',
  borrowed: 'Borrowed / Outer',
};

function computeNodeLayouts(
  nodes: HarmonicNodeSpec[],
  width: number,
  height: number
): NodeLayout[] {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const innerOrbitR = Math.min(width, height) * 0.27;
  const outerOrbitR = Math.min(width, height) * 0.43;

  const diatonicAngles: Record<Degree, number> = {
    1: 0,
    5: -Math.PI * 0.5,
    4: Math.PI * 0.85,
    2: Math.PI * 1.18,
    6: Math.PI * 0.42,
    3: Math.PI * 0.12,
    7: -Math.PI * 0.22,
  };

  const outerNodes = nodes.filter((n) => n.kind !== 'diatonic');
  const outerAngles = [-2.55, -1.95, -1.12, -0.35, 2.55, 1.95];

  let outerIdx = 0;
  return nodes.map((node) => {
    if (node.kind === 'diatonic' && node.degree === 1) {
      return { id: node.id, x: cx, y: cy, radius: 32 };
    }
    if (node.kind === 'diatonic' && node.degree) {
      const angle = diatonicAngles[node.degree];
      return {
        id: node.id,
        x: cx + Math.cos(angle) * innerOrbitR,
        y: cy + Math.sin(angle) * innerOrbitR,
        radius: node.degree === 5 ? 27 : 23,
      };
    }

    const angle =
      outerAngles[outerIdx] ??
      -Math.PI + (outerIdx / Math.max(1, outerNodes.length)) * Math.PI * 2;
    outerIdx += 1;

    return {
      id: node.id,
      x: cx + Math.cos(angle) * outerOrbitR,
      y: cy + Math.sin(angle) * outerOrbitR,
      radius: node.kind === 'secondary' ? 21 : 22,
    };
  });
}

function getInitialPreset(presetId?: string | null): {
  mode: ScaleMode;
  ids: string[];
} {
  const found = PROGRESSION_PRESETS.find((p) => p.id === presetId);
  if (found) {
    return {
      mode: found.mode,
      ids: found.nodeIds ? [...found.nodeIds] : found.degrees.map((d) => `d-${d}`),
    };
  }
  return { mode: 'major', ids: ['d-4', 'b-4', 'd-1', 's-v-vi', 'd-6'] };
}

export default function ChordGravity() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef(getAudioEngine());

  const initialPreset = useMemo(() => {
    if (typeof window === 'undefined') {
      return { mode: 'major' as ScaleMode, ids: ['d-4', 'b-4', 'd-1', 's-v-vi', 'd-6'] };
    }
    const params = new URLSearchParams(window.location.search);
    return getInitialPreset(params.get('preset'));
  }, []);

  const [keyPc, setKeyPc] = useState<number>(() => getInitialKeyPc());
  const [mode, setMode] = useState<ScaleMode>(initialPreset.mode);
  const [useSeventh, setUseSeventh] = useState<boolean>(true);
  const [showOuterOrbit, setShowOuterOrbit] = useState<boolean>(true);
  const [clickMode, setClickMode] = useState<ClickMode>('route');
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [bpm, setBpm] = useState<number>(92);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [sequence, setSequence] = useState<string[]>(initialPreset.ids);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [selectedId, setSelectedId] = useState<string>(initialPreset.ids[0] ?? 'd-1');

  const keyTheme = useMemo(() => getKeyColor(keyPc), [keyPc]);
  const auroraRef = useRef({
    prevKeyPc: keyPc,
    currentKeyPc: keyPc,
    blend: 1,
    ripple: 0,
  });

  useEffect(() => {
    const st = auroraRef.current;
    if (st.currentKeyPc !== keyPc) {
      st.prevKeyPc = st.currentKeyPc;
      st.currentKeyPc = keyPc;
      st.blend = 0;
      st.ripple = 0;
    }

    document.documentElement.style.setProperty('--key-rgb', keyTheme.rgb);
    try {
      sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          keyPc,
          rgb: keyTheme.rgb,
          hue: keyTheme.hue,
          cofIndex: keyTheme.cofIndex,
        })
      );
    } catch {
      // ignore storage errors
    }

    window.dispatchEvent(
      new CustomEvent('chordgravity:keychange', {
        detail: {
          keyPc,
          rgb: keyTheme.rgb,
          hue: keyTheme.hue,
          cofIndex: keyTheme.cofIndex,
        },
      })
    );
  }, [keyPc, keyTheme.rgb, keyTheme.hue, keyTheme.cofIndex]);

  const allNodes = useMemo(() => buildGravityNodes(keyPc, mode, 4), [keyPc, mode]);
  const visibleNodes = useMemo(
    () => (showOuterOrbit ? allNodes : allNodes.filter((n) => n.kind === 'diatonic')),
    [allNodes, showOuterOrbit]
  );

  const nodeById = useMemo(() => {
    const map = new Map<string, HarmonicNodeSpec>();
    allNodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [allNodes]);

  const currentId = sequence[activeStepIdx] ?? selectedId;
  const currentNode = nodeById.get(currentId) ?? allNodes[0];
  const prevId =
    sequence.length > 1
      ? sequence[(activeStepIdx - 1 + sequence.length) % sequence.length]
      : undefined;
  const prevNode = prevId ? nodeById.get(prevId) : undefined;

  const suggestedTargetIds = useMemo(() => {
    if (!currentNode) return new Set<string>();
    const targets = new Set<string>([currentNode.resolveTargetId]);
    if (currentNode.kind === 'diatonic' && currentNode.degree === 4) targets.add('b-4');
    if (currentNode.kind === 'diatonic' && currentNode.degree === 6) targets.add('s-v-ii');
    if (currentNode.kind === 'diatonic' && currentNode.degree === 1) targets.add('s-v-vi');
    return targets;
  }, [currentNode]);

  const scaleNotes = useMemo(() => {
    if (!currentNode) return [];
    return getChordScaleNotes({ rootPc: currentNode.rootPc, scale: currentNode.scale }, true);
  }, [currentNode]);

  const voiceLeading = useMemo(() => {
    if (!prevNode || !currentNode) return null;
    const prevNotes = useSeventh ? prevNode.seventhVoicingMidi : prevNode.voicingMidi;
    const nextNotes = useSeventh ? currentNode.seventhVoicingMidi : currentNode.voicingMidi;
    return computeVoiceLeadingCost(prevNotes, nextNotes);
  }, [prevNode, currentNode, useSeventh]);

  useEffect(() => {
    if (!isPlaying || sequence.length === 0) return;

    const stepMs = (60 / bpm) * 1000 * 2;
    const triggerStep = (idx: number) => {
      const id = sequence[idx];
      const node = nodeById.get(id);
      if (!node) return;
      const notes = useSeventh ? node.seventhVoicingMidi : node.voicingMidi;
      engineRef.current.playChord(notes, {
        tension: node.tension,
        durationSec: Math.min(2.2, (stepMs / 1000) * 0.95),
        strumStepSec: 0.032,
      });
    };

    triggerStep(activeStepIdx);

    const timer = window.setInterval(() => {
      setActiveStepIdx((prev) => {
        const next = (prev + 1) % sequence.length;
        triggerStep(next);
        return next;
      });
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, bpm, sequence, nodeById, useSeventh]);

  useEffect(() => {
    const engine = engineRef.current;
    return () => engine.stopAll();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const startTime = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(400, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    const render = (now: number) => {
      const { w, h } = resize();
      const elapsed = (now - startTime) * 0.001;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const innerOrbitR = Math.min(w, h) * 0.27;
      const outerOrbitR = Math.min(w, h) * 0.43;
      const layouts = computeNodeLayouts(visibleNodes, w, h);
      const layoutMap = new Map<string, NodeLayout>();
      layouts.forEach((l) => layoutMap.set(l.id, l));

      ctx.clearRect(0, 0, w, h);

      const st = auroraRef.current;
      st.blend = Math.min(1, st.blend + 0.018);
      const ease = 1 - Math.pow(1 - st.blend, 3);
      const [r, g, b] = blendKeyColors(st.prevKeyPc, st.currentKeyPc, ease);
      const [pr, pg, pb] = getKeyColor(st.prevKeyPc).rgbTuple;

      const maxR = Math.hypot(w, h) * 0.72;
      const driftX = cx + Math.cos(elapsed * 0.35) * (w * 0.08);
      const driftY = cy + Math.sin(elapsed * 0.28) * (h * 0.08);

      const prevGrad = ctx.createRadialGradient(cx, cy, maxR * 0.15, cx, cy, maxR);
      prevGrad.addColorStop(0, `rgba(${pr}, ${pg}, ${pb}, ${(1 - ease) * 0.18})`);
      prevGrad.addColorStop(1, 'rgba(9, 13, 12, 0.96)');
      ctx.fillStyle = prevGrad;
      ctx.fillRect(0, 0, w, h);

      const coreR = Math.max(48, maxR * (0.22 + ease * 0.56));
      const coreGrad = ctx.createRadialGradient(driftX, driftY, 6, cx, cy, coreR);
      coreGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.4)`);
      coreGrad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.15)`);
      coreGrad.addColorStop(1, 'rgba(9, 13, 12, 0)');
      ctx.fillStyle = coreGrad;
      ctx.fillRect(0, 0, w, h);

      if (st.blend < 1) {
        st.ripple = ease * maxR * 0.8;
        ctx.save();
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${(1 - ease) * 0.65})`;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(cx, cy, st.ripple, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.setLineDash([4, 8]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.22)`;
      ctx.beginPath();
      ctx.arc(cx, cy, innerOrbitR, 0, Math.PI * 2);
      ctx.stroke();

      if (showOuterOrbit) {
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.24)';
        ctx.beginPath();
        ctx.arc(cx, cy, outerOrbitR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // 選択中ノードからの解決ガイド線
      if (currentNode) {
        const from = layoutMap.get(currentNode.id);
        if (from) {
          ctx.save();
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 1.6;
          for (const targetId of suggestedTargetIds) {
            const to = layoutMap.get(targetId);
            if (!to) continue;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
            ctx.beginPath();
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(to.x, to.y);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // 星座軌道
      if (sequence.length > 1) {
        ctx.save();
        ctx.lineWidth = 2.4;
        for (let i = 0; i < sequence.length; i += 1) {
          const a = layoutMap.get(sequence[i]);
          const bLay = layoutMap.get(sequence[(i + 1) % sequence.length]);
          if (!a || !bLay) continue;
          const isCurrentEdge = isPlaying && i === activeStepIdx;
          ctx.strokeStyle = isCurrentEdge
            ? `rgba(${r}, ${g}, ${b}, 0.98)`
            : 'rgba(238, 242, 255, 0.3)';
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(bLay.x, bLay.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // ノード描画
      for (const node of visibleNodes) {
        const lay = layoutMap.get(node.id);
        if (!lay) continue;
        const color = FUNCTION_COLOR[node.function];
        const isActive = isPlaying && sequence[activeStepIdx] === node.id;
        const isSelected = selectedId === node.id;
        const isSuggested = suggestedTargetIds.has(node.id);
        const pulse = Math.sin(elapsed * 2.2 + lay.x * 0.02) * 2.0;

        if (isSuggested && !isSelected) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
          ctx.setLineDash([3, 3]);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(lay.x, lay.y, lay.radius + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        const grad = ctx.createRadialGradient(
          lay.x,
          lay.y,
          lay.radius * 0.2,
          lay.x,
          lay.y,
          lay.radius * 2.3
        );
        grad.addColorStop(0, `${color}44`);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(lay.x, lay.y, lay.radius * 2.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = node.kind === 'diatonic' ? '#121621' : '#1b1328';
        ctx.strokeStyle = isActive ? '#ffffff' : color;
        ctx.lineWidth = isActive ? 3.2 : isSelected ? 2.5 : 1.6;
        ctx.beginPath();
        ctx.arc(lay.x, lay.y, lay.radius + (isActive ? pulse : 0), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#eef2ff';
        ctx.font =
          node.kind === 'diatonic'
            ? '700 12.5px ui-sans-serif, system-ui, sans-serif'
            : '700 11px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(node.roman, lay.x, lay.y - 5);

        ctx.fillStyle = '#9aa4bd';
        ctx.font = '500 10px ui-sans-serif, system-ui, sans-serif';
        ctx.fillText(useSeventh ? node.seventhSymbol : node.symbol, lay.x, lay.y + 9);
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    visibleNodes,
    sequence,
    activeStepIdx,
    isPlaying,
    selectedId,
    useSeventh,
    showOuterOrbit,
    currentNode,
    suggestedTargetIds,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const layouts = computeNodeLayouts(visibleNodes, rect.width, rect.height);

    const hit = layouts.find((l) => Math.hypot(l.x - x, l.y - y) <= l.radius + 10);
    if (!hit) return;

    const node = nodeById.get(hit.id);
    if (!node) return;

    setSelectedId(hit.id);
    const notes = useSeventh ? node.seventhVoicingMidi : node.voicingMidi;
    engineRef.current.playChord(notes, {
      tension: node.tension,
      durationSec: 1.1,
      strumStepSec: 0.025,
    });

    if (clickMode === 'route') {
      setSequence((prev) => {
        const next = [...prev, hit.id];
        setActiveStepIdx(next.length - 1);
        return next;
      });
    }
  };

  const applyPreset = (presetId: string) => {
    const preset = PROGRESSION_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setMode(preset.mode);
    const nextIds = preset.nodeIds ? [...preset.nodeIds] : preset.degrees.map((d) => `d-${d}`);
    setSequence(nextIds);
    setActiveStepIdx(0);
    setSelectedId(nextIds[0]);
  };

  const handlePlayScale = () => {
    if (!currentNode) return;
    const baseMidi = currentNode.rootMidi;
    const scaleMidis = currentNode.scale.intervals.map((offset) => baseMidi + offset);
    scaleMidis.push(baseMidi + 12);
    engineRef.current.playScale(scaleMidis, { noteDurationSec: 0.25, stepSec: 0.2 });
  };

  return (
    <section
      className="gravity-shell"
      aria-label="CHORD GRAVITY インタラクティブシーケンサー"
      style={{ '--key-rgb': keyTheme.rgb } as React.CSSProperties}
    >
      <div className="toolbar">
        <div className="control-group">
          <label>
            Key (CoF #{keyTheme.cofIndex + 1})
            <select value={keyPc} onChange={(e) => setKeyPc(Number(e.target.value))}>
              {KEY_OPTIONS.map((k) => (
                <option key={k.pc} value={k.pc}>
                  {k.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            Scale
            <select value={mode} onChange={(e) => setMode(e.target.value as ScaleMode)}>
              <option value="major">Major</option>
              <option value="minor">Natural Minor</option>
            </select>
          </label>

          <label>
            BPM
            <input
              type="number"
              min={50}
              max={160}
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value) || 92)}
            />
          </label>

          <button
            type="button"
            className={`chip ${clickMode === 'route' ? 'is-on' : ''}`}
            onClick={() => setClickMode((m) => (m === 'route' ? 'inspect' : 'route'))}
          >
            {clickMode === 'route' ? 'Mode: Route Append' : 'Mode: Inspect Only'}
          </button>

          <button
            type="button"
            className={`chip ${showOuterOrbit ? 'is-on' : ''}`}
            onClick={() => setShowOuterOrbit((v) => !v)}
          >
            Borrowed &amp; V7/x
          </button>

          <button
            type="button"
            className={`chip ${useSeventh ? 'is-on' : ''}`}
            onClick={() => setUseSeventh((v) => !v)}
          >
            7th Voicing
          </button>
        </div>

        <div className="control-group">
          <button
            type="button"
            className={`chip ${guideOpen ? 'is-on' : ''}`}
            aria-expanded={guideOpen}
            onClick={() => setGuideOpen((v) => !v)}
          >
            {guideOpen ? 'ガイドを閉じる' : '使い方ガイド'}
          </button>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              if (isPlaying) {
                engineRef.current.stopAll();
                setIsPlaying(false);
              } else {
                setIsPlaying(true);
              }
            }}
          >
            {isPlaying ? 'Stop' : 'Play Orbit'}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              engineRef.current.stopAll();
              setIsPlaying(false);
              setSequence([]);
            }}
          >
            Clear
          </button>
        </div>
      </div>

      <div className={`guide-drawer ${guideOpen ? 'is-open' : ''}`}>
        <div className="guide-inner">
          <div className="guide-grid">
            <div>
              <strong>1. 音の配置基準</strong>
              <p>
                中央は主音（I / i）、内周はダイアトニック7和音、外周は同主短調からの借用和音と
                <code>V7/vi</code>・<code>V7/ii</code> です。点線のリングは解決先の候補を示します。
              </p>
            </div>
            <div>
              <strong>2. 自分で道を選ぶ</strong>
              <p>
                選択中ノードの周囲に点線ハイライトが出る候補をクリックすると、その道順で軌道が伸びます。
                <code>Inspect Only</code> に切り替えると、シーケンスを壊さず響きとスケールだけ試せます。
              </p>
            </div>
            <div>
              <strong>3. 色とテンション</strong>
              <p>
                水色＝T（帰着）、琥珀＝SD（展開）、ピンク＝D（牽引）、紫＝借用・外周。
                転調すると五度圏カラーホイールに連動して背景と枠が滑らかに移ります。
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="presets" aria-label="定番進行プリセット">
        {PROGRESSION_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`preset-btn ${preset.nodeIds ? 'outer' : ''}`}
            onClick={() => applyPreset(preset.id)}
          >
            <strong>{preset.name}</strong>
            <span>{preset.subtitle}</span>
          </button>
        ))}
      </div>

      <div className="workspace">
        <div className="canvas-wrap">
          <canvas ref={canvasRef} onClick={handleCanvasClick} className="gravity-canvas" />
          <p className="canvas-hint">
            点線リング＝解決候補。クリックで
            {clickMode === 'route' ? '軌道末尾に追加' : '試聴・Inspect のみ'}。
          </p>
        </div>

        <aside className="inspector" aria-label="コードスケール＆テンション情報">
          {currentNode && (
            <>
              <div className="inspector-head">
                <span
                  className="fn-badge"
                  style={{
                    borderColor: FUNCTION_COLOR[currentNode.function],
                    color: FUNCTION_COLOR[currentNode.function],
                  }}
                >
                  {FUNCTION_LABEL[currentNode.function]}
                </span>
                <h2>
                  {currentNode.roman}{' '}
                  <small>{useSeventh ? currentNode.seventhSymbol : currentNode.symbol}</small>
                </h2>
              </div>

              <div className="meter">
                <div className="meter-label">
                  <span>Tension</span>
                  <strong>{Math.round(currentNode.tension * 100)}%</strong>
                </div>
                <div className="meter-track">
                  <div
                    className="meter-fill"
                    style={{
                      width: `${Math.round(currentNode.tension * 100)}%`,
                      background: FUNCTION_COLOR[currentNode.function],
                    }}
                  />
                </div>
              </div>

              <div className="scale-box">
                <div className="scale-head">
                  <strong>{currentNode.scale.name}</strong>
                  <button type="button" className="btn small" onClick={handlePlayScale}>
                    Scale 試聴
                  </button>
                </div>
                <div className="note-pills">
                  {scaleNotes.map((n) => (
                    <span key={`${n.pc}-${n.name}`} className={`pill role-${n.role}`}>
                      {n.name}
                    </span>
                  ))}
                </div>
                <p className="meta-line">
                  Tensions: {currentNode.scale.availableTensions.join(', ') || '—'}
                </p>
                <p className="meta-line">
                  Avoid: {currentNode.scale.avoidLabels.join(', ') || 'None'}
                </p>
              </div>

              {voiceLeading && prevNode && (
                <div className="vl-box">
                  <strong>Voice Leading (from {prevNode.roman})</strong>
                  <span>
                    共通音: {voiceLeading.sharedCount} / 移動半音合計: {voiceLeading.totalSemitoneMove}
                  </span>
                </div>
              )}
            </>
          )}
        </aside>
      </div>

      <div className="sequence-strip" aria-label="現在の軌道シーケンス">
        {sequence.length === 0 ? (
          <span className="empty-seq">内周または外周のノードをクリックして軌道を描いてください。</span>
        ) : (
          sequence.map((id, idx) => {
            const node = nodeById.get(id);
            if (!node) return null;
            const isCurrent = isPlaying && idx === activeStepIdx;
            return (
              <div
                key={`${id}-${idx}`}
                className={`seq-node ${isCurrent ? 'is-current' : ''}`}
                style={{ borderColor: FUNCTION_COLOR[node.function] }}
              >
                <button
                  type="button"
                  className="seq-select"
                  onClick={() => {
                    setActiveStepIdx(idx);
                    setSelectedId(id);
                    const notes = useSeventh ? node.seventhVoicingMidi : node.voicingMidi;
                    engineRef.current.playChord(notes, { tension: node.tension });
                  }}
                >
                  <span>{node.roman}</span>
                  <small>{useSeventh ? node.seventhSymbol : node.symbol}</small>
                </button>
                <button
                  type="button"
                  className="seq-remove"
                  aria-label={`${node.roman} を削除`}
                  onClick={() => setSequence((prev) => prev.filter((_, i) => i !== idx))}
                >
                  ×
                </button>
              </div>
            );
          })
        )}
      </div>

      <style>{`
        .gravity-shell { display: flex; flex-direction: column; gap: 1rem; }
        .toolbar {
          display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem;
          padding: 0.9rem 1rem; border-radius: var(--radius-md);
          background: var(--panel); border: 1px solid var(--border);
        }
        .control-group { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
        label { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; color: var(--muted); }
        select, input[type="number"] {
          background: var(--panel-elevated); color: var(--text);
          border: 1px solid var(--border); border-radius: var(--radius-sm);
          padding: 0.35rem 0.55rem; font-size: 0.85rem;
        }
        input[type="number"] { width: 4.5rem; }
        .chip, .btn {
          border-radius: var(--radius-sm); border: 1px solid var(--border);
          background: var(--panel-elevated); color: var(--text);
          padding: 0.42rem 0.8rem; font-size: 0.85rem; cursor: pointer;
          transition: border-color 0.2s ease, color 0.2s ease, transform 0.18s ease;
        }
        .chip.is-on {
          border-color: rgba(var(--key-rgb), 0.8);
          color: rgb(var(--key-rgb));
        }
        .btn.primary {
          background: linear-gradient(135deg, rgba(var(--key-rgb), 0.95), rgba(6, 182, 212, 0.9));
          color: #07110b; border-color: transparent; font-weight: 700;
        }
        .btn.small { padding: 0.25rem 0.6rem; font-size: 0.78rem; }

        .guide-drawer {
          display: grid;
          grid-template-rows: 0fr;
          opacity: 0;
          transition: grid-template-rows 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease;
        }
        .guide-drawer.is-open {
          grid-template-rows: 1fr;
          opacity: 1;
        }
        .guide-inner { overflow: hidden; }
        .guide-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 0.85rem;
          padding: 1rem 1.15rem;
          border-radius: var(--radius-md);
          background: var(--panel);
          border: 1px solid rgba(var(--key-rgb), 0.32);
        }
        .guide-grid strong { display: block; font-size: 0.88rem; margin-bottom: 0.3rem; }
        .guide-grid p { margin: 0; font-size: 0.82rem; color: var(--muted); line-height: 1.65; }
        .guide-grid code { color: var(--text); }

        .presets { display: grid; grid-template-columns: repeat(auto-fit, minmax(185px, 1fr)); gap: 0.6rem; }
        .preset-btn {
          display: flex; flex-direction: column; align-items: flex-start; gap: 0.2rem;
          padding: 0.7rem 0.85rem; border-radius: var(--radius-md);
          background: var(--panel); border: 1px solid var(--border); color: var(--text);
          text-align: left; cursor: pointer;
          transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease;
        }
        .preset-btn:hover { transform: translateY(-2px); border-color: rgba(var(--key-rgb), 0.5); }
        .preset-btn.outer { border-color: rgba(192, 132, 252, 0.45); }
        .preset-btn span { font-size: 0.78rem; color: var(--muted); }
        .workspace { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(280px, 1fr); gap: 1rem; }
        @media (max-width: 860px) { .workspace { grid-template-columns: 1fr; } }
        .canvas-wrap {
          position: relative; border-radius: var(--radius-lg); overflow: hidden;
          background: #090d0c; border: 1px solid rgba(var(--key-rgb), 0.3); min-height: 470px;
        }
        .gravity-canvas { width: 100%; height: 470px; display: block; cursor: pointer; }
        .canvas-hint {
          position: absolute; left: 0.9rem; bottom: 0.7rem; margin: 0;
          font-size: 0.78rem; color: var(--muted); pointer-events: none;
        }
        .inspector {
          display: flex; flex-direction: column; gap: 0.9rem;
          padding: 1.1rem; border-radius: var(--radius-lg);
          background: var(--panel); border: 1px solid var(--border);
        }
        .inspector-head h2 { margin: 0.35rem 0 0; font-size: 1.7rem; }
        .inspector-head small { font-size: 1rem; color: var(--muted); font-weight: 500; }
        .fn-badge {
          display: inline-block; font-size: 0.74rem; padding: 0.18rem 0.55rem;
          border-radius: 999px; border: 1px solid;
        }
        .meter-label { display: flex; justify-content: space-between; font-size: 0.82rem; color: var(--muted); margin-bottom: 0.35rem; }
        .meter-track { height: 7px; border-radius: 999px; background: rgba(255,255,255,0.08); overflow: hidden; }
        .meter-fill { height: 100%; border-radius: 999px; transition: width 0.25s ease; }
        .scale-box, .vl-box {
          padding: 0.8rem; border-radius: var(--radius-md);
          background: var(--panel-elevated); border: 1px solid var(--border);
        }
        .scale-head { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; margin-bottom: 0.6rem; font-size: 0.88rem; }
        .note-pills { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-bottom: 0.65rem; }
        .pill { font-size: 0.78rem; padding: 0.2rem 0.5rem; border-radius: 6px; border: 1px solid var(--border); }
        .role-chord { background: rgba(125, 211, 252, 0.16); border-color: rgba(125, 211, 252, 0.45); }
        .role-tension { background: rgba(251, 191, 36, 0.14); border-color: rgba(251, 191, 36, 0.4); }
        .role-avoid { background: rgba(244, 114, 182, 0.16); border-color: rgba(244, 114, 182, 0.5); color: #fbcfe8; }
        .meta-line { margin: 0.2rem 0 0; font-size: 0.78rem; color: var(--muted); }
        .vl-box { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.82rem; color: var(--muted); }
        .vl-box strong { color: var(--text); }
        .sequence-strip {
          display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem;
          padding: 0.8rem 1rem; border-radius: var(--radius-md);
          background: var(--panel); border: 1px solid var(--border); min-height: 62px;
        }
        .empty-seq { font-size: 0.85rem; color: var(--muted); }
        .seq-node {
          display: inline-flex; align-items: center; border-radius: var(--radius-sm);
          border: 1px solid; background: var(--panel-elevated); overflow: hidden;
        }
        .seq-node.is-current { box-shadow: 0 0 0 2px rgba(255,255,255,0.55); }
        .seq-select {
          display: flex; align-items: baseline; gap: 0.35rem;
          background: transparent; border: 0; color: var(--text);
          padding: 0.42rem 0.65rem; cursor: pointer; font-size: 0.85rem;
        }
        .seq-select small { color: var(--muted); font-size: 0.74rem; }
        .seq-remove {
          background: transparent; border: 0; border-left: 1px solid var(--border);
          color: var(--muted); padding: 0.42rem 0.5rem; cursor: pointer;
        }
      `}</style>
    </section>
  );
}