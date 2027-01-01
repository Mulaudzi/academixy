import { renderCampus } from './campus/public/entry';
const { pathname, search, hash } = window.location;
if (pathname === '/' && !search && !/[=?]/.test(hash)) {
  renderCampus();
} else {
  void import('./workspace');
}
