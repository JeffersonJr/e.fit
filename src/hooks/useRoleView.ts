import { useSyncExternalStore } from 'react';

export type RoleView = 'admin' | 'personal' | 'student' | 'user';

const STORAGE_KEY = 'efit-admin-role-view';
const ROLE_VIEW_EVENT = 'efit-role-view-change';

function getRoleView(): RoleView {
  const value = localStorage.getItem(STORAGE_KEY);
  return value === 'admin' || value === 'personal' || value === 'student' || value === 'user' ? value : 'admin';
}

function subscribe(callback: () => void) {
  window.addEventListener(ROLE_VIEW_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(ROLE_VIEW_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

export function setRoleView(role: RoleView) {
  localStorage.setItem(STORAGE_KEY, role);
  window.dispatchEvent(new Event(ROLE_VIEW_EVENT));
}

export function useRoleView(isAdmin: boolean, accountRole: RoleView = 'user'): [RoleView, (role: RoleView) => void] {
  const previewRole = useSyncExternalStore(subscribe, getRoleView, () => 'admin' as RoleView);
  return [isAdmin ? previewRole : accountRole, setRoleView];
}
