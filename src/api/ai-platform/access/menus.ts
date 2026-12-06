// System supplies the authorized tree. Provisioning can only hide entries already in that tree.
export interface AiMenuAccess {
  studio: boolean
  creation: boolean
  assistants: boolean
  reviews: boolean
}
const featureByView = new Map<string, keyof AiMenuAccess>([
  ['ai-platform/studio/index', 'studio'],
  ['ai-platform/creation/index', 'creation'],
  ['ai-platform/assistant/index', 'assistants'],
  ['ai-platform/review/index', 'reviews']
])
const homeTenantViews = new Set(['mobile-app/settings/index', 'ai-platform/usage/index'])

function viewOf(menu: AppCustomRouteRecordRaw) {
  return menu.component?.split('?')[0]
}
export function hasAiMenus(menus: AppCustomRouteRecordRaw[], includeHomeTenant = false): boolean {
  return menus.some(
    (m) =>
      featureByView.has(viewOf(m)) ||
      (includeHomeTenant && homeTenantViews.has(viewOf(m))) ||
      (m.children && hasAiMenus(m.children, includeHomeTenant))
  )
}
export function isMenuAccess(value: unknown): value is AiMenuAccess {
  return (
    typeof value === 'object' &&
    value !== null &&
    [...featureByView.values()].every(
      (key) => typeof (value as Record<string, unknown>)[key] === 'boolean'
    )
  )
}
export function applyMenuAccess(
  menus: AppCustomRouteRecordRaw[],
  access: AiMenuAccess,
  visiting = false
): AppCustomRouteRecordRaw[] {
  const projected = menus.map((menu) => {
    const feature = featureByView.get(viewOf(menu))
    if (
      menu.visible &&
      ((feature && !access[feature]) || (visiting && homeTenantViews.has(viewOf(menu))))
    )
      return { ...menu, visible: false }
    if (!menu.children?.length) return menu
    const children = applyMenuAccess(menu.children, access, visiting)
    if (children === menu.children) return menu
    const lostLastVisible =
      menu.children.some((child) => child.visible) && !children.some((child) => child.visible)
    return { ...menu, children, visible: lostLastVisible ? false : menu.visible }
  })
  if (projected.every((menu, index) => menu === menus[index])) return menus
  // Change the landing child only if this projection specifically hid the first one.
  if (menus[0]?.visible && !projected[0].visible)
    return [...projected.filter((m) => m.visible), ...projected.filter((m) => !m.visible)]
  return projected
}
