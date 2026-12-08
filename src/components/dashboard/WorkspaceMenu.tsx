import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { MenuItem } from '@/config/roleMenuConfig';
import { cn } from '@/lib/utils';

type Props = {
  items: MenuItem[];
  pathname: string;
  expanded: string[];
  labelsVisible: boolean;
  toggle: (id: string) => void;
  onNavigate?: () => void;
};

function isMenuActive(item: MenuItem, path: string): boolean {
  return item.href === path || (item.children?.some(child => isMenuActive(child, path)) ?? false);
}

export function activeMenuGroups(items: MenuItem[], path: string, parent = ''): string[] {
  return items.flatMap(item => {
    if (!item.children?.length || !isMenuActive(item, path)) return [];
    const id = parent + '/' + item.label;
    return [id, ...activeMenuGroups(item.children, path, id)];
  });
}

export function WorkspaceMenu({ items, pathname, expanded, labelsVisible, toggle, onNavigate }: Props) {
  function render(list: MenuItem[], parent = '') {
    return list.map(item => {
      const id = parent + '/' + item.label;
      const Icon = item.icon;
      const group = !!item.children?.length;
      const open = labelsVisible && expanded.includes(id);
      const active = isMenuActive(item, pathname);
      const foreground = active
        ? 'bg-sidebar-primary text-sidebar-primary-foreground'
        : 'text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground';
      const linkStyle = parent
        ? cn('block rounded-lg px-3 py-2 text-sm transition-colors', active
          ? 'bg-sidebar-accent font-medium text-sidebar-primary'
          : 'text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground')
        : cn('flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors', foreground);
      return <li key={id}>
        {item.href && <Link to={item.href} title={item.label} className={linkStyle}
          aria-current={item.href === pathname ? 'page' : undefined} onClick={onNavigate}>
          {Icon && <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />}
          {labelsVisible && <span>{item.label}</span>}
        </Link>}
        {group && <><button type="button" title={item.label} aria-label={item.href ? item.label + ' submenu' : item.label}
          aria-expanded={open} onClick={() => toggle(id)}
          className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2.5 transition-colors', foreground)}>
          {!item.href && Icon && <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />}
          {labelsVisible && <><span className="flex-1 text-left text-sm font-medium">{item.href ? 'Submenu' : item.label}</span>
            <ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} aria-hidden="true" /></>}
        </button>
        <AnimatePresence>{open && <motion.ul className="ml-4 mt-1 space-y-1 overflow-hidden"
          initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
          {render(item.children ?? [], id)}
        </motion.ul>}</AnimatePresence></>}
      </li>;
    });
  }

  return <nav aria-label="School workspace navigation" className="flex-1 overflow-y-auto px-3 py-4">
    <ul className="space-y-1">{render(items)}</ul>
  </nav>;
}
