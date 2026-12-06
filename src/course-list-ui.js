import { escapeHtml as h } from './html.js';
import { getUnitMetadata } from './unit-content.js';
import { sanitizeCourseList, getListedCourseIds } from './course-list-state.js';
import { getUnitPreviewStatus } from './unit-preview-state.js';

const symbol = (icon, name) => (typeof icon === 'function' ? icon(name) : '');
let sequence = 0;
function changeId() {
  try {
    if (globalThis.crypto?.randomUUID) return 'course-list-' + globalThis.crypto.randomUUID();
  } catch {
    /* A local bounded fallback also works without UUID support. */
  }
  return (
    'course-list-' +
    Date.now().toString(36) +
    '-' +
    (++sequence).toString(36) +
    '-' +
    Math.random().toString(36).slice(2, 12)
  );
}

export function renderCourseListControl(
  unitId,
  { selected = false, state, profileId = '', id = 'course-list-toggle-' + unitId, locked = false, icon } = {},
) {
  if (!getUnitMetadata(unitId)) return '';
  selected = selected === true;
  const pending = state?.stage === 'pending';
  const failed = state?.stage === 'failed';
  const label = pending
    ? state.kind === 'priority'
      ? '正在保存优先选择…'
      : '正在保存清单…'
    : failed
      ? state.kind === 'priority'
        ? '重试优先选择'
        : state.wanted
          ? '重试加入清单'
          : '重试移出清单'
      : selected
        ? '移出学习清单'
        : '加入学习清单';
  return (
    '<span class="course-list-control" data-course-list-control="' +
    h(unitId) +
    '"><button type="button" id="' +
    h(id) +
    '" class="ghost-button course-list-toggle" data-action="' +
    (failed ? 'course-list-save-retry' : 'course-list-toggle') +
    '" data-unit="' +
    h(unitId) +
    '" data-profile="' +
    h(profileId) +
    '" data-selected="' +
    String(selected === true) +
    '" aria-pressed="' +
    String(selected === true) +
    '" aria-label="' +
    h(label + '：' + getUnitMetadata(unitId).title) +
    '"' +
    (pending ? ' disabled aria-busy="true"' : locked ? ' disabled' : '') +
    '>' +
    symbol(icon, 'book') +
    ' ' +
    h(label) +
    '</button>' +
    (failed
      ? '<span class="course-list-save-note" role="status">清单尚未保存，可以重试。</span><button type="button" id="' +
        h(id + '-cancel') +
        '" class="ghost-button" data-action="course-list-cancel-save" data-unit="' +
        h(unitId) +
        '" data-profile="' +
        h(profileId) +
        '">取消这次保存</button>'
      : '') +
    '</span>'
  );
}

export function renderCourseListHome(
  list,
  progress,
  { icon, profileId = '', states = {}, now = Date.now() } = {},
) {
  const ids = getListedCourseIds(list, { priorityFirst: true });
  if (!ids.length) return '';
  const items = ids
    .slice(0, 3)
    .map((id) => {
      const unit = getUnitMetadata(id);
      const status = getUnitPreviewStatus(id, progress, { now });
      return (
        '<article class="course-list-home-card" data-listed-course="' +
        h(id) +
        '"><span class="story-kicker">' +
        symbol(icon, unit.icon) +
        ' ' +
        (unit.type === 'teaching' ? '教学单元' : '综合应用') +
        '</span>' +
        (sanitizeCourseList(list).items[id]?.priority === true
          ? '<span class="study-priority-badge">优先学习</span>'
          : '') +
        '<h3>' +
        h(unit.title) +
        '</h3><p>' +
        h(status.progressText) +
        '</p><div class="course-list-home-actions"><button type="button" class="secondary-button" id="course-list-start-' +
        h(id) +
        '" data-action="unit-open" data-unit="' +
        h(id) +
        '">' +
        h(status.actionLabel) +
        ' ' +
        symbol(icon, 'arrow') +
        '</button><button type="button" class="ghost-button" id="course-list-preview-' +
        h(id) +
        '" data-action="unit-preview-open" data-unit="' +
        h(id) +
        '">预览内容</button>' +
        renderCourseListControl(id, {
          selected: true,
          state: states?.[id],
          profileId,
          id: 'course-list-home-toggle-' + id,
          icon,
        }) +
        '</div></article>'
      );
    })
    .join('');
  return (
    '<section id="course-list-home-panel" class="course-list-home" aria-labelledby="course-list-home-title"><div class="journey-heading"><div><span class="eyebrow">COURSES YOU CHOSE</span><h2 id="course-list-home-title">我的学习清单</h2><p>先留下感兴趣的课程，按自己的节奏开始。加入清单不记作学过。</p></div><button type="button" class="ghost-button" data-action="course-list-show">查看清单 ' +
    ids.length +
    ' 课 ' +
    symbol(icon, 'arrow') +
    '</button><button type="button" class="ghost-button" data-action="browse-study-list">整理清单</button></div><div class="course-list-home-grid">' +
    items +
    '</div></section>'
  );
}

