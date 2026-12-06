import { getUnitSummary } from './unit-state.js';
import { getWritingSummary } from './writing-state.js';
import { getListeningSummary } from './listening-state.js';
import { LESSONS } from './lessons.js';
import { getWarmupProgress } from './state.js';
import { getConversationSummary } from './conversation-state.js';
import { getFoundationSummary } from './foundation-state.js';
import {
  sanitizeProfiles,
  getActiveProfile,
  createProfile,
  editProfile,
  switchProfile,
  updateActiveSave,
  deleteProfile,
  serializeBackup,
  parseBackup,
  importBackup,
  canRestoreBackup,
  restoreBackup,
  MAX_BACKUP_BYTES,
} from './profiles.js';

const PROFILE_LIMIT = 5;
const LESSON_IDS = LESSONS.map((lesson) => lesson.id);
const AVATARS = [
  { id: 'compass', label: '指南针' },
  { id: 'leaf', label: '绿叶' },
  { id: 'book', label: '书本' },
  { id: 'cup', label: '杯子' },
  { id: 'star', label: '星星' },
];
const MESSAGES = {
  capacity: '这台设备最多保存 5 份学习档案。',
  'not-found': '这份档案已经不在这里，请从列表重新选择。',
  'last-profile': '至少要保留一份学习档案，可以先新增一份再删除。',
  'invalid-profile': '请填写 1–20 字的昵称，并选择列表里的头像。',
  'invalid-json': '文件内容不是有效的 JSON，请选择此前导出的学习备份。',
  'invalid-backup': '这份备份的内容不完整，请重新选择备份文件。',
  'empty-backup': '这份备份没有学习档案，请选择另一份文件。',
  unsupported: '这个文件不是支持的学习备份。',
  'too-large': '文件超过 8 MB，请选择此前导出的学习备份。',
  'not-empty': '当前档案已有内容或自定义设置，请重新选择文件查看导入方式。',
  'save-failed': '这次档案操作没有完成，请保持页面打开，再试一次。',
};

/**
 * Root owns event listeners and persistence. Importing this module never reads the DOM.
 * Route dialog cancel events to cancel(event), which restores focus without global listeners.
 */
