import React, {useEffect, useRef, useState} from 'react';
import type {
  CreditDealer,
  CreditSelection,
  MainDealer,
  MainSelection,
  SortState,
  ViewKey,
  ViewState,
} from '../types/dashboard';
import {
  SORT_FIELDS,
  applyDatePreset,
  buildReminder,
  fmtMaybeDate,
  formatDate,
  inr,
  parseDate,
  str,
} from '../utils/dashboard';

interface SwipeSheetProps {
  id: string;
  open: boolean;
  tall?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

const SwipeSheet: React.FC<SwipeSheetProps> = ({id, open, tall, onClose, children}) => {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const y0Ref = useRef<number | null>(null);
  const dyRef = useRef<number>(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    y0Ref.current = e.touches[0].clientY;
    dyRef.current = 0;
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none';
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (y0Ref.current === null || !sheetRef.current) return;
    const dy = Math.max(0, e.touches[0].clientY - y0Ref.current);
    dyRef.current = dy;
    sheetRef.current.style.transform = `translateY(${dy}px)`;
  };

  const handleTouchEnd = () => {
    if (sheetRef.current) {
      sheetRef.current.style.transition = '';
      sheetRef.current.style.transform = '';
    }
    if (dyRef.current > 90) {
      onClose();
    }
    y0Ref.current = null;
    dyRef.current = 0;
  };

  return (
    <div
      ref={sheetRef}
      id={id}
      className={`sheet${tall ? ' tall' : ''}${open ? ' show' : ''}`}
      role="dialog"
      aria-modal="true"
    >
      {React.Children.map(children, child => {
        if (React.isValidElement<{className?: string}>(child) && child.props.className === 'sheet-grab') {
          return React.cloneElement(child as React.ReactElement<React.HTMLAttributes<HTMLDivElement>>, {
            onTouchStart: handleTouchStart,
            onTouchMove: handleTouchMove,
            onTouchEnd: handleTouchEnd,
          });
        }
        return child;
      })}
    </div>
  );
};

interface FilterSheetProps {
  open: boolean;
  view: ViewKey;
  resultCount: number;
  mainState: ViewState<MainSelection>;
  creditState: ViewState<CreditSelection>;
  overdueState: ViewState<CreditSelection>;
  mainOptions: {
    dealer: string[];
    state: string[];
    status: string[];
    salesPerson: string[];
    salesPersonCounts: Record<string, number>;
  };
  creditOptions: {
    billingType: string[];
    creditDays: string[];
    salesPerson: string[];
    salesPersonCounts: Record<string, number>;
  };
  onClose: () => void;
  onReset: () => void;
  onUpdateMain: (updater: (prev: ViewState<MainSelection>) => ViewState<MainSelection>) => void;
  onUpdateCredit: (
    targetView: 'credit' | 'overdue',
    updater: (prev: ViewState<CreditSelection>) => ViewState<CreditSelection>
  ) => void;
}

export const FilterSheet: React.FC<FilterSheetProps> = ({
  open,
  view,
  resultCount,
  mainState,
  creditState,
  overdueState,
  mainOptions,
  creditOptions,
  onClose,
  onReset,
  onUpdateMain,
  onUpdateCredit,
}) => {
  const [dealerQuery, setDealerQuery] = useState('');

  useEffect(() => {
    if (!open) setDealerQuery('');
  }, [open]);

  const currentState = view === 'main' ? mainState : view === 'overdue' ? overdueState : creditState;

  const updateDate = (patch: {from?: string; to?: string; preset?: string}) => {
    if (view === 'main') {
      onUpdateMain(prev => ({...prev, ...patch}));
    } else {
      onUpdateCredit(view, prev => ({...prev, ...patch}));
    }
  };

  const handleDateInput = (which: 'from' | 'to', val: string) => {
    let nextFrom = which === 'from' ? val : currentState.from;
    let nextTo = which === 'to' ? val : currentState.to;
    if (nextFrom && nextTo && nextFrom > nextTo) {
      const tmp = nextFrom;
      nextFrom = nextTo;
      nextTo = tmp;
    }
    updateDate({from: nextFrom, to: nextTo, preset: ''});
  };

  const toggleMainSet = (key: keyof MainSelection, val: string) => {
    onUpdateMain(prev => {
      const next = new Set(prev.sel[key]);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return {...prev, sel: {...prev.sel, [key]: next}};
    });
  };

  const clearMainSet = (key: keyof MainSelection) => {
    onUpdateMain(prev => ({...prev, sel: {...prev.sel, [key]: new Set()}}));
  };

  const toggleCreditSet = (key: keyof CreditSelection, val: string) => {
    const target = view === 'overdue' ? 'overdue' : 'credit';
    onUpdateCredit(target, prev => {
      const next = new Set(prev.sel[key]);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return {...prev, sel: {...prev.sel, [key]: next}};
    });
  };

  const clearCreditSet = (key: keyof CreditSelection) => {
    const target = view === 'overdue' ? 'overdue' : 'credit';
    onUpdateCredit(target, prev => ({...prev, sel: {...prev.sel, [key]: new Set()}}));
  };

  const presets: Array<[string, string]> = [
    ['thisMonth', 'This Month'],
    ['lastMonth', 'Last Month'],
    ['last30', 'Last 30 Days'],
    ['thisFY', 'This FY'],
    ['lastFY', 'Last FY'],
  ];

  const q = dealerQuery.trim().toLowerCase();
  const visibleDealers = mainOptions.dealer.filter(n => !q || n.toLowerCase().includes(q));

  const renderChipGroup = (
    label: string,
    items: Array<[string, string]>,
    selectedSet: Set<string>,
    onToggle: (val: string) => void,
    onClear: () => void
  ) => {
    if (!items.length) return null;
    return (
      <div className="f-group">
        <div className="f-label">
          <span>{label}</span>
          {selectedSet.size > 0 && (
            <button type="button" className="link-btn" onClick={onClear}>
              Clear ({selectedSet.size})
            </button>
          )}
        </div>
        <div className="chips">
          {items.map(([val, lab]) => (
            <button
              type="button"
              key={val}
              className={`chip ${selectedSet.has(val) ? 'on' : ''}`}
              onClick={() => onToggle(val)}
            >
              {lab}
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderSalesPersonFilter = () => {
    const list = view === 'main' ? mainOptions.salesPerson : creditOptions.salesPerson;
    if (!list.length) return null;
    const counts = view === 'main' ? mainOptions.salesPersonCounts : creditOptions.salesPersonCounts;
    const selectedSet =
      view === 'main' ? mainState.sel.salesPerson : (currentState.sel as CreditSelection).salesPerson;
    const handleToggle = (val: string) => {
      if (view === 'main') toggleMainSet('salesPerson', val);
      else toggleCreditSet('salesPerson', val);
    };
    const handleClear = () => {
      if (view === 'main') clearMainSet('salesPerson');
      else clearCreditSet('salesPerson');
    };

    return (
      <div className="f-group">
        <div className="f-label">
          <span>👤 Sales Person</span>
          {selectedSet.size > 0 && (
            <button type="button" className="link-btn" onClick={handleClear}>
              Clear ({selectedSet.size})
            </button>
          )}
        </div>
        <div className="chips">
          {list.map((sp, idx) => {
            const isOn = selectedSet.has(sp);
            const cnt = counts[sp] || 0;
            return (
              <button
                type="button"
                key={sp}
                className={`chip sp-chip sp-c${idx % 8}${isOn ? ' on' : ''}`}
                onClick={() => handleToggle(sp)}
              >
                <span>{sp}</span>
                <span className="chip-cnt num">{cnt}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <SwipeSheet id="filterSheet" open={open} onClose={onClose}>
      <div className="sheet-grab">
        <div className="sheet-handle" />
        <div className="sheet-head">
          <div>
            <div className="sheet-title">Filters</div>
            <div className="sheet-sub">
              {view === 'main' ? 'Dealers dashboard' : view === 'overdue' ? 'Overdue page' : 'Credit billing page'}
            </div>
          </div>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      <div className="sheet-body">
        {renderSalesPersonFilter()}

        <div className="f-group">
          <div className="f-label">
            <span>📅 Billing Date Range</span>
            {(currentState.from || currentState.to) && (
              <button
                type="button"
                className="link-btn"
                onClick={() => updateDate({from: '', to: '', preset: ''})}
              >
                Clear
              </button>
            )}
          </div>
          <div className="chips">
            {presets.map(([val, lab]) => (
              <button
                type="button"
                key={val}
                className={`chip ${currentState.preset === val ? 'on' : ''}`}
                onClick={() => updateDate(applyDatePreset(currentState.preset, val))}
              >
                {lab}
              </button>
            ))}
          </div>
          <div className="date-row">
            <div>
              <label htmlFor="fFrom">From</label>
              <input
                type="date"
                id="fFrom"
                value={currentState.from}
                onChange={e => handleDateInput('from', e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="fTo">To</label>
              <input
                type="date"
                id="fTo"
                value={currentState.to}
                onChange={e => handleDateInput('to', e.target.value)}
              />
            </div>
          </div>
        </div>

        {view === 'main' ? (
          <>
            <div className="f-group">
              <div className="f-label">
                <span>🏢 Dealers</span>
                {mainState.sel.dealer.size > 0 && (
                  <button type="button" className="link-btn" onClick={() => clearMainSet('dealer')}>
                    Clear ({mainState.sel.dealer.size})
                  </button>
                )}
              </div>
              <input
                className="dealer-search"
                id="dealerSearch"
                placeholder="Search dealer in list..."
                autoComplete="off"
                value={dealerQuery}
                onChange={e => setDealerQuery(e.target.value)}
              />
              <div className="check-list" id="dealerList">
                {visibleDealers.length ? (
                  visibleDealers.map(name => (
                    <label key={name} className="check-item">
                      <input
                        type="checkbox"
                        checked={mainState.sel.dealer.has(name)}
                        onChange={() => toggleMainSet('dealer', name)}
                      />
                      <span>{name}</span>
                    </label>
                  ))
                ) : (
                  <div className="check-item">No dealers</div>
                )}
              </div>
            </div>

            {renderChipGroup(
              '🗺️ State',
              mainOptions.state.map(x => [x, x]),
              mainState.sel.state,
              val => toggleMainSet('state', val),
              () => clearMainSet('state')
            )}

            {renderChipGroup(
              '✅ Active Status',
              mainOptions.status.map(x => [x, x]),
              mainState.sel.status,
              val => toggleMainSet('status', val),
              () => clearMainSet('status')
            )}
          </>
        ) : (
          <>
            {renderChipGroup(
              '⚠️ Outstanding Status',
              [
                ['has', 'Outstanding'],
                ['no', 'Paid'],
              ],
              (currentState.sel as CreditSelection).outstanding,
              val => toggleCreditSet('outstanding', val),
              () => clearCreditSet('outstanding')
            )}

            {renderChipGroup(
              '🧾 Billing Type',
              creditOptions.billingType.map(x => [x, x]),
              (currentState.sel as CreditSelection).billingType,
              val => toggleCreditSet('billingType', val),
              () => clearCreditSet('billingType')
            )}

            {renderChipGroup(
              '⏳ Credit Days',
              creditOptions.creditDays.map(x => [x, `${x} Days`]),
              (currentState.sel as CreditSelection).creditDays,
              val => toggleCreditSet('creditDays', val),
              () => clearCreditSet('creditDays')
            )}
          </>
        )}
      </div>

      <div className="sheet-foot">
        <button type="button" className="btn btn-ghost" onClick={onReset}>
          Reset
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {`Show ${resultCount} Result${resultCount === 1 ? '' : 's'}`}
        </button>
      </div>
    </SwipeSheet>
  );
};

interface SortSheetProps {
  open: boolean;
  view: ViewKey;
  sort: SortState;
  onSelectSort: (col: string | null) => void;
  onClose: () => void;
}

export const SortSheet: React.FC<SortSheetProps> = ({open, view, sort, onSelectSort, onClose}) => {
  const dirLabel = (type: 'text' | 'num' | 'date', dir: 'asc' | 'desc') => {
    if (type === 'text') return dir === 'asc' ? 'A → Z ▲' : 'Z → A ▼';
    if (type === 'date') return dir === 'asc' ? 'Oldest first ▲' : 'Newest first ▼';
    return dir === 'asc' ? 'Low → High ▲' : 'High → Low ▼';
  };

  const handleClick = (col: string | null) => {
    onSelectSort(col);
    setTimeout(onClose, 220);
  };

  return (
    <SwipeSheet id="sortSheet" open={open} onClose={onClose}>
      <div className="sheet-grab">
        <div className="sheet-handle" />
        <div className="sheet-head">
          <div>
            <div className="sheet-title">Sort By</div>
            <div className="sheet-sub">Tap same option again to reverse order</div>
          </div>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      <div className="sheet-body">
        <div className={`sort-item ${!sort.col ? 'on' : ''}`} onClick={() => handleClick(null)}>
          <span>Default order</span>
          <span className="dir">{!sort.col ? '✓' : ''}</span>
        </div>
        {SORT_FIELDS[view].map(f => {
          const on = sort.col === f.col;
          return (
            <div key={f.col} className={`sort-item ${on ? 'on' : ''}`} onClick={() => handleClick(f.col)}>
              <span>{f.label}</span>
              <span className="dir">{on ? dirLabel(f.type, sort.dir) : ''}</span>
            </div>
          );
        })}
      </div>
    </SwipeSheet>
  );
};

interface DetailSheetProps {
  open: boolean;
  view: ViewKey;
  mainDealer: MainDealer | null;
  creditDealer: CreditDealer | null;
  onClose: () => void;
}

export const DetailSheet: React.FC<DetailSheetProps> = ({
  open,
  view,
  mainDealer,
  creditDealer,
  onClose,
}) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && bodyRef.current) {
      bodyRef.current.scrollTop = 0;
    }
  }, [open, mainDealer, creditDealer]);

  const miniStat = (cls: string, lbl: string, val: string | number, wide?: boolean) => (
    <div className={`stat ${cls}${wide ? ' wide' : ''}`}>
      <div className="lbl">{lbl}</div>
      <div className="val">{String(val)}</div>
    </div>
  );

  let title = '';
  let mobile = '';
  let sub = '';
  let content: React.ReactNode = null;
  let footer: React.ReactNode = null;

  if (view === 'main' && mainDealer) {
    let val = 0;
    let qty = 0;
    mainDealer.history.forEach(h => {
      val += Number(h.value) || 0;
      qty += Number(h.qty) || 0;
    });
    const n = mainDealer.history.length;
    const hist = mainDealer.history.slice().sort((a, b) => {
      const x = parseDate(a.date);
      const y = parseDate(b.date);
      return (y ? y.getTime() : 0) - (x ? x.getTime() : 0);
    });

    title = mainDealer.name;
    mobile = mainDealer.mobile;
    sub = [mainDealer.region, mainDealer.state, mainDealer.salesPerson, mainDealer.activeStatus]
      .map(x => x || '-')
      .join(' • ');

    content = (
      <>
        <div className="d-stats">
          {miniStat('s-blue', 'Total Invoices', n)}
          {miniStat('s-green', 'Total Value', inr(val))}
          {miniStat('s-orange', 'Total Quantity', qty)}
          {miniStat('s-purple', 'Avg / Invoice', inr(n ? val / n : 0))}
        </div>
        <div className="sec-title">{`Billing History (${n}) • Latest first`}</div>
        {hist.map((h, idx) => (
          <div key={idx} className="inv">
            <div className="inv-top">
              <div>
                <div className="inv-no">{str(h.product) || '-'}</div>
                <div className="inv-date">{`📅 ${formatDate(h.date)}`}</div>
              </div>
              <div className="inv-amt">{inr(Number(h.value) || 0)}</div>
            </div>
            <div className="tags">
              <span className="tag">{`Segment: ${str(h.partNo) || '-'}`}</span>
              <span className="tag">{`Qty: ${str(h.qty) || '-'}`}</span>
            </div>
          </div>
        ))}
      </>
    );
  } else if (view !== 'main' && creditDealer) {
    const isOd = view === 'overdue';
    const hist = creditDealer.history.slice().sort((a, b) => {
      if (isOd) return b.daysOverdue - a.daysOverdue;
      const x = parseDate(a.date);
      const y = parseDate(b.date);
      return (y ? y.getTime() : 0) - (x ? x.getTime() : 0);
    });

    title = creditDealer.name;
    mobile = creditDealer.mobile;
    sub = [
      creditDealer.region || '-',
      creditDealer.state || '-',
      `Sales Person: ${creditDealer.salesPerson || '-'}`,
    ].join(' • ');
    if (isOd && creditDealer.maxDays > 0) {
      sub += ` • Oldest: ${creditDealer.maxDays} days overdue`;
    }

    content = (
      <>
        <div className="d-stats">
          {miniStat(
            isOd ? 's-red' : 's-pink',
            isOd ? 'Total Overdue' : 'Outstanding',
            inr(creditDealer.totalBalance),
            true
          )}
          {miniStat('s-blue', 'Total Billed', inr(creditDealer.totalBilling))}
          {miniStat('s-orange', 'Total GST', inr(creditDealer.discountValue))}
          {miniStat('s-green', 'Total Received', inr(creditDealer.totalReceived))}
          {miniStat('s-purple', 'Total Invoices', creditDealer.history.length)}
        </div>
        <div className="sec-title">{`Invoices (${hist.length}) • ${isOd ? 'Most overdue first' : 'Latest first'}`}</div>
        {hist.map((h, idx) => {
          const meta = [
            formatDate(h.date),
            h.billingType,
            h.creditDays ? `${h.creditDays} days credit` : '',
          ]
            .filter(Boolean)
            .join(' • ');
          return (
            <div key={idx} className="inv">
              <div className="inv-top">
                <div style={{minWidth: 0}}>
                  <div className="inv-no">{`🧾 ${h.invoiceNo || '-'}`}</div>
                  <div className="inv-date">{`📅 ${meta}`}</div>
                </div>
                <div className="inv-amt" style={{color: h.balance > 0 ? '#c62828' : '#13703f'}}>
                  {inr(h.balance)}
                  <div className="k" style={{textAlign: 'right'}}>
                    Balance
                  </div>
                </div>
              </div>
              <div className="inv-grid">
                <div>
                  <div className="k">Bill Value</div>
                  <div className="v">{inr(h.billValue)}</div>
                </div>
                <div>
                  <div className="k">GST</div>
                  <div className="v">{inr(h.gst)}</div>
                </div>
                <div>
                  <div className="k">Received</div>
                  <div className="v" style={{color: '#1d8a80'}}>
                    {inr(h.received)}
                  </div>
                </div>
                <div>
                  <div className="k">Due Date</div>
                  <div className="v">{formatDate(h.dueDate)}</div>
                </div>
              </div>
              {(!isOd || h.daysOverdue > 0) && (
                <div className="tags">
                  {isOd ? (
                    <span className="tag red">{`🔥 ${h.daysOverdue} days overdue`}</span>
                  ) : (
                    <>
                      <span className="tag">{`🔔 Reminder Start: ${fmtMaybeDate(h.reminderDates)}`}</span>
                      <span className="tag">{`🏷️ Discount End: ${fmtMaybeDate(h.discountEnd)}`}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </>
    );

    if (isOd) {
      footer = (
        <a
          className="btn btn-wa"
          href={`https://wa.me/?text=${encodeURIComponent(buildReminder(creditDealer, hist))}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          💬 Send WhatsApp Reminder
        </a>
      );
    }
  }

  return (
    <SwipeSheet id="detailSheet" open={open} tall onClose={onClose}>
      <div className="sheet-grab">
        <div className="sheet-handle" />
        <div className="sheet-head">
          <div style={{minWidth: 0}}>
            <div className="sheet-title">{title}</div>
            {mobile && (
              <div className="sheet-mobile-row">
                <a className="sheet-mobile" href={`tel:${mobile}`}>
                  {`📞 ${mobile}`}
                </a>
              </div>
            )}
            <div className="sheet-sub">{sub}</div>
          </div>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
      </div>

      <div className="sheet-body" ref={bodyRef}>
        {content}
      </div>

      {footer && <div className="sheet-foot">{footer}</div>}
    </SwipeSheet>
  );
};
