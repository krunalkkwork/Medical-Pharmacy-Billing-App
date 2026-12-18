import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { cx, num } from '../../utils/format';

export function SortTh({ label, field, sort, onSort, className }) {
  const active = sort.field === field;
  const Icon = !active ? ChevronsUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th
      className={cx('sortable', active && 'sorted', className)}
      onClick={() => onSort({ field, dir: active && sort.dir === 'asc' ? 'desc' : 'asc' })}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
    >
      {label}
      <span className="sort-ind"><Icon /></span>
    </th>
  );
}

export function Pagination({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="pagination">
      <span className="num">
        Showing <strong>{num(from)}–{num(to)}</strong> of {num(total)}
      </span>
      <div className="pages">
        <button className="btn btn-sm btn-icon" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft />
        </button>
        <span className="num" style={{ padding: '0 6px' }}>
          {page} / {pages}
        </span>
        <button className="btn btn-sm btn-icon" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight />
        </button>
      </div>
    </div>
  );
}

export function sortBy(rows, { field, dir }, getters = {}) {
  const get = getters[field] || ((r) => r[field]);
  const m = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = get(a);
    const y = get(b);
    if (x == null) return 1;
    if (y == null) return -1;
    if (typeof x === 'string') return x.localeCompare(y) * m;
    return (x - y) * m;
  });
}
