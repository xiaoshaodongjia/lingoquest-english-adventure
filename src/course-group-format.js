/** Authoring metadata groups real course IDs; it never defines learner unlocks. */
export function validateCourseGroups(input, catalogue) {
  const errors = [];
  const units = Array.isArray(catalogue)
    ? [...catalogue].sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
    : [];
  if (input?.schemaVersion !== 1 || !Array.isArray(input.groups)) {
    return { ok: false, errors: ['学习组登记需要schemaVersion 1与groups数组。'], groups: [] };
  }
  if (!units.length || units.length % 4 || input.groups.length !== units.length / 4)
    errors.push('学习组必须完整覆盖每组3教学＋1综合的课程。');
  const known = new Map(units.map((unit) => [unit.id, unit]));
  const groupIds = new Set();
  const covered = new Set();
  const groups = [];
  for (const [index, group] of input.groups.entries()) {
    if (!group || typeof group !== 'object' || Array.isArray(group)) {
      errors.push('学习组格式无效。');
      continue;
    }
    if (
      typeof group.id !== 'string' ||
      !/^course-group-[a-z0-9-]{1,100}$/u.test(group.id) ||
      groupIds.has(group.id)
    )
      errors.push('学习组ID无效或重复。');
    groupIds.add(group.id);
    if (typeof group.title !== 'string' || !group.title.trim() || group.title.length > 120)
      errors.push('学习组标题需要1–120个字符。');
    if (!Array.isArray(group.unitIds) || group.unitIds.length !== 4) {
      errors.push('每个学习组必须包含4个课程ID。');
      continue;
    }
    for (const [offset, id] of group.unitIds.entries()) {
      const unit = known.get(id);
      if (!unit || covered.has(id)) errors.push('课程ID未知或在学习组中重复：' + String(id));
      covered.add(id);
      if (unit?.type !== (offset === 3 ? 'application' : 'teaching'))
        errors.push('学习组需要依次3教学＋1综合：' + String(id));
      if (units[index * 4 + offset]?.id !== id) errors.push('学习组顺序与登记课程顺序不一致：' + String(id));
    }
    if (group.id !== 'course-group-' + String(group.unitIds[3]).replace(/^unit-/u, ''))
      errors.push('学习组ID应沿用综合单元的稳定身份。');
    groups.push({ id: group.id, title: group.title, unitIds: [...group.unitIds] });
  }
  if (covered.size !== units.length) errors.push('学习组存在未覆盖课程。');
  return { ok: errors.length === 0, errors, groups: errors.length ? [] : groups };
}