export function createProfilesController({
  getBundle,
  applyBundle,
  getSave,
  onSettings,
  icon,
  escapeHtml,
  openDialog,
  closeDialog,
  stopSpeaking,
  toast,
}) {
  const h = escapeHtml;
  const $ = (id) => globalThis.document?.getElementById(id);
  let opener = null;
  let backupOpener = null;
  let deleteOpener = null;
  let editor = null;
  let deleteId = null;
  let pending = null;
  let imported = [];
  let importKind = 'append';
  let fileRequest = 0;
  let committing = false;
  let commitRequest = 0;
  let status = { kind: 'idle', message: '', filename: '' };

  function snapshot() {
    const bundle = sanitizeProfiles(getBundle(), LESSON_IDS);
    const current = getSave?.();
    return current ? updateActiveSave(bundle, current).bundle : bundle;
  }

  function focus(element) {
    if (element?.isConnected && typeof element.focus === 'function') element.focus({ preventScroll: true });
  }

  function focusOrigin() {
    if (opener?.isConnected) focus(opener);
    else focus(globalThis.document?.querySelector('[data-action="profiles-open"]') || $('main-view'));
  }

  const buttonId = (button) => button?.dataset?.profile || button?.dataset?.profileId;
  const messageFor = (error) => MESSAGES[error] || '这次操作没有完成，请再试一次。';
  function commit(result, onSuccess, onFailure = (error) => toast(messageFor(error))) {
    if (!result.ok) {
      onFailure(result.error);
      return;
    }
    committing = true;
    const request = ++commitRequest;
    const finish = (accepted) => {
      if (request !== commitRequest) return;
      committing = false;
      if (accepted?.ok === false) {
        onFailure(accepted.error);
        return;
      }
      onSuccess({ ...result, bundle: accepted?.bundle || result.bundle });
    };
    const fail = () => {
      if (request !== commitRequest) return;
      committing = false;
      onFailure('save-failed');
    };
    try {
      const accepted = applyBundle(result.bundle, { shouldCommit: () => request === commitRequest });
      if (accepted?.then) accepted.then(finish, fail);
      else finish(accepted);
    } catch {
      fail();
    }
  }
  function cancelCommit() {
    commitRequest += 1;
    committing = false;
  }
  const progress = (profile) => {
    const completed = LESSON_IDS.filter((id) => Object.hasOwn(profile.save.completed, id)).length;
    const warmup = getWarmupProgress(profile.save);
    const conversation = getConversationSummary(profile.save.conversations);
    const foundation = getFoundationSummary(profile.save.foundations);
    const units = getUnitSummary(profile.save.units);
    const writing = getWritingSummary(profile.save.scenarioWriting);
    const listening = getListeningSummary(profile.save.scenarioListening);
    return `完成 ${completed} / ${LESSON_IDS.length} 关 · 热身 ${warmup.completedCount} / ${warmup.totalCount} · 对话 ${conversation.completedCount} / ${conversation.totalCount} · 基础包 ${foundation.completedCount} / ${foundation.totalCount} · 近期词句复练 ${foundation.practiceCount} 次 · 完整单元 ${units.completedCount} / ${units.totalCount}${writing.retainedCount || writing.completedCount ? ` · 情境表达 ${writing.completedCount} / ${writing.totalCount}` : ''}${listening.retainedCount || listening.completedCount ? ` · 情境听力 ${listening.completedCount} / ${listening.totalCount}` : ''}`;
  };

  function learnerCard(profile, activeId, count, controls = true) {
    const active = profile.id === activeId;
    return `<article class="learner-card" data-active="${active}" data-profile="${h(profile.id)}">
      <span class="learner-avatar" aria-hidden="true">${icon(profile.avatar)}</span>
      <div><h3 class="learner-name">${h(profile.name)}</h3><p class="learner-progress">${progress(profile)}</p>
      ${
        controls
          ? `<div class="learner-tools">
        <button type="button" class="ghost-button" data-action="profiles-edit" data-profile="${h(profile.id)}" aria-label="编辑${h(profile.name)}">编辑</button>
        <button type="button" class="ghost-button danger-button" data-action="profiles-delete" data-profile="${h(profile.id)}" aria-label="删除${h(profile.name)}"${count === 1 ? ' disabled' : ''}>删除</button>
      </div>`
          : ''
      }</div>
      ${
        active
          ? '<span class="learner-active">正在使用</span>'
          : `<button type="button" class="secondary-button" data-action="profiles-switch" data-profile="${h(profile.id)}" aria-label="切换到${h(profile.name)}的档案">切换到这个档案</button>`
      }
    </article>`;
  }

  function renderProfiles() {
    const dialog = $('profiles-dialog');
    if (!dialog) return;
    const bundle = snapshot();
    const current = getActiveProfile(bundle);
    const form = editor || { mode: 'new', id: '', name: '', avatar: 'compass' };
    const full = bundle.profiles.length >= PROFILE_LIMIT;
    dialog.innerHTML = `<div class="settings-topbar"><div><span class="eyebrow">YOUR LEARNING PROFILES</span><h2 id="profiles-title">每个人都有自己的进度</h2></div>
      <button type="button" class="icon-button" data-action="profiles-close" aria-label="关闭学习档案">${icon('close')}</button></div>
      <p class="profile-hint">当前浏览器的这个网址保存了 ${bundle.profiles.length} / ${PROFILE_LIMIT} 份档案。学习进度会自动保存在当前浏览器。</p>
      <div class="profile-list">${bundle.profiles.map((profile) => learnerCard(profile, bundle.activeId, bundle.profiles.length)).join('')}</div>
      <details id="profile-editor"${editor ? ' open' : ''}>
        <summary${form.mode !== 'edit' ? ' data-action="profiles-new"' : ''}>${form.mode === 'edit' ? `编辑「${h(form.name)}」的昵称和头像` : '新增一份学习档案'}</summary>
        ${
          full && form.mode !== 'edit'
            ? '<p class="profile-hint">这台设备已经有 5 份学习档案了。</p>'
            : `<form id="profile-form" class="profile-form" data-mode="${form.mode}" data-profile="${h(form.id || '')}">
            <label for="profile-name">昵称（最多 20 字）</label>
            <input id="profile-name" name="name" class="text-input" type="text" value="${h(form.name)}" maxlength="40" autocomplete="off" required aria-describedby="profile-name-help">
            <p id="profile-name-help" class="profile-hint">可以用昵称。每份档案分别保存课程、热身、复习、对话和基础包记录。</p>
            <span id="profile-avatar-label" class="profile-hint">选一个头像</span>
            <div class="avatar-options" role="group" aria-labelledby="profile-avatar-label">
              ${AVATARS.map((avatar) => `<button type="button" class="avatar-option" data-action="profiles-avatar" data-avatar="${avatar.id}" aria-label="${avatar.label}" aria-pressed="${avatar.id === form.avatar}">${icon(avatar.id)}</button>`).join('')}
            </div><input name="avatar" type="hidden" value="${h(form.avatar)}">
            <p id="profile-form-message" class="profile-hint" role="alert" hidden></p>
            <button class="primary-button" type="submit" data-action="profiles-create">${form.mode === 'edit' ? '保存昵称和头像' : '创建并使用这个档案'} ${icon('arrow')}</button>
          </form>`
        }
      </details>
      <div class="profile-actions">
        <button type="button" class="secondary-button" data-action="profiles-settings" aria-label="调整${h(current.name)}的学习方式">调整当前档案的学习方式 ${icon('settings')}</button>
        <div><button type="button" class="ghost-button" data-action="profiles-export">导出全部备份</button>
        <button type="button" class="ghost-button" data-action="profiles-import">导入备份</button></div>
      </div>`;
  }

  function open(button) {
    if (!$('profiles-dialog')) return false;
    stopSpeaking();
    if (!isActive()) opener = button || globalThis.document?.activeElement;
    editor = null;
    renderProfiles();
    openDialog($('profiles-dialog'));
    return true;
  }

  function closeAll(restoreFocus = true) {
    cancelCommit();
    fileRequest += 1;
    pending = null;
    imported = [];
    deleteId = null;
    editor = null;
    status = { kind: 'idle', message: '', filename: '' };
    stopSpeaking();
    for (const id of ['profile-delete-dialog', 'backup-dialog', 'profiles-dialog']) {
      if ($(id)?.open) closeDialog($(id));
    }
    if (restoreFocus) focusOrigin();
  }

  function closeBackup() {
    cancelCommit();
    fileRequest += 1;
    pending = null;
    imported = [];
    status = { kind: 'idle', message: '', filename: '' };
    stopSpeaking();
    if ($('backup-dialog')?.open) closeDialog($('backup-dialog'));
    if (backupOpener?.isConnected) focus(backupOpener);
    else if ($('profiles-dialog')?.open)
      focus($('profiles-dialog').querySelector('[data-action="profiles-import"]'));
    else focusOrigin();
  }

  function closeDelete() {
    cancelCommit();
    deleteId = null;
    stopSpeaking();
    if ($('profile-delete-dialog')?.open) closeDialog($('profile-delete-dialog'));
    if (deleteOpener?.isConnected) focus(deleteOpener);
    else if ($('profiles-dialog')?.open) focus($('profiles-dialog').querySelector('summary'));
    else focusOrigin();
  }

  function showEditor(id) {
    if (!$('profiles-dialog')?.open && !open()) return;
    const bundle = snapshot();
    const profile = id && bundle.profiles.find((item) => item.id === id);
    if (id && !profile) return toast(messageFor('not-found'));
    if (!id && bundle.profiles.length >= PROFILE_LIMIT) return toast(messageFor('capacity'));
    editor = profile
      ? { mode: 'edit', id, name: profile.name, avatar: profile.avatar }
      : { mode: 'new', id: '', name: '', avatar: 'compass' };
    renderProfiles();
    focus($('profile-name'));
  }

  function formMessage(message) {
    const element = $('profile-form-message');
    if (element) {
      element.textContent = message;
      element.hidden = !message;
    }
  }

  function handleSubmit(form) {
    if (form?.id !== 'profile-form') return false;
    if (committing) return true;
    const nameInput = form.elements.namedItem('name');
    const name = String(nameInput?.value || '')
      .replace(/[\u0000-\u001F\u007F]/gu, ' ')
      .replace(/\s+/gu, ' ')
      .trim();
    const avatar = form.elements.namedItem('avatar')?.value;
    if (!name || Array.from(name).length > 20 || !AVATARS.some((item) => item.id === avatar)) {
      formMessage(messageFor('invalid-profile'));
      focus(nameInput);
      return true;
    }
    const editing = form.dataset.mode === 'edit';
    const result = editing
      ? editProfile(snapshot(), form.dataset.profile, { name, avatar })
      : createProfile(snapshot(), { name, avatar });
    if (!result.ok) {
      formMessage(messageFor(result.error));
      return true;
    }
    stopSpeaking();
    commit(
      result,
      (accepted) => {
        editor = null;
        if (editing) {
          renderProfiles();
          focus(
            $('profiles-dialog')?.querySelector(
              `[data-action="profiles-edit"][data-profile="${accepted.profileId}"]`,
            ),
          );
          toast(`已保存「${name}」的昵称和头像。`);
        } else {
          closeAll();
          toast(`已新增并切换到「${name}」。从第一句开始就好。`);
        }
      },
      (error) => formMessage(messageFor(error)),
    );
    return true;
  }

  function selectAvatar(button) {
    const avatar = button?.dataset?.avatar;
    const form = $('profile-form');
    if (!form || !AVATARS.some((item) => item.id === avatar)) return;
    form.elements.namedItem('avatar').value = avatar;
    for (const choice of form.querySelectorAll('[data-action="profiles-avatar"]')) {
      choice.setAttribute('aria-pressed', String(choice.dataset.avatar === avatar));
    }
    if (editor) editor.avatar = avatar;
  }

  function switchLearner(id) {
    const result = switchProfile(snapshot(), id);
    if (!result.ok) return toast(messageFor(result.error));
    stopSpeaking();
    commit(result, (accepted) => {
      const name = getActiveProfile(accepted.bundle).name;
      closeAll();
      toast(`已切换到「${name}」的学习档案。`);
    });
  }

  function requestDelete(button) {
    const bundle = snapshot();
    const profile = bundle.profiles.find((item) => item.id === buttonId(button));
    if (!profile) return toast(messageFor('not-found'));
    if (bundle.profiles.length === 1) return toast(messageFor('last-profile'));
    const dialog = $('profile-delete-dialog');
    if (!dialog) return;
    deleteId = profile.id;
    deleteOpener = button || globalThis.document?.activeElement;
    stopSpeaking();
    dialog.innerHTML = `<div class="settings-topbar"><div><span class="eyebrow">DELETE ONE PROFILE</span><h2 id="profile-delete-title">删除「${h(profile.name)}」的档案？</h2></div>
      <button type="button" class="icon-button" data-action="profiles-delete-cancel" aria-label="取消删除">${icon('close')}</button></div>
      <p class="profile-hint">${h(profile.name)}：${progress(profile)}。</p>
      <p class="profile-hint">确认后，这份档案的课程、热身、复习、对话、基础包、完整单元记录和学习设置会从当前浏览器删除。其他档案会保留。</p>
      <p class="profile-hint">如果想保留这份进度，可以取消删除。</p>
      <div class="backup-actions"><button type="button" class="secondary-button" data-action="profiles-delete-cancel">保留这份档案</button>
      <button type="button" class="primary-button danger-button" data-action="profiles-delete-confirm">确认删除「${h(profile.name)}」</button></div>`;
    openDialog(dialog);
    focus(dialog.querySelector('[data-action="profiles-delete-cancel"].secondary-button'));
  }

  function confirmDelete() {
    if (!deleteId) return;
    const bundle = snapshot();
    const name = bundle.profiles.find((profile) => profile.id === deleteId)?.name || '';
    const result = deleteProfile(bundle, deleteId);
    if (!result.ok) {
      closeDelete();
      renderProfiles();
      focus($('profiles-dialog')?.querySelector('summary'));
      return toast(messageFor(result.error));
    }
    stopSpeaking();
    commit(
      result,
      () => {
        closeDelete();
        renderProfiles();
        focus($('profiles-dialog')?.querySelector('summary'));
        toast(`已删除「${name}」的档案。`);
      },
      (error) => {
        closeDelete();
        renderProfiles();
        focus($('profiles-dialog')?.querySelector('summary'));
        toast(messageFor(error));
      },
    );
  }

  function exportAll() {
    stopSpeaking();
    let url;
    let link;
    try {
      const now = Date.now();
      const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Shanghai',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        })
          .formatToParts(new Date(now))
          .map((part) => [part.type, part.value]),
      );
      const filename = `lingoquest-backup-${parts.year}-${parts.month}-${parts.day}.json`;
      const blob = new Blob([serializeBackup(snapshot(), now)], {
        type: 'application/json;charset=utf-8',
      });
      url = URL.createObjectURL(blob);
      link = globalThis.document.createElement('a');
      link.href = url;
      link.download = filename;
      link.hidden = true;
      globalThis.document.body.append(link);
      link.click();
      link.remove();
      const downloadUrl = url;
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      url = null;
      toast(`备份已生成：${filename}。`);
    } catch (error) {
      link?.remove();
      if (url) URL.revokeObjectURL(url);
      toast(
        error instanceof RangeError && error.message === 'backup-too-large'
          ? '档案内容超过8MiB备份上限，请保留当前浏览器中的档案。'
          : '这个浏览器暂时无法生成备份，请换一个浏览器再试。',
      );
    }
  }

  function renderBackup() {
    const dialog = $('backup-dialog');
    if (!dialog) return;
    const bundle = snapshot();
    const active = getActiveProfile(bundle);
    const restoring = pending?.mode === 'restore';
    const fresh = canRestoreBackup(bundle);
    const slots = restoring && fresh ? PROFILE_LIMIT : PROFILE_LIMIT - bundle.profiles.length;
    const canFit = pending && pending.parsed.profiles.length <= slots && (!restoring || fresh);
    const allowed = status.kind === 'preview' && canFit;
    const busy = status.kind === 'reading';
    const success = status.kind === 'success';
    const title = success
      ? importKind === 'restore'
        ? '学习档案已恢复'
        : '学习档案已导入'
      : restoring
        ? '恢复到这台设备'
        : '导入学习备份';
    dialog.innerHTML = `<div class="settings-topbar"><div><span class="eyebrow">KEEP YOUR LEARNING</span><h2 id="backup-title">${title}</h2></div>
      <button type="button" class="icon-button" data-action="profiles-import-cancel" aria-label="关闭备份面板">${icon('close')}</button></div>
      ${
        success
          ? `<p class="profile-hint" role="status">已${importKind === 'restore' ? '恢复' : '新增'} ${imported.length} 份学习档案。现在使用「${h(active.name)}」。</p>
        <div class="profile-list">${imported.map((profile) => learnerCard(profile, bundle.activeId, bundle.profiles.length, false)).join('')}</div>`
          : `<p class="profile-hint">选择此前导出的 JSON 备份，先查看里面的档案，再确认导入。</p>
          ${busy ? `<p class="profile-hint" role="status">正在读取「${h(status.filename)}」…</p>` : ''}
          ${
            pending
              ? `<section class="backup-preview" aria-label="待导入档案预览">
            <p>「${h(pending.filename)}」包含 ${pending.parsed.profiles.length} 份档案。${pending.parsed.source === 'legacy' ? '这是旧版单人进度。' : ''}</p>
            <p>${
              restoring
                ? fresh
                  ? `这台设备只有初次使用的默认空档案，可恢复 ${PROFILE_LIMIT} 份。确认后恢复这 ${pending.parsed.profiles.length} 份档案，并开始使用第一份「${h(pending.parsed.profiles[0].name)}」。`
                  : '这台设备的档案内容已变化，请重新选择备份文件查看当前导入方式。'
                : `这台设备已有 ${bundle.profiles.length} 份档案，可用 ${slots} 个位置。现有档案会保留，导入后仍使用「${h(active.name)}」。`
            }</p>
            ${pending.parsed.profiles.map((profile) => `<div class="backup-profile"><span aria-hidden="true">${icon(profile.avatar)}</span><strong>${h(profile.name)}</strong><span>${progress(profile)}</span></div>`).join('')}
            ${!canFit ? `<p role="alert">${h(restoring && !fresh ? messageFor('not-empty') : `需要 ${pending.parsed.profiles.length} 个位置，现在有 ${slots} 个。可以取消并先整理现有档案。`)}</p>` : ''}
          </section>`
              : ''
          }
          ${status.kind === 'error' ? `<p class="profile-hint" role="alert">${h(status.message)}</p>` : ''}`
      }
      <div class="backup-actions">
        <button type="button" class="secondary-button" data-action="profiles-import-cancel">${success ? '返回档案列表' : '取消'}</button>
        ${
          !success
            ? `<button type="button" class="${pending ? 'secondary-button' : 'primary-button'}" data-action="profiles-import"${busy ? ' disabled' : ''}>${pending ? '重新选择文件' : '选择备份文件'}</button>
          ${pending ? `<button type="button" class="primary-button" data-action="profiles-import-confirm"${!allowed ? ' disabled' : ''}>${restoring ? `确认恢复 ${pending.parsed.profiles.length} 份档案` : `确认导入 ${pending.parsed.profiles.length} 份档案`}</button>` : ''}`
            : ''
        }
      </div>`;
  }

  function chooseFile(button) {
    const dialog = $('backup-dialog');
    const input = $('backup-file');
    if (!dialog || !input) return;
    stopSpeaking();
    if (!dialog.open) {
      if (!isActive()) opener = button || globalThis.document?.activeElement;
      backupOpener = button || globalThis.document?.activeElement;
      pending = null;
      imported = [];
      status = { kind: 'idle', message: '', filename: '' };
      renderBackup();
      openDialog(dialog);
    }
    input.value = '';
    input.click();
  }

  async function handleFile(input) {
    if (input?.id !== 'backup-file') return false;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return true;
    const dialog = $('backup-dialog');
    if (!dialog) return true;
    if (!dialog.open) {
      if (!isActive()) opener = globalThis.document?.activeElement;
      backupOpener = globalThis.document?.activeElement;
      openDialog(dialog);
    }
    const request = ++fileRequest;
    pending = null;
    imported = [];
    status = { kind: 'reading', message: '', filename: String(file.name || '学习备份.json') };
    renderBackup();
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('too-large');
      const contents = await file.text();
      if (request !== fileRequest || !dialog.open) return true;
      const parsed = parseBackup(contents, LESSON_IDS);
      if (!parsed.ok) {
        status = { ...status, kind: 'error', message: messageFor(parsed.error) };
      } else {
        pending = {
          parsed,
          filename: status.filename,
          mode: canRestoreBackup(snapshot()) ? 'restore' : 'append',
        };
        status = { ...status, kind: 'preview', message: '' };
      }
    } catch (error) {
      if (request !== fileRequest || !dialog.open) return true;
      status = {
        ...status,
        kind: 'error',
        message:
          error?.message === 'too-large'
            ? messageFor('too-large')
            : '这个文件暂时读不开，请重新选择备份文件。',
      };
    }
    if (request === fileRequest && dialog.open) {
      renderBackup();
      focus(
        dialog.querySelector('[data-action="profiles-import-confirm"]:not([disabled])') ||
          dialog.querySelector('[data-action="profiles-import"].primary-button') ||
          dialog.querySelector('[data-action="profiles-import"]'),
      );
    }
    return true;
  }

  function confirmImport() {
    if (!pending || status.kind !== 'preview') return;
    const result =
      pending.mode === 'restore'
        ? restoreBackup(snapshot(), pending.parsed)
        : importBackup(snapshot(), pending.parsed);
    if (!result.ok) {
      status = { ...status, kind: 'error', message: messageFor(result.error) };
      renderBackup();
      return;
    }
    stopSpeaking();
    const mode = pending.mode;
    commit(
      result,
      (accepted) => {
        importKind = mode;
        imported = accepted.bundle.profiles.filter((profile) => accepted.importedIds.includes(profile.id));
        pending = null;
        editor = null;
        status = { kind: 'success', message: '', filename: '' };
        if ($('profiles-dialog')?.open) renderProfiles();
        renderBackup();
        focus(
          $('backup-dialog')?.querySelector('[data-action="profiles-switch"]') ||
            $('backup-dialog')?.querySelector('[data-action="profiles-import-cancel"].secondary-button'),
        );
      },
      (error) => {
        status = { ...status, kind: 'error', message: messageFor(error) };
        renderBackup();
        focus(
          $('backup-dialog')?.querySelector('[data-action="profiles-import"]') ||
            $('backup-dialog')?.querySelector('[data-action="profiles-import-cancel"].secondary-button'),
        );
      },
    );
  }

  function isActive() {
    return ['profiles-dialog', 'backup-dialog', 'profile-delete-dialog'].some((id) => Boolean($(id)?.open));
  }

  function cancel(eventOrDialog) {
    const id =
      typeof eventOrDialog === 'string' ? eventOrDialog : eventOrDialog?.target?.id || eventOrDialog?.id;
    if (id && !['profiles-dialog', 'backup-dialog', 'profile-delete-dialog'].includes(id)) return false;
    if (!isActive()) return false;
    eventOrDialog?.preventDefault?.();
    if (id === 'profile-delete-dialog' || (!id && $('profile-delete-dialog')?.open)) closeDelete();
    else if (id === 'backup-dialog' || (!id && $('backup-dialog')?.open)) closeBackup();
    else closeAll();
    return true;
  }

  function handleAction(action, button) {
    if (
      committing &&
      !['profiles-close', 'profiles-import-cancel', 'profiles-delete-cancel'].includes(action)
    )
      return action.startsWith('profiles-');
    switch (action) {
      case 'profiles-open':
        open(button);
        break;
      case 'profiles-close':
        closeAll();
        break;
      case 'profiles-new':
        if (button?.tagName !== 'SUMMARY') showEditor();
        break;
      case 'profiles-edit':
        showEditor(buttonId(button) || snapshot().activeId);
        break;
      case 'profiles-avatar':
        selectAvatar(button);
        break;
      case 'profiles-create':
        if (button?.type !== 'submit') handleSubmit($('profile-form'));
        break;
      case 'profiles-switch':
        switchLearner(buttonId(button));
        break;
      case 'profiles-delete':
        requestDelete(button);
        break;
      case 'profiles-delete-confirm':
        confirmDelete();
        break;
      case 'profiles-delete-cancel':
        closeDelete();
        break;
      case 'profiles-export':
        exportAll();
        break;
      case 'profiles-import':
        chooseFile(button);
        break;
      case 'profiles-import-confirm':
        confirmImport();
        break;
      case 'profiles-import-cancel':
        closeBackup();
        break;
      case 'profiles-settings':
        closeAll();
        onSettings();
        break;
      default:
        return false;
    }
    return true;
  }

  return { open, handleAction, handleSubmit, handleFile, cancel, isActive };
}
