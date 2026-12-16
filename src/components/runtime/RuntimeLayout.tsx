import { screenExtension } from '../../utils/file';
import { separateCornerInstances, cornerKey, setCornerGeometry } from '../../utils/cornerInstances';
import { validateRuntimeSource } from '../../utils/validateRuntimeSource';
import { useRuntimeHistory } from './useRuntimeHistory';
import ProjectAssetLibrary from './ProjectAssetLibrary';
import { editRuntimeImage, removeRuntimeImage } from '../../utils/runtimeImages';
import React, { useState, useMemo, useRef, useCallback, useEffect, useLayoutEffect } from 'react';
import { useViewStore } from '../../store/viewStore';
import { useEditorStore } from '../../store/editorStore';
import { prepareRuntimeSource } from '../../utils/prepareRuntimeSource';
import Toast, { showToast } from '../common/Toast';
import RuntimeElementEditor from './RuntimeElementEditor';
import SourceFileInput from '../common/SourceFileInput';
import SaveProjectButton from '../common/SaveProjectButton';
import { matchAssetFiles, readAssetFile } from '../../utils/assetMatching';
import { alignBox, type Guide } from '../../utils/alignment';
import { setElementGeometry, setElementStyle, setElementText, setSharedStyle, type PositionProp } from '../../utils/runtimeEdit';
import {
  compileRuntime,
  numReplacement,
  type RtNum,
  type RtElementInfo,
  type StyleNum,
} from '../../utils/runtimeCompile';
import {
  executeRuntime,
  RuntimeErrorBoundary,
  placeholderFor,
} from '../../utils/runtimeExec';

// ---------- 布局常量 ----------
const WIDTH_PRESETS = [320, 375, 390, 414, 430];
const MIN_W = 280;
const MAX_W = 1000;

interface OverlayRect {
  left: number; top: number; width: number; height: number;
}