/** The host owns storage. A failed preference change retains its original intent and identity. */
export function createCourseListController({
  getList,
  getProfileId,
  getReturnFocus,
  onCommit,
  onChange,
  toast,
} = {}) {
  let generation = 0;
  let owner = null;
  const drafts = new Map();
  const currentOwner = () => getProfileId?.() ?? null;
  function scope() {
    const active = currentOwner();
    if (owner !== active) {
      generation++;
      drafts.clear();
      owner = active;
    }
    return typeof active === 'string' && active.length > 0;
  }
  const valid = (draft) =>
    draft.owner === currentOwner() && draft.token === generation && drafts.get(draft.change.unitId) === draft;
  function state(unitId) {
    if (!scope()) return null;
    const draft = drafts.get(unitId);
    return draft
      ? {
          stage: draft.stage,
          wanted: draft.change.selected,
          ...(draft.change.kind === 'priority' ? { kind: 'priority', priority: draft.change.priority } : {}),
        }
      : null;
  }
  function states() {
    if (!scope()) return {};
    return Object.fromEntries([...drafts.keys()].map((id) => [id, state(id)]));
  }
  function focusAfter(draft) {
    const doc = globalThis.document;
    if (!draft.focusId || doc?.activeElement !== draft.focusAnchor) return;
    const original = doc?.getElementById(draft.focusId);
    const target =
      original?.dataset.unit === draft.change.unitId
        ? original
        : !doc?.querySelector?.('dialog[open]')
          ? getReturnFocus?.()
          : null;
    if (
      target?.isConnected !== false &&
      !target?.disabled &&
      target?.focus &&
      (!target.getClientRects || target.getClientRects().length)
    )
      target.focus({ preventScroll: true });
  }
  function finish(draft, result) {
    if (!valid(draft)) return { ok: false, error: 'cancelled' };
    const ok = result === true || result?.ok === true;
    if (ok || ['list-updated', 'not-listed'].includes(result?.error)) drafts.delete(draft.change.unitId);
    else draft.stage = 'failed';
    onChange?.();
    if (draft.owner !== currentOwner() || draft.token !== generation)
      return { ok: false, error: 'cancelled' };
    focusAfter(draft);
    if (ok)
      toast?.(
        draft.change.kind === 'priority'
          ? draft.change.priority
            ? '已设为优先学习。'
            : '已取消这课的优先选择。'
          : draft.change.selected
            ? '已加入这份档案的学习清单。'
            : '已移出学习清单。',
      );
    else if (result?.error === 'list-updated') toast?.('清单已在另一个页面更新，已显示最新选择。');
    else if (result?.error === 'not-listed') toast?.('这课已不在学习清单中，已更新显示。');
    return ok ? { ok: true } : { ok: false, error: result?.error ?? 'save-failed' };
  }
  function run(draft, button) {
    draft.stage = 'pending';
    if (button?.id && globalThis.document?.activeElement === button) draft.focusId = button.id;
    draft.promise = Promise.resolve()
      .then(() => {
        if (!valid(draft)) return { ok: false, error: 'cancelled' };
        return onCommit?.({ ...draft.change }, draft.owner, { shouldCommit: () => valid(draft) });
      })
      .then(
        (result) => finish(draft, result),
        () => finish(draft, { ok: false, error: 'save-failed' }),
      );
    onChange?.();
    draft.focusAnchor = globalThis.document?.activeElement;
    return draft.promise;
  }
  function change(unitId, selected, profileId = currentOwner(), button) {
    if (!scope() || profileId !== currentOwner() || !getUnitMetadata(unitId) || typeof selected !== 'boolean')
      return Promise.resolve({ ok: false, error: 'invalid-change' });
    const existing = drafts.get(unitId);
    if (existing?.stage === 'pending') return existing.promise;
    if (existing?.change.kind !== 'priority' && existing?.change.selected === selected)
      return run(existing, button);
    const list = sanitizeCourseList(getList?.());
    const draft = {
      owner: profileId,
      token: generation,
      stage: 'pending',
      change: {
        unitId,
        selected,
        id: changeId(),
        at: Date.now(),
        expectedId: list.items[unitId]?.id ?? null,
      },
      focusId: null,
    };
    drafts.set(unitId, draft);
    return run(draft, button);
  }
  function prioritize(unitId, priority, profileId = currentOwner(), button) {
    if (!scope() || profileId !== currentOwner() || !getUnitMetadata(unitId) || typeof priority !== 'boolean')
      return Promise.resolve({ ok: false, error: 'invalid-change' });
    const existing = drafts.get(unitId);
    if (existing?.stage === 'pending') return existing.promise;
    if (existing?.change.kind === 'priority' && existing.change.priority === priority)
      return run(existing, button);
    const list = sanitizeCourseList(getList?.());
    if (!list.items[unitId]?.selected) {
      drafts.delete(unitId);
      onChange?.();
      return Promise.resolve({ ok: false, error: 'not-listed' });
    }
    const draft = {
      owner: profileId,
      token: generation,
      stage: 'pending',
      change: {
        kind: 'priority',
        unitId,
        selected: true,
        priority,
        id: changeId(),
        at: Date.now(),
        expectedId: list.items[unitId].id,
      },
      focusId: null,
    };
    drafts.set(unitId, draft);
    return run(draft, button);
  }
  function handleAction(action, button) {
    if (
      ![
        'course-list-toggle',
        'course-list-priority',
        'course-list-save-retry',
        'course-list-cancel-save',
      ].includes(action)
    )
      return false;
    if (button?.disabled || button?.isConnected === false) return true;
    if (!scope() || button?.dataset?.profile !== currentOwner() || !getUnitMetadata(button?.dataset?.unit))
      return false;
    const id = button.dataset.unit;
    if (action === 'course-list-priority') {
      if (!['true', 'false'].includes(button.dataset.priority)) return false;
      void prioritize(id, button.dataset.priority !== 'true', currentOwner(), button);
    } else if (action === 'course-list-toggle') {
      if (!['true', 'false'].includes(button.dataset.selected)) return false;
      void change(id, button.dataset.selected !== 'true', currentOwner(), button);
    } else {
      const draft = drafts.get(id);
      if (draft?.stage !== 'failed') return false;
      if (action === 'course-list-save-retry') void run(draft, button);
      else {
        drafts.delete(id);
        onChange?.();
      }
    }
    return true;
  }
  function cancel() {
    generation++;
    drafts.clear();
    owner = currentOwner();
  }
  return { change, prioritize, getState: state, getStates: states, handleAction, cancel };
}
