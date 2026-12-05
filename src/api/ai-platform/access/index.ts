import request from '@/config/axios'
import { getTenantId, getVisitTenantId } from '@/utils/auth'
import { applyMenuAccess, hasAiMenus, isMenuAccess } from './menus'

export async function currentMenus(menus: AppCustomRouteRecordRaw[]) {
  const visiting = getVisitTenantId()
  if (visiting && String(visiting) !== String(getTenantId())) {
    return applyMenuAccess(
      menus,
      { studio: false, creation: false, assistants: false, reviews: false },
      true
    )
  }
  if (!hasAiMenus(menus)) return menus
  try {
    const access = await request.get({
      url: '/ai-platform/menu-access',
      silent: true,
      timeout: 3500
    })
    if (isMenuAccess(access)) return applyMenuAccess(menus, access)
  } catch {
    // Keep System's authorized links during an outage. The page reports the service failure.
  }
  return menus
}