export default function RuntimeLayout() {
  const { runtimeSource, runtimeFilename, runtimeAssetMap, backFromRuntime } = useViewStore();

  // 当前源码（每次修改直接更新 → 所见即所得）
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollSnapshot = useRef<{ top: number; left: number }[] | null>(null);
  const scrollNodes = () => [...(stageRef.current?.querySelectorAll<HTMLElement>('*') ?? [])].filter(node => /auto|scroll/.test(getComputedStyle(node).overflowY));
  const { source, setSource, assetMap, setAssetMap, undo, redo, canUndo, canRedo } = useRuntimeHistory(
    { source: runtimeSource || '', assetMap: runtimeAssetMap },
    () => { scrollSnapshot.current = scrollNodes().map(node => ({ top: node.scrollTop, left: node.scrollLeft })); },
  );
  const [previousVersion, setPreviousVersion] = useState(useEditorStore.getState().runtimePage?.previousVersion);
  const [initSource, setInitSource] = useState<string>(runtimeSource || '');
  const [showReplaceSource, setShowReplaceSource] = useState(false);
  const [replacement, setReplacement] = useState<{ source: string; filename: string } | null>(null);
  const [replaceError, setReplaceError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadReport, setUploadReport] = useState('');

  // 预览容器
  const [containerW, setContainerW] = useState(useEditorStore.getState().canvas.width);
  const [containerH] = useState(useEditorStore.getState().canvas.height);
  const baseWidth = useEditorStore(state => state.canvas.baseWidth);
  const proportionalScaling = useEditorStore(state => state.canvas.proportionalScaling);
  const previewScale = proportionalScaling && baseWidth > 0 ? containerW / baseWidth : 1;
  const layoutWidth = containerW / previewScale;
  const layoutHeight = containerH / previewScale;

  // 素材

  useEffect(() => {
    const editor = useEditorStore.getState();
    editor.setCanvasSize(containerW, containerH);
    editor.setRuntimePage({ source, filename: runtimeFilename, assetMap, previousVersion });
    // 同步回 viewStore，避免「本地已上传、全局快照仍是空」导致下次进入运行时丢素材
    useViewStore.setState({ runtimeAssetMap: assetMap });
  }, [source, runtimeFilename, assetMap, containerW, containerH, previousVersion]);
  const [assetSeq, setAssetSeq] = useState(0);

  // 选中
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rect, setRect] = useState<OverlayRect | null>(null);
  const [resizing, setResizing] = useState(false);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [gapHint, setGapHint] = useState('');
  const [chosenAsset, setChosenAsset] = useState('');

  // 修改计数
  const [patchCount, setPatchCount] = useState(0);
  const [showSource, setShowSource] = useState(true);
  // 统一改 = false：写入共享样式表，复用该样式的元素一起变
  // 单独精修 = true：写入当前元素的内联样式，其他元素不受影响
  const [editScope, setEditScope] = useState<'shared' | 'single'>('shared');
  const selectedOccurrence = useRef(0);
  const [layerMenu, setLayerMenu] = useState<{ x: number; y: number; nodes: HTMLElement[]; target: HTMLElement } | null>(null);
  useEffect(() => {
    if (!layerMenu) return;
    const close = () => setLayerMenu(null);
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    window.addEventListener('keydown', key);
    window.addEventListener('resize', close);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('resize', close); };
  }, [layerMenu]);
  const selectLayer = (node: HTMLElement) => {
    const stage = stageRef.current;
    if (!stage) return;
    const id = node.dataset.rtId!;
    selectedOccurrence.current = [...stage.querySelectorAll(`[data-rt-id="${id}"]`)].indexOf(node);
    setSelectedId(id);
    const frame = stage.getBoundingClientRect(), bounds = node.getBoundingClientRect();
    setRect({ left: bounds.left-frame.left, top: bounds.top-frame.top, width: bounds.width, height: bounds.height });
  };
  const changeLayer = (action: 'up' | 'down' | 'front' | 'back') => {
    if (!layerMenu) return;
    const node = layerMenu.target;
    const info = compiled.elements.find(item => item.rtId === node.dataset.rtId);
    setLayerMenu(null);
    if (!info) return;
    const key = cornerKey(info);
    const sharedCorner = key && editScope === 'shared';
    if (!sharedCorner && (stageRef.current?.querySelectorAll(`[data-rt-id="${info.rtId}"]`).length ?? 0) > 1) {
      showToast('这是重复组件，请先开启单独精修并重新选择，避免修改其他实例'); return;
    }
    const z = (element: Element) => Number.parseInt(getComputedStyle(element).zIndex) || 0;
    const targets = sharedCorner ? [...(stageRef.current?.querySelectorAll<HTMLElement>(`[data-rt-corner="${key}"]`) ?? [])] : [node];
    const siblings = targets.flatMap(target => [...(target.parentElement?.children ?? [])].filter(item => item !== target));
    const values = siblings.map(z);
    const current = z(node);
    const next = action === 'front' ? Math.max(...targets.map(z), ...values) + 1
      : action === 'back' ? Math.min(...targets.map(z), ...values) - 1
      : action === 'up' ? (values.some(value => value >= current) ? Math.min(...values.filter(value => value >= current)) : current) + 1
      : (values.some(value => value <= current) ? Math.max(...values.filter(value => value <= current)) : current) - 1;
    try {
      setSource(key ? setCornerGeometry(source, info, { zIndex: next }, editScope === 'single') : setElementStyle(source, info, 'zIndex', next));
      setPatchCount(count => count + 1);
      showToast(`已调整${sharedCorner ? '同方向四角装饰' : `所选 ${info.tag}`}的层级为 ${next}（同一容器内）`);
    }
    catch (error) { showToast((error as Error).message); }
  };
  const changeEditScope = (scope: 'shared' | 'single') => {
    try {
      if (scope === 'single') {
        const next = separateCornerInstances(source);
        if (next !== source) { setSource(next); setRect(null); showToast('四角已拆分，请重新点选要调整的角；修改可撤销'); }
      }
      setEditScope(scope);
    } catch (error) { showToast((error as Error).message); }
  };

  const viewportRef = useRef<HTMLDivElement>(null);
  const sourceRef = useRef<HTMLTextAreaElement>(null);
  const missingWarnedRef = useRef(false);

  // ---------- 转译 ----------
  const compiled = useMemo(() => {
    try {
      return compileRuntime(source);
    } catch (e) {
      return { code: '', elements: [] as RtElementInfo[], styleNums: [] as StyleNum[], assets: [] as string[], error: (e as Error).message };
    }
  }, [source]);

  // 缺失素材（代码里 require 了但用户没上传）
  const missingAssets = useMemo(
    () => compiled.assets.filter(p => !assetMap[p]),
    [compiled.assets, assetMap],
  );

  // ---------- 执行（素材或容器宽变化时重挂载） ----------
  const execution = useMemo(() => {
    if (!compiled.code) return { App: null, error: '' };
    try {
      return { App: executeRuntime(compiled.code, {
        assetMap,
        containerWidth: layoutWidth,
        containerHeight: layoutHeight,
      }), error: '' };
    } catch (e) {
      console.error('[runtime exec]', e);
      return { App: null, error: (e as Error).message };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compiled.code, assetMap, layoutWidth, layoutHeight]);
  const UserApp = execution.App;
  const [cornerOptions, setCornerOptions] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    const labels: Record<string, string> = { TL: '左上', TR: '右上', BL: '左下', BR: '右下' };
    const nodes = [...(stageRef.current?.querySelectorAll<HTMLElement>('[data-rt-corner]') ?? [])];
    setCornerOptions(nodes.map((node, index) => ({ id: String(index), label: `第 ${Math.floor(index / 4) + 1} 组 · ${labels[node.dataset.rtCorner!.slice(-2)]}` })));
  }, [UserApp]);
  useLayoutEffect(() => {
    if (!scrollSnapshot.current) return;
    const positions = scrollSnapshot.current;
    scrollNodes().forEach((node, index) => { if (positions[index]) { node.scrollTop = positions[index].top; node.scrollLeft = positions[index].left; } });
    scrollSnapshot.current = null;
  }, [UserApp]);
  const restoreEdit = (forward: boolean) => {
    if (resizing) return;
    if (forward) redo(); else undo();
    setSelectedId(null); setRect(null); setGuides([]);
  };
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('input, textarea, [contenteditable="true"]')) return;
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'y') { event.preventDefault(); restoreEdit(key === 'y' || event.shiftKey); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  const selected = compiled.elements.find(e => e.rtId === selectedId) || null;
  const editSelected = (edit: (source: string, element: RtElementInfo) => string) => {
    if (!selected) return;
    if ((stageRef.current?.querySelectorAll(`[data-rt-id="${selected.rtId}"]`).length ?? 0) > 1) { showToast('这是重复组件，请选择外层独立容器，避免同时修改多个实例'); return; }
    try {
      const next = edit(source, selected);
      if (next !== source) { setSource(next); setPatchCount(c => c + 1); }
    } catch (error) {
      showToast((error as Error).message);
    }
  };
  const locateSource = () => {
    if (!selected) return;
    setShowSource(true);
    requestAnimationFrame(() => {
      const input = sourceRef.current;
      if (!input) return;
      input.focus();
      input.setSelectionRange(selected.openingStart, source.indexOf('>', selected.openingStart) + 1);
      input.scrollTop = Math.max(0, (selected.sourceLine - 3) * 19.2);
    });
  };

  // 关联的 StyleSheet 数字（style=[styles.x, inline]）
  const selectedStyleNums = useMemo(() => {
    if (!selected) return [];
    return compiled.styleNums.filter(s => selected.styleKeys.includes(s.styleKey));
  }, [selected, compiled.styleNums]);

  // 共享样式里最适合作为"统一改"目标的那个键：
  // 优先带位置语义（left/top/right/bottom）的，其次任一带数值的键。
  const sharedTargetKey = useMemo(() => {
    if (!selected) return null;
    const positional = selected.styleKeys.filter(k => {
      const nums = compiled.styleNums.filter(n => n.styleKey === k);
      return nums.some(n => n.prop === 'left' || n.prop === 'top' || n.prop === 'right' || n.prop === 'bottom');
    });
    if (positional.length) return positional[0];
    return selected.styleKeys.find(k => compiled.styleNums.some(n => n.styleKey === k)) ?? null;
  }, [selected, compiled.styleNums]);

  // ---------- 方位写入路由（统一改 / 单独精修） ----------
  const applyPosition = (prop: PositionProp, value: number) => {
    if (!selected) return;
    if (cornerKey(selected)) {
      if (editScope === 'single' && (stageRef.current?.querySelectorAll(`[data-rt-id="${selected.rtId}"]`).length ?? 0) > 1) { showToast('这是循环生成的四角，暂不能单独编辑'); return; }
      setSource(setCornerGeometry(source, selected, { [prop]: value }, editScope === 'single')); return;
    }
    if (editScope === 'shared') {
      const key = sharedTargetKey;
      if (key) {
        try {
          const next = setSharedStyle(source, key, prop, value);
          if (next !== source) { setSource(next); setPatchCount(c => c + 1); showToast(`已统一修改 ${key} · ${prop}`); }
          return;
        } catch (error) {
          showToast(`${(error as Error).message}；可切换到「单独精修」写入内联样式`);
          return;
        }
      }
      showToast('该元素没有可共享的样式键，已改为写入内联样式');
      editSelected((code, element) => setElementStyle(code, element, prop, value));
      return;
    }
    editSelected((code, element) => setElementStyle(code, element, prop, value));
  };

  // ---------- 选中框位置 ----------
  const updateRect = useCallback(() => {
    if (!selectedId || !stageRef.current) { setRect(null); return; }
    const dom = stageRef.current.querySelectorAll<HTMLElement>(`[data-rt-id="${selectedId}"]`)[selectedOccurrence.current];
    if (!dom) { setRect(null); return; }
    const stage = stageRef.current.getBoundingClientRect();
    const r = dom.getBoundingClientRect();
    setRect({
      left: r.left - stage.left,
      top: r.top - stage.top,
      width: r.width,
      height: r.height,
    });
  }, [selectedId]);

  useEffect(() => { updateRect(); }, [updateRect, UserApp, compiled.code, previewScale]);

  // 滚动/尺寸变化时更新选中框
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onScroll = () => updateRect();
    vp.addEventListener('scroll', onScroll, true);
    return () => vp.removeEventListener('scroll', onScroll, true);
  }, [updateRect]);

  // 进入时检测素材缺失 → 显式报错提醒（只提示一次，避免每次改源码都弹）
  useEffect(() => {
    if (missingWarnedRef.current) return;
    if (compiled.assets.length > 0 && missingAssets.length > 0) {
      missingWarnedRef.current = true;
      showToast(`⚠ 检测到 ${missingAssets.length}/${compiled.assets.length} 张图片素材未上传，当前显示占位图，请在左侧素材面板上传`);
    }
    if (compiled.assets.length > 0 && missingAssets.length === 0) {
      missingWarnedRef.current = true;
    }
  }, [compiled.assets.length, missingAssets.length]);

  const placeAsset = (path: string, element: RtElementInfo, mode: 'insert' | 'replace', point?: { x: number; y: number }) => {
    if (!assetMap[path]) { showToast('请先上传并选择图片'); return; }
    const nodes = stageRef.current?.querySelectorAll<HTMLElement>(`[data-rt-id="${element.rtId}"]`);
    if (!nodes || nodes.length !== 1) { showToast('这是重复组件，请选择外层独立容器，避免修改全部实例'); return; }
    const bounds = nodes[0].getBoundingClientRect();
    try {
      const next = editRuntimeImage(source, element, path, mode, {
        left: Math.max(0, ((point?.x ?? bounds.left) - bounds.left) / previewScale),
        top: Math.max(0, ((point?.y ?? bounds.top) - bounds.top) / previewScale),
        width: mode === 'replace' ? bounds.width / previewScale : 48,
        height: mode === 'replace' ? bounds.height / previewScale : 48,
      });
      setSource(next); setSelectedId(null); setRect(null); setPatchCount(count => count + 1);
      showToast(mode === 'replace' ? '图案已替换为图片' : '图片已加入容器，可点选后调整位置和大小');
    } catch (error) { showToast((error as Error).message); }
  };

  // ---------- 点击选中 ----------
  const handleStageClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.rt-delete-image')) return;
    // 捕获并阻止 Pressable 等 onPress，预览模式只做选中
    e.stopPropagation();
    const target = e.target as HTMLElement;
    const marked = target.closest('[data-rt-id]');
    if (marked) {
      selectedOccurrence.current = [...stageRef.current!.querySelectorAll(`[data-rt-id="${marked.getAttribute('data-rt-id')}"]`)].indexOf(marked);
      setSelectedId(marked.getAttribute('data-rt-id'));
      const frame = stageRef.current!.getBoundingClientRect(), bounds = marked.getBoundingClientRect();
      setRect({ left: bounds.left-frame.left, top: bounds.top-frame.top, width: bounds.width, height: bounds.height });
    } else {
      setSelectedId(null);
      setRect(null);
    }
  };

  // ---------- 数字修改（面板输入） ----------
  const applyNumPatch = (num: RtNum | StyleNum, newValue: number) => {
    if (selected && cornerKey(selected)) { applyPosition(num.prop as PositionProp, newValue); return; }
    setSource(prev => {
      const oldText = prev.slice(num.start, num.end);
      const text = numReplacement(oldText, newValue);
      return prev.slice(0, num.start) + text + prev.slice(num.end);
    });
    setPatchCount(c => c + 1);
  };

  // Drag uses visible pixels for snapping and logical pixels for source writeback.
  const startResize = (e: React.MouseEvent, corner: string, selectedElement = selected) => {
    const selected = selectedElement;
    if (!selected || !stageRef.current || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const matches = stageRef.current.querySelectorAll<HTMLElement>(`[data-rt-id="${selected.rtId}"]`);
    if (matches.length !== 1 && !(cornerKey(selected) && editScope === 'shared')) { showToast('这是重复组件，请开启单独精修后重新选择；循环生成的实例暂不支持'); return; }
    const dom = matches[selectedOccurrence.current] ?? matches[0];
    if (!dom) return;
    const updateRect = () => {
      const root = stageRef.current;
      const node = root?.querySelectorAll<HTMLElement>(`[data-rt-id="${selected.rtId}"]`)[selectedOccurrence.current];
      if (!root || !node) return;
      const frame = root.getBoundingClientRect(), bounds = node.getBoundingClientRect();
      setRect({ left: bounds.left - frame.left, top: bounds.top - frame.top, width: bounds.width, height: bounds.height });
    };
    const stage = stageRef.current.getBoundingClientRect();
    const bounds = dom.getBoundingClientRect();
    const original = { left: bounds.left - stage.left, top: bounds.top - stage.top, width: bounds.width, height: bounds.height };
    const targets = [...stageRef.current.querySelectorAll<HTMLElement>('[data-rt-id]')]
      .filter(node => node !== dom && !node.contains(dom) && !dom.contains(node))
      .map(node => node.getBoundingClientRect())
      .filter(r => r.width > 0 && r.height > 0 && r.bottom > stage.top && r.top < stage.bottom)
      .map(r => ({ left: r.left - stage.left, top: r.top - stage.top, width: r.width, height: r.height }));
    targets.push({ left: 0, top: 0, width: stage.width, height: stage.height });
    const computed = getComputedStyle(dom);
    const left = parseFloat(computed.left) || 0, top = parseFloat(computed.top) || 0;
    const previousStyle = dom.getAttribute('style');
    const startX = e.clientX, startY = e.clientY;
    let current = original;
    setResizing(true);
    const cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', cancel);
      if (previousStyle === null) dom.removeAttribute('style'); else dom.setAttribute('style', previousStyle);
      setResizing(false); setGuides([]); setGapHint('');
    };
    const cancel = () => { cleanup(); requestAnimationFrame(updateRect); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') cancel(); };
    const onMove = (event: MouseEvent) => {
      const dx = event.clientX - startX, dy = event.clientY - startY;
      let next = { ...original };
      if (corner === 'move') { next.left += dx; next.top += dy; }
      else {
        if (corner.includes('l')) { next.width = Math.max(8 * previewScale, original.width - dx); next.left += original.width - next.width; }
        if (corner.includes('r')) next.width = Math.max(8 * previewScale, original.width + dx);
        if (corner.includes('t')) { next.height = Math.max(8 * previewScale, original.height - dy); next.top += original.height - next.height; }
        if (corner.includes('b')) next.height = Math.max(8 * previewScale, original.height + dy);
      }
      const aligned = event.altKey ? { box: next, guides: [] } : alignBox(next, targets, corner);
      current = aligned.box;
      if (current.width < 8 * previewScale || current.height < 8 * previewScale) return;
      setGuides(aligned.guides);
      const gaps = targets.flatMap(target => {
        const verticalOverlap = current.top < target.top + target.height && current.top + current.height > target.top;
        const horizontalOverlap = current.left < target.left + target.width && current.left + current.width > target.left;
        return [...(verticalOverlap ? [target.left - current.left - current.width, current.left - target.left - target.width] : []), ...(horizontalOverlap ? [target.top - current.top - current.height, current.top - target.top - target.height] : [])].filter(gap => gap >= 0);
      });
      setGapHint(gaps.length ? `最近间距 ${Math.round(Math.min(...gaps) / previewScale)}` : '');
      Object.assign(dom.style, {
        left: `${left + (current.left - original.left) / previewScale}px`,
        top: `${top + (current.top - original.top) / previewScale}px`,
        ...(corner !== 'move' ? { flex: '0 0 auto', width: `${current.width / previewScale}px`, height: `${current.height / previewScale}px` } : {}),
      });
      const live = dom.getBoundingClientRect();
      setRect({ left: live.left - stage.left, top: live.top - stage.top, width: live.width, height: live.height });
    };
    const onUp = () => {
      cleanup();
      if (JSON.stringify(current) !== JSON.stringify(original)) {
        const patch: Record<string, number | string> = {};
        if (corner !== 'move') Object.assign(patch, { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: current.width / previewScale, height: current.height / previewScale });
        if (current.left !== original.left) patch.left = left + (current.left - original.left) / previewScale;
        if (current.top !== original.top) patch.top = top + (current.top - original.top) / previewScale;
        try { setSource(cornerKey(selected) ? setCornerGeometry(source, selected, patch, editScope === 'single') : setElementGeometry(source, selected, patch)); setPatchCount(count => count + 1); }
        catch (error) { showToast((error as Error).message); }
      }
      requestAnimationFrame(updateRect);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', cancel);
  };

  // ---------- 容器宽度拖拽 ----------
  const startWidthDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = containerW;
    let raf = 0;
    const onMove = (e2: MouseEvent) => {
      const w = Math.max(MIN_W, Math.min(MAX_W, Math.round(startW + e2.clientX - startX)));
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setContainerW(w));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // ---------- 素材上传 ----------
  const uploadAssets = async (files: File[]) => {
    setUploading(true);
    const result = matchAssetFiles(missingAssets, files);
    const reads = await Promise.allSettled(result.matches.map(async ({ path, file }) => ({ path, data: await readAssetFile(file) })));
    const uploaded: Record<string, string> = {};
    const failed: string[] = [];
    reads.forEach((read, i) => {
      if (read.status === 'fulfilled') uploaded[read.value.path] = read.value.data;
      else failed.push(result.matches[i].file.name);
    });
    setAssetMap(current => ({ ...uploaded, ...current }));
    setAssetSeq(seq => seq + 1);
    setUploadReport([
      `已匹配 ${Object.keys(uploaded).length} 张图片。`,
      result.unmatched.length ? `未匹配（或已上传）：${result.unmatched.join('、')}` : '',
      result.ambiguous.length ? `存在同名冲突，请逐张指定：${result.ambiguous.join('、')}` : '',
      failed.length ? `读取失败：${failed.join('、')}` : '',
    ].filter(Boolean).join('\n'));
    setUploading(false);
  };

  const replaceSource = () => {
    if (!replacement) return;
    try {
      const prepared = prepareRuntimeSource(replacement.source);
      validateRuntimeSource(prepared, { assetMap, containerWidth: layoutWidth, containerHeight: layoutHeight });
      setPreviousVersion({ source, filename: runtimeFilename, assetMap });
      setSource(prepared);
      setInitSource(prepared);
      useViewStore.setState({ runtimeSource: prepared, runtimeFilename: replacement.filename });
      setSelectedId(null);
      setRect(null);
      setPatchCount(0);
      setUploadReport('');
      missingWarnedRef.current = false;
      setShowReplaceSource(false);
      setReplacement(null);
      showToast(`已替换源码，已保留 ${Object.keys(assetMap).length} 张素材；还原将回到本次导入版本`);
    } catch (error) {
      setReplaceError((error as Error).message);
    }
  };

  const uploadAsset = (path: string, file: File) => {
    const r = new FileReader();
    r.onload = () => {
      setAssetMap(m => ({ ...m, [path]: r.result as string }));
      setAssetSeq(s => s + 1);
      showToast(`已替换素材 ${path} · {missing ? '待匹配' : '已匹配'}`);
    };
    r.readAsDataURL(file);
  };

  // ---------- 复制/下载 ----------
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      showToast('已复制写回后的完整源码');
    } catch {
      showToast('复制失败，请手动选择');
    }
  };

  const handleDownload = () => {
    const blob = new Blob([source], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = runtimeFilename.replace(/\.[^.]+$/, '') + '.' + screenExtension(runtimeFilename);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  // ---------- 渲染 ----------
  if (!runtimeSource) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--ink-3)' }}>
        无运行时源码。<button className="btn-ghost" onClick={backFromRuntime}>返回</button>
      </div>
    );
  }

  const compileError = (compiled as any).error as string | undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100%', background: 'var(--bg)' }}>
      {/* 顶部工具条 */}
      <div className="toolbar" style={{ flexShrink: 0 }}>
        <button className="tb-back" title="返回页面合集" onClick={backFromRuntime}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
        </button>
        <div className="brand">
          <div className="logo">R</div>
          <span>运行时预览</span>
        </div>
        <div className="divider-v" />
        <span style={{ fontSize: 11, color: 'var(--ink-3)' }}>
          点击页面元素选中 · 拖角点调大小 · 修改直接写回源码
        </span>
        <div className="spacer" />
        <span style={{ fontSize: 11, color: patchCount ? 'var(--accent)' : 'var(--ink-3)' }}>
          已修改 {patchCount} 处
        </span>
        <button className="btn-ghost" disabled={!canUndo || resizing} onClick={() => restoreEdit(false)} title="撤销 Ctrl+Z">撤销</button>
        <button className="btn-ghost" disabled={!canRedo || resizing} onClick={() => restoreEdit(true)} title="重做 Ctrl+Shift+Z / Ctrl+Y">重做</button>
        <button className="btn-ghost" disabled={!previousVersion || resizing || uploading} onClick={() => {
          if (!previousVersion) return;
          const current = { source, filename: runtimeFilename, assetMap };
          setSource(previousVersion.source); setAssetMap(previousVersion.assetMap); setInitSource(previousVersion.source);
          useViewStore.setState({ runtimeSource: previousVersion.source, runtimeFilename: previousVersion.filename });
          setPreviousVersion(current); setSelectedId(null); setRect(null); showToast('已恢复替换前版本');
        }}>恢复替换前版本</button>
        <button className="btn-ghost" onClick={handleCopy}>复制源码</button>
        <SaveProjectButton disabled={uploading} onSave={() => {
          const editor = useEditorStore.getState();
          editor.setCanvasSize(containerW, containerH);
          editor.setRuntimePage({ source, filename: runtimeFilename, assetMap, previousVersion });
        }} />
        <button className="btn-ghost" disabled={uploading} onClick={() => { setReplacement(null); setReplaceError(''); setShowReplaceSource(true); }}>替换 TSX 文件</button>
        <button className="btn-ghost" onClick={() => setShowSource(v => !v)}>{showSource ? '收起源码' : '编辑源码'}</button>
        <button className="btn-ghost" onClick={handleDownload}>下载源码</button>
        <button className="btn-ghost" onClick={() => { setSource(initSource); setPatchCount(0); setSelectedId(null); showToast('已还原初始源码'); }}>
          还原
        </button>
      </div>

      {/* 素材缺失警告条：未上传全部素材时常驻显示 */}
      {missingAssets.length > 0 && (
        <div className="rt-asset-warning">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <span>
            <b>{missingAssets.length} / {compiled.assets.length}</b> 张图片素材未上传 —— 画面中显示的是彩色占位图，非真实效果。
            可在左侧批量上传，按文件名自动匹配缺失素材，也可逐张指定。
          </span>
        </div>
      )}

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        {showSource && (
          <aside style={{ width: '28%', minWidth: 220, display: 'flex', flexDirection: 'column', borderRight: '1px solid var(--line)' }}>
            <div className="panel-section" style={{ padding: 12, fontSize: 12 }}>{runtimeFilename} · 修改后即时预览</div>
            <textarea ref={sourceRef} aria-label="页面源码" spellCheck={false} value={source}
              onChange={e => { setSource(e.target.value); setSelectedId(null); }}
              style={{ flex: 1, minHeight: 0, width: '100%', boxSizing: 'border-box', resize: 'none', padding: 12, border: 0, background: 'var(--bg-2)', color: 'var(--ink)', fontFamily: 'monospace', fontSize: 12, lineHeight: 1.6 }} />
          </aside>
        )}
        {/* 左：素材面板 */}
        <aside className="left-panel" style={{ width: 230, flexShrink: 0 }}>
          <ProjectAssetLibrary assetMap={assetMap} onChoose={(path, data) => { setAssetMap(current => ({ ...current, [path]: data })); setChosenAsset(path); }} />
          <div className="panel-section">
            <div className="section-title">
              <span>代码所需素材（{compiled.assets.length}）</span>
              {missingAssets.length > 0 && (
                <span style={{ color: 'var(--warn)', fontSize: 10, textTransform: 'none', letterSpacing: 0, fontWeight: 600 }}>
                  {missingAssets.length} 张未上传
                </span>
              )}
            </div>
            <div className="layer-list" style={{ maxHeight: '40vh', overflow: 'auto' }}>
              <div style={{ padding: '8px 12px', fontSize: 11, color: 'var(--ink-3)', lineHeight: 1.7 }}>
                <label>批量上传图片
                  <input aria-label="批量上传图片" type="file" multiple accept=".png,.jpg,.jpeg,.webp,.gif" disabled={uploading || missingAssets.length === 0}
                    style={{ display: 'block', width: '100%', marginTop: 6 }}
                    onChange={event => {
                      const files = Array.from(event.currentTarget.files || []);
                      event.currentTarget.value = '';
                      if (files.length) void uploadAssets(files);
                    }} />
                </label>
                文件名和扩展名需与代码一致，仅补齐缺失素材。
                <p>已上传图片可拖进按钮或容器，再点选调整大小。</p>
                {uploading && <div role="status">正在读取素材…</div>}
                {uploadReport && <div role="status" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{uploadReport}</div>}
              </div>
              {[...new Set(compiled.assets)].map(path => {
                const missing = !assetMap[path];
                return (
                  <div
                    key={path}
                    data-asset-slot={path}
                    onDragOver={event => { if (event.dataTransfer.types.includes('application/x-builder-asset')) event.preventDefault(); }}
                    onDrop={event => {
                      event.preventDefault(); event.stopPropagation();
                      const key = event.dataTransfer.getData('application/x-builder-asset');
                      if (assetMap[key]) { setAssetMap(current => ({ ...current, [path]: current[key] })); showToast('已匹配：' + path); }
                    }}
                    className={'layer-item' + (missing ? ' rt-asset-missing' : '')}
                    style={{ padding: '6px 8px', gap: 8 }}
                    title={`${path} · ${missing ? '待匹配：从素材库拖入图片' : '已匹配：拖入另一张图片可更换'}`}
                    draggable={!missing}
                    onDragStart={event => event.dataTransfer.setData('application/x-builder-asset', path)}
                    onClick={() => { if (!missing) setChosenAsset(path); }}
                  >
                    <img
                      src={assetMap[path] || placeholderFor(path)}
                      alt=""
                      style={{
                        width: 34, height: 34, objectFit: 'contain', borderRadius: 6,
                        background: 'var(--bg-2)',
                        border: missing ? '1.5px dashed var(--warn)' : undefined,
                      }}
                    />
                    <span
                      className="layer-name"
                      style={{
                        flex: 1, fontSize: 11,
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        color: missing ? 'var(--warn)' : undefined,
                      }}
                    >
                      {path}
                    </span>
                    <span style={{ fontSize: 10, whiteSpace: 'nowrap', color: missing ? 'var(--warn)' : 'var(--ink-3)' }}>{missing ? '待匹配' : '已匹配'}</span>
                    <label className="la-btn" title={missing ? '上传素材' : '替换素材'} style={{ cursor: 'pointer' }}>
                      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                      <input type="file" accept=".png,.jpg,.jpeg,.webp,.gif" style={{ display: 'none' }}
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadAsset(path, f); e.target.value = ''; }} />
                    </label>
                  </div>
                );
              })}
              {compiled.assets.length === 0 && (
                <div style={{ padding: 12, fontSize: 11, color: 'var(--ink-3)' }}>未发现图片资源</div>
              )}
            </div>
          </div>
          <div className="panel-section">
            <div className="section-title">说明</div>
            <div style={{ padding: '4px 12px 12px', fontSize: 11, color: 'var(--ink-3)', lineHeight: 1.7 }}>
              图标（Feather 等）以字符占位。<br />
              未上传的素材以彩色占位图显示。<br />
              复制源码包含当前前端页面及全部修改。
            </div>
          </div>
        </aside>

        {/* 中：预览舞台 */}
        <div className="canvas-area" style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <div className="canvas-bar">
            <span>预览宽度</span>
            {WIDTH_PRESETS.map(w => (
              <span
                key={w}
                className={'size-tag' + (containerW === w ? ' active-w' : '')}
                style={{ cursor: 'pointer', fontWeight: containerW === w ? 700 : 400, color: containerW === w ? 'var(--accent)' : undefined }}
                onClick={() => setContainerW(w)}
              >
                {w}
              </span>
            ))}
            <span style={{ color: 'var(--ink-3)', fontSize: 10 }}>{proportionalScaling ? `基准 ${baseWidth} · 等比 ${Math.round(previewScale * 100)}%` : '按源码自适应'} · 页面内滚动查看底部</span>
          </div>

          <div className="canvas-viewport" ref={viewportRef}>
            <div
              style={{
                position: 'relative',
                flexShrink: 0,
                transform: 'scale(1)',
              }}
            >
              <div
                ref={stageRef}
                className="rt-stage"
                style={{
                  width: containerW,
                  height: containerH,
                  position: 'relative',
                  overflow: 'hidden',
                  borderRadius: 12,
                  boxShadow: '0 20px 60px rgba(30,25,15,0.18)',
                  background: '#fff',
                  outline: '1px solid var(--line)',
                }}
                onClickCapture={handleStageClick}
                onContextMenu={event => {
                  event.preventDefault(); event.stopPropagation();
                  const stage = stageRef.current!;
                  const nodes = [...stage.querySelectorAll<HTMLElement>('[data-rt-id]')].filter(node => {
                    const box = node.getBoundingClientRect();
                    return box.width > 0 && box.height > 0 && event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
                  }).reverse();
                  const hit = (event.target as HTMLElement).closest<HTMLElement>('[data-rt-id]');
                  const selectedNode = selectedId ? stage.querySelectorAll<HTMLElement>(`[data-rt-id="${selectedId}"]`)[selectedOccurrence.current] : undefined;
                  // Keep the explicitly selected layer even when another layer covers it.
                  const target = selectedNode && nodes.includes(selectedNode) ? selectedNode : hit ?? nodes[0];
                  if (!target) return;
                  selectLayer(target);
                  setLayerMenu({ x: Math.max(0, Math.min(event.clientX, window.innerWidth - 240)), y: Math.max(0, Math.min(event.clientY, window.innerHeight - 360)), nodes, target });
                }}
                onMouseDownCapture={event => {
                  if (event.button !== 0) return;
                  const target = event.target as HTMLElement;
                  if (target.closest('.rt-handle, .rt-move-handle, input, textarea, [contenteditable="true"]')) return;
                  const id = target.closest('[data-rt-id]')?.getAttribute('data-rt-id');
                  const item = compiled.elements.find(item => item.rtId === id);
                  if (!item || !['Text', 'Image'].includes(item.tag)) return;
                  selectedOccurrence.current = [...stageRef.current!.querySelectorAll(`[data-rt-id="${item.rtId}"]`)].indexOf(target.closest('[data-rt-id]')!);
                  setSelectedId(item.rtId);
                  const node = target.closest('[data-rt-id]')!;
                  const frame = stageRef.current!.getBoundingClientRect(), bounds = node.getBoundingClientRect();
                  setRect({ left: bounds.left-frame.left, top: bounds.top-frame.top, width: bounds.width, height: bounds.height });
                  startResize(event, 'move', item);
                }}
                onDragOver={event => { if (event.dataTransfer.types.includes('application/x-builder-asset')) event.preventDefault(); }}
                onDrop={event => {
                  const path = event.dataTransfer.getData('application/x-builder-asset'); if (!path) return;
                  event.preventDefault(); event.stopPropagation();
                  let node: HTMLElement | null = event.target as HTMLElement;
                  while (node && node !== stageRef.current) {
                    const item = compiled.elements.find(item => item.rtId === node!.getAttribute('data-rt-id'));
                    if (item && ['View', 'TouchableOpacity', 'Pressable', 'ImageBackground'].includes(item.tag)) { placeAsset(path, item, 'insert', { x: event.clientX, y: event.clientY }); return; }
                    node = node.parentElement;
                  }
                  showToast('请拖到页面内的按钮或容器上');
                }}
              >
                {compileError ? (
                  <div style={{ padding: 24, color: 'var(--warn)', fontSize: 13 }}>{compileError}</div>
                ) : UserApp ? (
                  <RuntimeErrorBoundary key={`${assetSeq}-${containerW}-${compiled.code}`}>
                    <div style={{ width: layoutWidth, height: layoutHeight, display: 'flex', flexDirection: 'column', overflow: 'hidden', transform: `scale(${previewScale})`, transformOrigin: 'top left' }}>
                      <UserApp />
                    </div>
                  </RuntimeErrorBoundary>
                ) : (
                  <div role="alert" style={{ padding: 24, color: 'var(--warn)', fontSize: 13 }}>{execution.error || '代码执行失败'}</div>
                )}

                {guides.map((guide, index) => <div key={index} data-alignment-guide={guide.axis} style={{ position: 'absolute', pointerEvents: 'none', zIndex: 1001, background: '#e348a8', ...(guide.axis === 'x' ? { left: guide.value, top: 0, width: 1, height: '100%' } : { top: guide.value, left: 0, height: 1, width: '100%' }) }} />)}
                {/* 选中高亮框 + 角点 */}
                {rect && selectedId && (
                  <div style={{
                    position: 'absolute',
                    left: rect.left, top: rect.top,
                    width: rect.width, height: rect.height,
                    border: '2px solid var(--accent)',
                    borderRadius: 4,
                    pointerEvents: 'none',
                    zIndex: 999,
                  }}>
                    {selected?.tag === 'Image' && !resizing && <button
                      className="rt-delete-image" aria-label="删除选中图片" title="删除图片（可撤销）"
                      style={{ position: 'absolute', right: -10, top: -10, width: 24, height: 24, borderRadius: 12, border: '2px solid #fff', background: '#b42332', color: '#fff', cursor: 'pointer', pointerEvents: 'auto', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, lineHeight: 1, boxShadow: '0 1px 4px rgba(0,0,0,0.3)' }}
                      onMouseDown={event => event.stopPropagation()}
                      onClick={event => {
                        event.stopPropagation();
                        editSelected((code, element) => removeRuntimeImage(code, element));
                        setSelectedId(null); setRect(null);
                      }}>×</button>}
                    {!resizing && (['tl', 'tr', 'bl', 'br'] as const).map(c => (
                      <div
                        key={c}
                        className={`rt-handle rt-${c}`}
                        style={{ pointerEvents: 'auto' }}
                        onMouseDown={(e) => startResize(e, c)}
                      />
                    ))}
                    <div style={{
                      position: 'absolute', top: -22, left: 0,
                      background: 'var(--accent)', color: '#fff',
                      fontSize: 10, padding: '2px 8px', borderRadius: 4,
                      whiteSpace: 'nowrap',
                    }}>
                      <button className="rt-move-handle" style={{ cursor: 'move', pointerEvents: 'auto', border: 0, background: 'transparent', color: 'inherit' }} onMouseDown={event => startResize(event, 'move')}>移动</button> {selected?.tag} · {Math.round(rect.width / previewScale)}×{Math.round(rect.height / previewScale)} {gapHint}
                    </div>
                  </div>
                )}
              </div>

              {/* 容器右缘把手 */}
              <div className="edge-handle eh-r" title="拖拽调整预览宽度" onMouseDown={startWidthDrag} />
            </div>
          </div>
        </div>

        {/* 右：选中元素数字面板 */}
        <aside className="right-panel" style={{ width: 250, flexShrink: 0, minHeight: 0, overflow: 'hidden' }}>
          <div className="rp-header" style={{ flexShrink: 0 }}>
            <span className="type-badge">{selected ? selected.tag : 'RT'}</span>
            <span className="el-name">{selected ? `元素 #${selected.rtId}` : '未选中'}</span>
          </div>
          <div className="group" style={{ flexShrink: 0, borderBottom: '1px solid var(--line)' }}>
            <div className="group-header"><span className="g-title">调整范围</span></div>
            <div className="g-body">
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                <input type="checkbox" role="switch" aria-label="单独精修" checked={editScope === 'single'} disabled={resizing}
                  onChange={event => changeEditScope(event.target.checked ? 'single' : 'shared')} />
                单独精修：{editScope === 'single' ? '已开启' : '已关闭'}
              </label>
              <p style={{ marginTop: 6, fontSize: 11, lineHeight: 1.6, color: 'var(--ink-3)' }}>
                {editScope === 'single' ? '单独调整当前实例。首次拆分后重新选择目标。' : '当前为统一修改，共用样式的元素可能一起变化。先开启，再选中需要单独修改的元素。'}
              </p>
            </div>
          </div>
          <div className="inspector" style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            {cornerOptions.length > 0 && <div className="g-body"><label>选择四角（重叠时可从这里选择）
              <select aria-label="选择四角" value="" style={{ width: '100%' }} onChange={event => {
                const node = stageRef.current?.querySelectorAll<HTMLElement>('[data-rt-corner]')[Number(event.target.value)];
                if (!node || !stageRef.current) return;
                const id = node.dataset.rtId!;
                selectedOccurrence.current = [...stageRef.current.querySelectorAll(`[data-rt-id="${id}"]`)].indexOf(node);
                setSelectedId(id);
                const frame = stageRef.current.getBoundingClientRect(), bounds = node.getBoundingClientRect();
                setRect({ left: bounds.left-frame.left, top: bounds.top-frame.top, width: bounds.width, height: bounds.height });
              }}><option value="" disabled>请选择卡片的角</option>{cornerOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select>
            </label></div>}
            {!selected ? (
              <div style={{ padding: 16, fontSize: 12, color: 'var(--ink-3)', lineHeight: 1.8 }}>
                点击预览中的元素选中。<br /><br />
                选中后：<br />
                · 图片和文字可直接拖动；容器拖“移动”标签，角点调整宽高<br />
                · 粉色对齐线自动吸附，Alt 暂停吸附，Esc 取消<br />
                · 面板直接改数字（宽高/字号/边距等）<br />
                · 修改即时写回源码
              </div>
            ) : (
              <>
                <button className="btn-ghost" onClick={() => {
                  let node = stageRef.current?.querySelectorAll(`[data-rt-id="${selected.rtId}"]`)[selectedOccurrence.current]?.parentElement;
                  while (node && node !== stageRef.current) {
                    const id = node.getAttribute('data-rt-id');
                    if (id && id !== selected.rtId && stageRef.current) {
                      selectedOccurrence.current = [...stageRef.current.querySelectorAll(`[data-rt-id="${id}"]`)].indexOf(node);
                      setSelectedId(id);
                      const frame = stageRef.current.getBoundingClientRect(), bounds = node.getBoundingClientRect();
                      setRect({ left: bounds.left-frame.left, top: bounds.top-frame.top, width: bounds.width, height: bounds.height });
                      return;
                    }
                    node = node.parentElement;
                  }
                  showToast('已到最外层容器');
                }}>选择外层容器</button>
                <div className="g-body">
                  <label>已上传图片<select aria-label="选择已上传图片" value={chosenAsset} onChange={event => setChosenAsset(event.target.value)} style={{ width: '100%' }}>
                    <option value="">请选择图片</option>
                    {Object.keys(assetMap).map(path => <option key={path} value={path}>{path.replace(/^.*[\\/]/, '')}</option>)}
                  </select></label>
                  <button className="btn-ghost" disabled={!assetMap[chosenAsset]} onClick={() => placeAsset(chosenAsset, selected, 'replace')}>替换选中图案为图片</button>
                  <button className="btn-ghost" disabled={!assetMap[chosenAsset]} onClick={() => placeAsset(chosenAsset, selected, 'insert')}>添加到选中容器</button>
                </div>
                <RuntimeElementEditor key={selected.rtId} element={selected} styleNums={selectedStyleNums}
                  scope={editScope}
                  onPosition={(prop, value) => applyPosition(prop, value)}
                  onText={value => editSelected((code, element) => setElementText(code, element, value))}
                  onLocate={locateSource} />
                <NumGroup title="内联样式数字" nums={selected.nums} onPatch={applyNumPatch} />
                {selectedStyleNums.length > 0 && (
                  <NumGroup title={`styles 表数字（${selected.styleKeys.join(', ')}，共享此样式的元素都会变化）`} nums={selectedStyleNums} onPatch={applyNumPatch} />
                )}
                {selected.nums.length === 0 && selectedStyleNums.length === 0 && (
                  <div style={{ padding: 16, fontSize: 12, color: 'var(--ink-3)' }}>
                    该元素无可调数字（尺寸来自 flex/父容器）
                  </div>
                )}
              </>
            )}
          </div>
        </aside>
      </div>
      {showReplaceSource && <div className="modal-mask">
        <div className="modal" style={{ maxWidth: 700 }} role="dialog" aria-label="替换源码文件">
          <div className="modal-head"><span>替换 TSX 页面预览</span><button className="btn-ghost" onClick={() => setShowReplaceSource(false)}>取消</button></div>
          <div style={{ padding: 20 }}>
            <p>选择可信的 .tsx 页面，也支持 JS / JSX / TS。已上传素材按原路径保留。</p>
            <p style={{ color: 'var(--ink-3)', fontSize: 12 }}>先检查依赖和首次渲染，通过后再替换。保留一个替换前版本，可从顶部恢复；“还原”以新文件为准。</p>
            <button className="btn-ghost" onClick={handleDownload}>下载当前源码</button>
            <SourceFileInput onLoad={(code, filename) => { setReplacement({ source: code, filename }); setReplaceError(''); }} />
            {replacement && <p>已选择：{replacement.filename} · {replacement.source.split('\n').length} 行</p>}
            {replaceError && <p role="alert" style={{ color: 'var(--warn)', whiteSpace: 'pre-wrap' }}>{replaceError}</p>}
            <button className="btn-primary" disabled={!replacement} onClick={replaceSource}>替换并预览</button>
          </div>
        </div>
      </div>}
      {layerMenu && <div style={{ position: 'fixed', inset: 0, zIndex: 10000 }} onMouseDown={() => setLayerMenu(null)} onContextMenu={event => { event.preventDefault(); setLayerMenu(null); }}>
        <div role="menu" aria-label="图层菜单" onMouseDown={event => event.stopPropagation()} style={{ position: 'absolute', left: layerMenu.x, top: layerMenu.y, width: 230, maxHeight: 'min(360px, 100vh)', overflowY: 'auto', background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 8, padding: 8, boxShadow: '0 6px 24px #0003', display: 'grid', gap: 4 }}>
          <div style={{ padding: 6, fontSize: 12 }}>层级（同一容器内）</div>
          {layerMenu.target.dataset.rtCorner && <div style={{ padding: '0 6px', fontSize: 11, color: 'var(--ink-3)' }}>{editScope === 'shared' ? '统一修改：所有卡片中同方向的角' : '单独精修：仅当前选中的角'}</div>}
          {(['up', 'down', 'front', 'back'] as const).map((action, index) => <button role="menuitem" className="btn-ghost" key={action} onClick={() => changeLayer(action)}>{['上移一层', '下移一层', '置顶', '置底'][index]}</button>)}
          <button role="menuitem" className="btn-ghost" onClick={() => { setLayerMenu(null); document.querySelector('.right-panel .inspector')?.scrollTo(0, 0); }}>属性设置（右侧面板）</button>
          <div style={{ padding: 6, fontSize: 12 }}>选择此处图层</div>
          {layerMenu.nodes.map((node, index) => {
            const info = compiled.elements.find(item => item.rtId === node.dataset.rtId);
            return <button role="menuitem" className="btn-ghost" key={index} onClick={() => { selectLayer(node); setLayerMenu(null); }}>{node === layerMenu.target ? '✓ ' : ''}{info?.tag} {info?.text?.value?.slice(0, 16) || info?.styleKeys.join(', ') || `图层 ${index + 1}`}</button>;
          })}
        </div>
      </div>}
      <Toast />
    </div>
  );
}

// ---------- 数字输入组 ----------

function NumGroup({ title, nums, onPatch }: {
  title: string;
  nums: (RtNum | StyleNum)[];
  onPatch: (n: RtNum | StyleNum, v: number) => void;
}) {
  const [open, setOpen] = useState(true);
  if (nums.length === 0) return null;
  return (
    <div className={'group' + (open ? '' : ' collapsed')}>
      <div className="group-header" onClick={() => setOpen(o => !o)}>
        <span className="g-title">{title}</span>
        <span className="g-caret">▾</span>
      </div>
      <div className="g-body">
        {nums.map((n, i) => (
          <div key={`${n.prop}-${i}`} className="field">
            <span className="fl">{n.prop}</span>
            <div className="fc">
              <div className="input small">
                <input
                  type="number"
                  value={n.value}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (!isNaN(v)) onPatch(n, v);
                  }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
